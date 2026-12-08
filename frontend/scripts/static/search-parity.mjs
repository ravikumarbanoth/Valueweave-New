#!/usr/bin/env node
// Search parity: old server suggestions vs the new browser search. READ-ONLY.
//
//   node scripts/static/search-parity.mjs --old http://localhost:3001 --new http://localhost:3002 [--out file]
//
// For each query, asks main's /api/search/suggest (server ranking over the
// Supabase index) and computes the answer the static site's search box will
// show: lib/search/core.js suggestIn() over the branch's /search-index.json,
// exactly as components/search/LiveSearch.jsx does in the browser. Compares the
// suggestion list (id, name, link, group, kind, match) and the "showing results
// for" line. Includes Telugu, Tanglish, typos and audience boosts.

import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { buildIndex, suggestIn } from "../../lib/search/core.js";
import { boostFor } from "../../lib/journey.js";

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const OLD = arg("--old"), NEW = arg("--new"), OUT = arg("--out");

const QUERIES = ["electrician", "elec", "PMEGP", "mudra", "dairy", "medak", "warangal", "AI", "solar", "weldng",
  "food processing", "pickle", "tailoring", "drone", "loan", "subsidy", "cold storage", "millet", "spices",
  "textile", "EV", "battery", "cctv", "bakery", "organic", "nizamabad", "hyderabad", "guntur", "tirupati",
  "startup", "msme", "udyam", "iti", "nsdc", "export", "nepal", "red soil", "rice", "banana", "chilli",
  "turmeric", "agri", "healthcare", "diagnostic", "lift technician", "mobile repair", "ac repair", "plumber",
  "తెలంగాణ", "ఎలక్ట్రీషియన్", "వ్యవసాయం", "vyavasayam", "karimnagar", "kurnool", "fpo", "seed", "machinery",
  "packaging", "garment", "zz"];
const AUDIENCE = [["electrician", "student"], ["loan", "entrepreneur"], ["seed", "farmer"], ["welding", "skilled-worker"]];

const raw = await (await fetch(`${NEW}/search-index.json`)).json();
const index = buildIndex(raw);
const pick = (p) => ({ resolved: p.resolved ?? null, items: (p.items || []).map((i) => ({ id: i.id, name: i.name, href: i.href, group: i.group, kind: i.kind, match: i.match ?? null })) });

// main's endpoint allows 60 requests per 10 s per address; stay well under it,
// and treat any non-200 answer as an error, never as an empty suggestion list.
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
for (const [q, as] of [...QUERIES.map((q) => [q, null]), ...AUDIENCE]) {
  await pause(250);
  const res = await fetch(`${OLD}/api/search/suggest?q=${encodeURIComponent(q)}${as ? `&as=${as}` : ""}`);
  if (res.status !== 200) { console.error(`old API answered ${res.status} for "${q}"`); process.exit(2); }
  const old = pick(await res.json());
  const now = pick(suggestIn(index, q, { boost: as ? boostFor(as) : undefined }));
  const same = isDeepStrictEqual(old, now);
  const sameSet = isDeepStrictEqual(old.items.map((i) => i.id).sort(), now.items.map((i) => i.id).sort()) && old.resolved === now.resolved;
  results.push({ q, as, same, ...(same ? {} : { same_set: sameSet, old: old.items.map((i) => i.name), new: now.items.map((i) => i.name), old_resolved: old.resolved, new_resolved: now.resolved }) });
  console.log(`${same ? "same   " : sameSet ? "ORDER  " : "DIFFERS"} ${q}${as ? ` (as ${as})` : ""}`);
}
const report = { queries: results.length, identical: results.filter((r) => r.same).length,
                 order_only: results.filter((r) => !r.same && r.same_set).length,
                 different: results.filter((r) => !r.same && !r.same_set).length, results };
if (OUT) fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
console.log(`\n${report.identical}/${report.queries} identical, ${report.order_only} order-only, ${report.different} different`);
process.exit(report.different ? 1 : 0);
