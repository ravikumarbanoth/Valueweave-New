#!/usr/bin/env python3
"""Phase 0 forensics for the static-site conversion. READ-ONLY.

    python3 audit/static_phase0/forensics.py --out audit/static_phase0/reports

Needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (the public,
anon-role values the site ships to every browser). It only issues GET and
HEAD requests; row-level security limits it to what an anonymous visitor of
the live site could already read. Nothing is written anywhere except the
report files under --out.

1. Knowledge drift: rows produced from Git by knowledge_sync's own extract and
   transform steps (no database, no state files) compared with the `knowledge`
   schema in Supabase, row by row and content hash by content hash, plus
   relationship endpoint integrity and a scan for personal data.
2. Site settings and announcements as the shared layout reads them.
3. Row counts visible to anonymous visitors for user and CMS tables (counts
   only, no rows), and the published CMS records (public content) for
   roadmaps, resources, skills, schemes and district profiles.
4. HTTP status of every known hostname, and the number of distinct research
   article links on each reachable /research page.
"""

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from knowledge_sync.config import TABLE_SPECS, SYNC_COLUMNS  # noqa: E402
from knowledge_sync.extract import extract  # noqa: E402
from knowledge_sync.transform import transform, content_hash  # noqa: E402

URL = (os.environ.get("NEXT_PUBLIC_SUPABASE_URL") or "").rstrip("/")
KEY = os.environ.get("NEXT_PUBLIC_SUPABASE_ANON_KEY") or ""
UA = "valueweave-phase0-forensics"


# --------------------------------------------------------------------------- http
class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


_OPENER = urllib.request.build_opener(_NoRedirect)


def http(url, method="GET", headers=None, timeout=30):
    try:
        req = urllib.request.Request(url, method=method, headers={"user-agent": UA, **(headers or {})})
        with _OPENER.open(req, timeout=timeout) as r:
            return r.status, dict(r.headers), r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers or {}), (e.read() or b"").decode("utf-8", "replace")
    except Exception as e:  # network error: record it, never crash the report
        return None, {}, f"{type(e).__name__}: {e}"


def rest(path, profile=None, method="GET", extra=None):
    h = {"apikey": KEY, "Authorization": f"Bearer {KEY}", "Accept": "application/json"}
    if profile:
        h["Accept-Profile"] = profile
    h.update(extra or {})
    return http(f"{URL}/rest/v1/{path}", method=method, headers=h)


def fetch_all(table, profile=None, select="*", order=None):
    rows, off = [], 0
    while True:
        q = f"{table}?select={select}&limit=1000&offset={off}" + (f"&order={order}" if order else "")
        st, _, body = rest(q, profile)
        if st != 200:
            return None, f"HTTP {st}: {body[:300]}"
        page = json.loads(body)
        rows += page
        if len(page) < 1000:
            return rows, None
        off += 1000


def count(table, filt=""):
    st, h, body = rest(f"{table}?select=*{filt}", method="HEAD", extra={"Prefer": "count=exact", "Range": "0-0"})
    cr = {k.lower(): v for k, v in h.items()}.get("content-range", "")
    if st in (200, 206) and "/" in cr:
        total = cr.split("/")[-1]
        return int(total) if total.isdigit() else total
    return f"not readable (HTTP {st})"


# ----------------------------------------------------------------------- personal data
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
MOBILE = re.compile(r"(?<![\w-])(?:\+?91[\s-]?)?[6-9]\d{9}(?![\w-])")
LANDLINE = re.compile(r"(?<![\w-])0\d{2,4}[\s-]\d{6,8}(?![\w-])")
AADHAAR = re.compile(r"(?<![\w-])\d{4}\s\d{4}\s\d{4}(?![\w-])")
PAN = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")
SENSITIVE_COLUMN = re.compile(r"email|phone|mobile|contact|aadhaar|aadhar|\bpan\b|address|dob|birth|owner|user_id|profile", re.I)


def mask(s):
    s = str(s)
    if "@" in s:
        user, _, dom = s.partition("@")
        return (user[:1] + "***@" + dom)
    digits = re.sub(r"\D", "", s)
    return digits[:2] + "x" * max(0, len(digits) - 4) + digits[-2:]


