#!/usr/bin/env python3
"""Export the researched knowledge for the static site, from committed Git files.

    python3 scripts/static/export_knowledge.py            write frontend/content/knowledge/
    python3 scripts/static/export_knowledge.py --check    verify the committed files, write nothing

WHAT IT READS
-------------
Exactly what knowledge_sync sends to Supabase: its own extract and transform
steps over packages/ and knowledge_graph/, as committed. It does NOT run
knowledge_graph/build_graph.py, which stamps the build date into every entity
and relationship; the committed files are used as they are, so the output is
byte-for-byte deterministic. Plus the vocabulary crosswalk
(governance/vocabulary/*_crosswalk.csv), the source of knowledge.kg_vocabulary_map.

WHAT IT WRITES
--------------
One JSON array per table, rows in source order (the order the sync inserts
them), with the columns Supabase returns minus the per-run bookkeeping
(sync_version, sync_synced_at) and sync_deleted_at (never set here). Values
keep the transform's types, which are the projection's column types. And
_manifest.json: row counts and SHA-256 per file.

Nothing is written to any database; no state file is created.
"""

import argparse
import csv
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from knowledge_sync.config import TABLE_SPECS  # noqa: E402
from knowledge_sync.extract import extract  # noqa: E402
from knowledge_sync.transform import transform  # noqa: E402

OUT = ROOT / "frontend" / "content" / "knowledge"
DROP = ("sync_version", "sync_synced_at", "sync_deleted_at")
VOCAB = ROOT / "governance" / "vocabulary"
VOCAB_FILES = ("skill_crosswalk.csv", "sector_crosswalk.csv", "district_crosswalk.csv")


def dump(rows):
    return json.dumps(rows, ensure_ascii=False, indent=1, sort_keys=True) + "\n"


def knowledge_tables():
    tables = {}
    for spec in TABLE_SPECS:
        rows, errs = transform(spec, extract(spec), "static-export")
        if errs:
            raise SystemExit(f"{spec.name}: {len(errs)} transform error(s); first: {errs[0]}")
        tables[spec.name] = [{k: v for k, v in r.items() if k not in DROP} for r in rows]
    return tables


def vocabulary():
    rows = []
    for name in VOCAB_FILES:
        with open(VOCAB / name, encoding="utf-8", newline="") as fh:
            for r in csv.DictReader(fh):
                score = (r.get("match_score") or "").strip()
                rows.append({
                    "term_kind": r["term_kind"], "source_vocab": r["source_vocab"],
                    "source_term": r["source_term"], "normalised_term": r["normalised_term"],
                    "global_entity_id": r.get("global_entity_id") or None,
                    "entity_type": r.get("entity_type") or None,
                    "canonical_name": r.get("canonical_name") or None,
                    "match_method": r["match_method"],
                    "match_score": float(score) if score else None,
                    "notes": r.get("notes") or None,
                })
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()

    files = {f"{name}.json": dump(rows) for name, rows in knowledge_tables().items()}
    files["kg_vocabulary_map.json"] = dump(vocabulary())
    manifest = {
        "note": "Static export of the researched knowledge from committed Git files "
                "(scripts/static/export_knowledge.py). Do not edit by hand; edit the "
                "package CSVs and re-run the export.",
        "files": {name: {"rows": len(json.loads(text)),
                         "sha256": hashlib.sha256(text.encode("utf-8")).hexdigest()}
                  for name, text in sorted(files.items())},
    }
    files["_manifest.json"] = json.dumps(manifest, indent=2, sort_keys=True) + "\n"

    problems = []
    if a.check:
        for name, text in files.items():
            p = OUT / name
            if not p.exists():
                problems.append(f"{name}: missing")
            elif p.read_text(encoding="utf-8") != text:
                problems.append(f"{name}: differs from a fresh export of the committed Git files")
        extra = sorted(p.name for p in OUT.glob("*.json") if p.name not in files)
        problems += [f"{n}: not produced by the export" for n in extra]
    else:
        OUT.mkdir(parents=True, exist_ok=True)
        for name, text in files.items():
            (OUT / name).write_text(text, encoding="utf-8")

    for name, meta in manifest["files"].items():
        print(f"  {name:28} {meta['rows']:5} rows  {meta['sha256'][:12]}")
    if problems:
        print("\n".join(["knowledge export check FAILED:"] + problems))
        sys.exit(1)
    print("knowledge export " + ("check passed" if a.check else "written"))


if __name__ == "__main__":
    main()
