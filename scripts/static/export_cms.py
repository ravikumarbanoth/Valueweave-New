#!/usr/bin/env python3
"""Export published knowledge-CMS records to frontend/content/cms/. READ-ONLY.

    python3 scripts/static/export_cms.py [--out DIR]

Reads, with the public anon key (NEXT_PUBLIC_SUPABASE_URL / _ANON_KEY), the
rows of each CMS table that an anonymous visitor can see with status
'published' — exactly what the public pages show. On 2026-12-07 that was one
row: kg_schemes / pradhan-mantri-mudra-yojana. Personal columns (who created or
edited a row) are dropped; any remaining value that looks like personal data
stops the export. A table with nothing published gets no file.
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "audit" / "static_phase0"))
import forensics as f  # noqa: E402  (read-only GET helpers and the personal-data scan)

OUT = ROOT / "frontend" / "content" / "cms"
TABLES = ("kg_skills", "kg_schemes", "kg_resources", "kg_roadmaps", "kg_district_profiles")
PERSONAL_COLUMN = re.compile(r"(^|_)(created_by|updated_by|author_id|owner|owner_id|user_id|email|phone|mobile)$", re.I)


def main():
    global OUT
    if "--out" in sys.argv:  # write elsewhere (the sync's dry run compares, never writes)
        OUT = Path(sys.argv[sys.argv.index("--out") + 1]).resolve()
    if not f.URL or not f.KEY:
        sys.exit("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY not set")
    OUT.mkdir(parents=True, exist_ok=True)
    summary = {}
    for table in TABLES:
        rows, err = f.fetch_all(f"{table}", select="*", order="slug.asc")
        if err:
            sys.exit(f"{table}: {err}")
        published = [r for r in rows if r.get("status") == "published"]
        dropped = sorted({c for r in published for c in r if PERSONAL_COLUMN.search(c)})
        clean = [{k: v for k, v in sorted(r.items()) if not PERSONAL_COLUMN.search(k)} for r in published]
        scan = f.scan_personal(table, clean)
        if scan["value_matches"]:
            sys.exit(f"{table}: personal data in published rows: {scan['value_matches']}")
        summary[table] = {"published": len(clean), "dropped_columns": dropped}
        path = OUT / f"{table}.json"
        if clean:
            path.write_text(json.dumps({
                "note": f"Published rows of public.{table}, exported read-only from Supabase for the static site. "
                        "Personal columns removed. Edit by pull request; the admin editor no longer changes the public site.",
                "dropped_columns": dropped,
                "rows": clean,
            }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        elif path.exists():
            path.unlink()
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