def scan_personal(table, rows):
    hits = {}
    for r in rows:
        for col, val in r.items():
            if col in SYNC_COLUMNS or val is None:
                continue
            text = val if isinstance(val, str) else json.dumps(val, ensure_ascii=False)
            for kind, rx in (("email", EMAIL), ("mobile", MOBILE), ("landline", LANDLINE), ("aadhaar-like", AADHAAR), ("pan-like", PAN)):
                for m in rx.findall(text):
                    h = hits.setdefault(f"{table}.{col}", {"kinds": Counter(), "examples": []})
                    h["kinds"][kind] += 1
                    if len(h["examples"]) < 3:
                        h["examples"].append(f"{kind}: {mask(m)} (row {r.get('sync_row_key') or r.get('id')})")
    cols = sorted({c for r in rows for c in r if SENSITIVE_COLUMN.search(c) and c not in SYNC_COLUMNS})
    return {"value_matches": {k: {"kinds": dict(v["kinds"]), "examples": v["examples"]} for k, v in hits.items()},
            "sensitive_column_names": cols}


# --------------------------------------------------------------------------- knowledge
def norm(v):
    if v is None or v == "":
        return None
    if isinstance(v, bool):
        return v
    if isinstance(v, (int, float)):
        return float(v)
    if isinstance(v, str):
        s = v.strip()
        try:
            return float(s) if re.fullmatch(r"-?\d+(\.\d+)?", s) else s
        except ValueError:
            return s
    return json.dumps(v, sort_keys=True, ensure_ascii=False)


#: Columns the graph build stamps with the build date, not knowledge content.
DATE_STAMPS = {"created_at", "updated_at", "derived_at"}


def knowledge():
    out = {"tables": {}, "git_transform_errors": 0}
    git_tables, sb_tables = {}, {}
    for spec in TABLE_SPECS:
        rows, errs = transform(spec, extract(spec), "phase0-forensics")
        out["git_transform_errors"] += len(errs)
        git_tables[spec.name] = {r["sync_row_key"]: r for r in rows}
        sb_rows, err = fetch_all(spec.name, profile="knowledge", order="sync_row_key.asc")
        t = {"git_rows": len(rows), "columns": list(spec.columns)}
        if err:
            t["supabase_error"] = err
            out["tables"][spec.name] = t
            continue
        sb = {r["sync_row_key"]: r for r in sb_rows}
        sb_tables[spec.name] = sb
        active = {k: r for k, r in sb.items() if not r.get("sync_deleted_at")}
        g = git_tables[spec.name]
        only_git = sorted(set(g) - set(active))
        only_sb = sorted(set(active) - set(g))
        mismatch, column_sets, date_only = [], Counter(), 0
        for k in sorted(set(g) & set(active)):
            if g[k]["sync_content_hash"] != active[k].get("sync_content_hash"):
                diffs = [c for c in spec.columns if norm(g[k].get(c)) != norm(active[k].get(c))]
                column_sets[",".join(diffs) or "(no column differs after normalisation)"] += 1
                # Proof, per row: with Supabase's build-date stamps substituted, does the
                # Git row hash to exactly the hash Supabase stored? Then the only
                # difference in that row is the date stamps.
                if diffs and set(diffs) <= DATE_STAMPS:
                    probe = dict(g[k])
                    for c in diffs:
                        probe[c] = active[k].get(c)
                    if content_hash(probe) == active[k].get("sync_content_hash"):
                        date_only += 1
                mismatch.append({"key": k, "columns": diffs,
                                 "examples": {c: {"git": str(g[k].get(c))[:160], "supabase": str(active[k].get(c))[:160]} for c in diffs[:3]}})
        versions = Counter(r.get("sync_version") for r in active.values())
        synced = sorted({str(r.get("sync_synced_at"))[:19] for r in active.values() if r.get("sync_synced_at")})
        t.update({
            "supabase_rows_total": len(sb), "supabase_rows_active": len(active),
            "supabase_rows_soft_deleted": len(sb) - len(active),
            "only_in_git": len(only_git), "only_in_git_keys": only_git[:50],
            "only_in_supabase": len(only_sb), "only_in_supabase_keys": only_sb[:50],
            "hash_mismatches": len(mismatch),
            "hash_mismatch_column_sets": dict(column_sets),
            "hash_mismatches_explained_by_date_stamps_only": date_only,
            "hash_mismatch_detail": mismatch[:40],
            "supabase_extra_columns": sorted({c for r in sb_rows for c in r} - set(spec.columns) - set(SYNC_COLUMNS) - {"sync_pending_fields"}),
            "supabase_sync_versions": dict(versions.most_common(5)),
            "supabase_synced_at_range": [synced[0], synced[-1]] if synced else None,
        })
        out["tables"][spec.name] = t

    def endpoints(tables, label):
        ents = tables.get("kg_entities")
        rels = tables.get("kg_relationships")
        if not ents or not rels:
            return {"note": f"{label}: entities or relationships unavailable"}
        live = {k: r for k, r in rels.items() if not r.get("sync_deleted_at")}
        ids = {r.get("global_entity_id") for r in ents.values() if not r.get("sync_deleted_at")}
        bad = [(k, r.get("from_entity"), r.get("to_entity")) for k, r in live.items()
               if r.get("from_entity") not in ids or r.get("to_entity") not in ids]
        types = Counter(r.get("entity_type") for r in ents.values() if not r.get("sync_deleted_at"))
        return {"entities": len(ids), "relationships": len(live), "dangling_relationships": len(bad),
                "dangling_examples": [{"relationship": k, "from": f, "to": t} for k, f, t in bad[:30]],
                "entities_by_type": dict(sorted(types.items()))}

    out["integrity"] = {"git": endpoints(git_tables, "git"), "supabase": endpoints(sb_tables, "supabase")}
    out["personal_data_scan_git"] = {name: scan_personal(name, list(rows.values())) for name, rows in git_tables.items()}
    out["totals"] = {"git_rows": sum(len(v) for v in git_tables.values()),
                     "supabase_active_rows": sum(t.get("supabase_rows_active", 0) for t in out["tables"].values())}
    return out


