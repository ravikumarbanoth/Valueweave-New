#!/usr/bin/env node
// Ordering parity: the static knowledge layer vs Postgres. READ-ONLY.
//
//   node scripts/static/check-order.mjs --out ../audit/static_phase2/reports/order.json
//
// listEntities and featuredByType order by confidence DESC, then canonical_name
// ASC. Postgres sorts names with its collation; the static layer uses
// localeCompare("en"). For every entity type this fetches the database order
// (public anon key, knowledge schema) and compares it with listEntities(),
// position by position. getEntitiesByType orders by confidence only, so ties
// have no defined order in either; for it only the set at each limit boundary
// is compared, and tie groups are reported.

import fs from "node:fs";
import path from "node:path";
import { listEntities, getEntitiesByType, TYPE_BY_URL } from "../../lib/knowledge.js";

const URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const out = process.argv[process.argv.indexOf("--out") + 1];
if (!URL || !KEY) { console.error("Supabase URL/key not set"); process.exit(2); }

async function remote(type) {
  const q = `${URL}/rest/v1/kg_entities?select=global_entity_id,confidence_score,canonical_name&entity_type=eq.${encodeURIComponent(type)}`
    + `&sync_deleted_at=is.null&order=confidence_score.desc,canonical_name.asc&limit=1000`;
  const res = await fetch(q, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Accept-Profile": "knowledge" } });
  if (!res.ok) throw new Error(`${res.status} for ${type}`);
  return res.json();
}

const report = { types: {}, list_order_mismatches: 0, top50_set_mismatches: 0 };
for (const type of [...new Set(Object.values(TYPE_BY_URL))]) {
  const db = await remote(type);
  const mine = (await listEntities(type, { pageSize: 1000 })).rows;
  const a = db.map((r) => r.global_entity_id), b = mine.map((r) => r.global_entity_id);
  const firstDiff = a.findIndex((id, i) => id !== b[i]);
  const listOk = a.length === b.length && firstDiff === -1;
  const top = (await getEntitiesByType(type, { limit: 50 })).map((r) => r.global_entity_id);
  const dbTop = a.slice(0, 50);
  const topSetOk = top.length === dbTop.length && top.every((id) => dbTop.includes(id));
  const ties = Object.entries(db.reduce((acc, r) => ((acc[r.confidence_score] = (acc[r.confidence_score] || 0) + 1), acc), {}))
    .filter(([, n]) => n > 1).length;
  report.types[type] = {
    rows: a.length, list_order_identical: listOk,
    ...(listOk ? {} : { first_difference_at: firstDiff, database: db.slice(Math.max(0, firstDiff - 1), firstDiff + 3).map((r) => r.canonical_name), static: mine.slice(Math.max(0, firstDiff - 1), firstDiff + 3).map((r) => r.canonical_name) }),
    top50_same_set: topSetOk, confidence_tie_groups: ties,
  };
  if (!listOk) report.list_order_mismatches++;
  if (!topSetOk) report.top50_set_mismatches++;
  console.log(`${type.padEnd(22)} ${String(a.length).padStart(3)}  list order ${listOk ? "identical" : `DIFFERS at ${firstDiff}`}  top-50 set ${topSetOk ? "same" : "differs"}`);
}
if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(report, null, 2) + "\n"); }
process.exit(report.list_order_mismatches ? 1 : 0);
