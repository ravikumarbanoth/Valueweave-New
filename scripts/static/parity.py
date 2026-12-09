#!/usr/bin/env python3
"""Strict parity: the static knowledge files vs the Supabase projection. READ-ONLY.

    python3 scripts/static/parity.py --out audit/static_phase2/reports

For every table in frontend/content/knowledge/, every row is compared with the
row Supabase returns for the same key, value by value with JSON types, except:
  - the graph's build-date stamps (created_at, updated_at, derived_at), which
    Git holds as 2026-08-28 and Supabase as 2026-09-07 (Phase 0);
  - per-run bookkeeping the static files deliberately leave out (sync_version,
    sync_synced_at, sync_deleted_at, sync_content_hash, which covers the stamps).
The vocabulary file is compared with knowledge.kg_vocabulary_map, ignoring its
serial id and synced_at. Exit 1 on any other difference.
"""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "audit" / "static_phase0"))
import forensics as f  # noqa: E402

KDIR = ROOT / "frontend" / "content" / "knowledge"
STAMPS = {"created_at", "updated_at", "derived_at"}
BOOKKEEPING = {"sync_version", "sync_synced_at", "sync_deleted_at", "sync_content_hash"}


def same(a, b):
    if isinstance(a, bool) or isinstance(b, bool):
        return a is b or a == b and type(a) is type(b)
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return float(a) == float(b)
    return a == b


def compare_table(name, key, local_rows, remote_rows, ignore):
    local = {r[key]: r for r in local_rows}
    remote = {r[key]: r for r in remote_rows if not r.get("sync_deleted_at")}
    diffs, cols = [], set()
    for k in sorted(set(local) | set(remote)):
        a, b = local.get(k), remote.get(k)
        if a is None or b is None:
            diffs.append({"key": k, "only_in": "static" if b is None else "supabase"})
            continue
        for c in sorted((set(a) | set(b)) - ignore):
            if c not in a:
                cols.add(f"{c} (missing in static)")
                diffs.append({"key": k, "column": c, "static": "(absent)", "supabase": b.get(c)})
            elif c not in b:
                cols.add(f"{c} (missing in Supabase)")
            elif not same(a[c], b[c]):
                diffs.append({"key": k, "column": c, "static": a[c], "supabase": b[c]})
    stamp_diffs = sum(1 for k in set(local) & set(remote) for c in STAMPS
                      if c in local[k] and not same(local[k][c], remote[k].get(c)))
    return {"static_rows": len(local), "supabase_rows": len(remote), "differences": len(diffs),
            "difference_examples": diffs[:20], "column_notes": sorted(cols),
            "date_stamp_differences_ignored": stamp_diffs}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    report, failed = {}, False
    for path in sorted(KDIR.glob("kg_*.json")):
        name = path.stem
        local = json.loads(path.read_text(encoding="utf-8"))
        if name == "kg_vocabulary_map":
            remote, err = f.fetch_all(name, profile="knowledge", order="id.asc")
            if err:
                report[name] = {"error": err}
                failed = True
                continue
            for r in local:
                r["_k"] = f"{r['term_kind']}|{r['source_vocab']}|{r['normalised_term']}"
            for r in remote:
                r["_k"] = f"{r['term_kind']}|{r['source_vocab']}|{r['normalised_term']}"
            res = compare_table(name, "_k", local, remote, {"id", "synced_at", "_k"})
        else:
            remote, err = f.fetch_all(name, profile="knowledge", order="sync_row_key.asc")
            if err:
                report[name] = {"error": err}
                failed = True
                continue
            res = compare_table(name, "sync_row_key", local, remote, STAMPS | BOOKKEEPING)
        report[name] = res
        failed |= res["differences"] > 0
        print(f"{name:24} static {res['static_rows']:4}  supabase {res['supabase_rows']:4}  differences {res['differences']}"
              f"  (date stamps ignored: {res['date_stamp_differences_ignored']})")
    (out / "parity.json").write_text(json.dumps(report, indent=2, ensure_ascii=False, default=str) + "\n", encoding="utf-8")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