# ---------------------------------------------------------------------- settings
SECRETISH = re.compile(r"key|secret|token|password|credential", re.I)
PERSONAL_COLUMN = re.compile(r"_by$|user_id|owner|email|author_id", re.I)


def settings():
    out = {}
    rows, err = fetch_all("platform_settings", select="*")
    if err:
        out["platform_settings_error"] = err
    else:
        out["platform_settings_columns"] = sorted({c for r in rows for c in r})
        out["platform_settings"] = {r.get("key"): ("[redacted: name looks secret]" if SECRETISH.search(str(r.get("key"))) and not str(r.get("key")).startswith(("homepage.", "navigation.", "modules.")) else r.get("value"))
                                    for r in sorted(rows, key=lambda r: str(r.get("key")))}
        out["platform_settings_updated_at"] = sorted({str(r.get("updated_at"))[:19] for r in rows if r.get("updated_at")})[-1:] or None
    rows, err = fetch_all("announcements", select="*")
    if err:
        out["announcements_error"] = err
    else:
        out["announcements"] = [{k: v for k, v in r.items() if not PERSONAL_COLUMN.search(k)} for r in rows]
        out["announcements_active"] = sum(1 for r in rows if r.get("is_active"))
    return out


# ---------------------------------------------------------------------- counts + CMS
def counts():
    tables = {
        "opportunities": "", "opportunities (status=open)": "&status=eq.open",
        "collaborator_profiles": "", "profiles": "", "questions": "", "answers": "",
        "connections": "", "founder_matches": "", "notifications": "", "subscriptions": "",
        "user_feedback": "", "user_requests": "", "page_views": "", "visitor_sessions": "", "search_events": "",
        "research_articles": "", "kg_roadmaps": "", "kg_resources": "", "kg_skills": "", "kg_schemes": "",
        "kg_district_profiles": "", "announcements": "", "platform_settings": "",
    }
    out = {"note": "Rows an anonymous visitor can see (row-level security applies). Counts only; no rows read.",
           "counts": {label: count(label.split(" ")[0], f) for label, f in tables.items()}}
    cms = {}
    for t, title in (("kg_roadmaps", "title"), ("kg_resources", "name"), ("kg_skills", "name"),
                     ("kg_schemes", "name"), ("kg_district_profiles", "name")):
        rows, err = fetch_all(t, select="*")
        if err:
            cms[t] = {"error": err}
            continue
        cms[t] = {"visible_rows": len(rows), "rows": [{
            "slug": r.get("slug"), "title": r.get(title) or r.get("title") or r.get("name"), "status": r.get("status"),
            "content_chars": sum(len(str(r.get(c) or "")) for c in ("description", "summary", "rich_text", "ai_summary", "content", "body")),
            "updated_at": str(r.get("updated_at"))[:10] if r.get("updated_at") else None} for r in rows]}
    out["cms_tables"] = cms
    out["opportunities_profile"] = opportunities_profile()
    return out


def opportunities_profile():
    """Aggregates only. No row, owner id or free text leaves this function."""
    rows, err = fetch_all("opportunities", select="*")
    if err:
        return {"error": err}
    owners = Counter(r.get("owner_id") for r in rows)
    month = Counter(str(r.get("created_at"))[:7] for r in rows)
    day = Counter(str(r.get("created_at"))[:10] for r in rows)
    def top(col, n=25):
        return dict(Counter(str(r.get(col)) for r in rows).most_common(n)) if rows and col in rows[0] else None
    desc = [len(str(r.get("description") or "")) for r in rows]
    return {
        "rows": len(rows),
        "columns": sorted({c for r in rows for c in r}),
        "distinct_owners": len(owners),
        "rows_per_owner_top": sorted(owners.values(), reverse=True)[:10],
        "created_by_month": dict(sorted(month.items())),
        "busiest_days": dict(day.most_common(8)),
        "by_state": top("state"), "by_district": top("district", 40), "by_category": top("category"),
        "by_status": top("status"), "by_collaboration_type": top("collaboration_type"),
        "description_chars": {"min": min(desc), "median": sorted(desc)[len(desc) // 2], "max": max(desc)} if desc else None,
        "distinct_titles": len({str(r.get("title")).strip().lower() for r in rows}),
    }


# ---------------------------------------------------------------------- hosting
HOSTS = [
    "https://valueweave.in/", "https://valueweave.in/research", "https://www.valueweave.in/",
    "https://valueweave-new-ravi-kumar-banoth-s-projects.vercel.app/",
    "https://valueweave-new-7f1t.vercel.app/", "https://valueweave-new-7f1t.vercel.app/research",
    "https://valueweave-new-7f1t-git-research-static-migration-vw-93d7.vercel.app/research",
    "https://valueweave-new-7f1t-git-main-vw-93d7.vercel.app/research",
    "https://valueweave-new.vercel.app/", "https://valueweave-new.vercel.app/research",
    "https://valueweave-new-vw-93d7.vercel.app/research",
    "https://valueweave-static.vercel.app/", "https://valueweave.vercel.app/",
]
KEEP_HEADERS = ("server", "x-vercel-error", "location", "content-type", "x-matched-path", "x-vercel-cache")


def hosting():
    out = []
    for u in HOSTS:
        st, h, body = http(u)
        hl = {k.lower(): v for k, v in h.items()}
        r = {"url": u, "status": st, "headers": {k: hl[k] for k in KEEP_HEADERS if k in hl}}
        if st is None:
            r["error"] = body[:200]
        elif st == 200 and "/research" in u and "text/html" in hl.get("content-type", ""):
            slugs = sorted(set(re.findall(r'href="/research/([a-z0-9-]+)"', body)))
            r["research_article_links"] = len(slugs)
            r["research_slugs_sample"] = slugs[:5]
        elif st and st >= 400:
            r["body_excerpt"] = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", body))[:160]
        out.append(r)
    return out


# --------------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--only", choices=("knowledge", "settings", "counts", "hosting"), action="append")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    if not URL or not KEY:
        print("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY not set; database sections will show errors")
    parts = {"knowledge": knowledge, "settings": settings, "counts": counts, "hosting": hosting}
    for name, fn in parts.items():
        if a.only and name not in a.only:
            continue
        result = fn()
        (out / f"{name}.json").write_text(json.dumps(result, indent=2, ensure_ascii=False, default=str) + "\n", encoding="utf-8")
        print(f"wrote {name}.json")


if __name__ == "__main__":
    main()
