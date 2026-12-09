#!/usr/bin/env node
// Which knowledge pages depend on how ties are broken? READ-ONLY, offline.
//
//   node audit/static_phase2/tie_sensitivity.mjs
//
// Every knowledge detail page shows the top related entities per section and,
// in NextSteps, the first entity of some related groups,
// ranked by relationship confidence (lib/knowledge.js) and capped per section
// (lib/related-intent.js). Rows with EQUAL confidence have no defined order in
// Postgres; the static layer keeps source order. This computes each page's
// displayed sections twice — data in source order, and with every table
// reversed and under six seeded shuffles — and lists the pages whose output
// changes under any of them. A page outside this set
// cannot differ from the database version for tie reasons.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const FE = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..", "frontend");
const mode = process.argv[2];

if (!mode) {
  // Seeded permutations of every table: reversed, plus several shuffles.
  const shuffle = (rows, seed) => {
    let x = seed;
    const r = () => ((x = (x * 16807) % 2147483647) / 2147483647);
    const a = [...rows];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const orders = [(rows) => [...rows].reverse(), ...[11, 97, 1234, 99991, 424242, 777].map((seed) => (rows) => shuffle(rows, seed))];
  const run = (cwd) => JSON.parse(execFileSync(process.execPath, [new URL(import.meta.url).pathname, "run"], { cwd, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).toString());
  const a = run(FE);
  const sensitiveSet = new Set();
  for (const order of orders) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ties-"));
    fs.mkdirSync(path.join(tmp, "content", "knowledge"), { recursive: true });
    for (const f of fs.readdirSync(path.join(FE, "content", "knowledge"))) {
      const rows = JSON.parse(fs.readFileSync(path.join(FE, "content", "knowledge", f), "utf8"));
      fs.writeFileSync(path.join(tmp, "content", "knowledge", f), JSON.stringify(Array.isArray(rows) ? order(rows) : rows));
    }
    const b = run(tmp);
    for (const p of Object.keys(a)) if (JSON.stringify(a[p]) !== JSON.stringify(b[p])) sensitiveSet.add(p);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const sensitive = [...sensitiveSet].sort();
  const outFile = path.join(path.dirname(new URL(import.meta.url).pathname), "reports", "tie-sensitive-pages.json");
  let differing = [];
  try {
    const cmp = JSON.parse(fs.readFileSync(path.join(path.dirname(outFile), "url-comparison.json"), "utf8"));
    differing = cmp.results.filter((r) => !r.ok && /^\/knowledge\/[a-z]+\/[a-z0-9-]+$/.test(r.path) && !("status" in r.differs)).map((r) => r.path);
  } catch {}
  const unexplained = differing.filter((p) => !sensitive.includes(p));
  const report = { pages: Object.keys(a).length, tie_sensitive: sensitive.length, differing_from_main: differing.length,
                   differing_and_tie_sensitive: differing.length - unexplained.length, unexplained, tie_sensitive_pages: sensitive };
  fs.writeFileSync(outFile, JSON.stringify(report, null, 2) + "\n");
  console.log(`${report.pages} pages; ${report.tie_sensitive} tie-sensitive; ${report.differing_from_main} differ from main; ${report.differing_and_tie_sensitive} of those are tie-sensitive; unexplained: ${unexplained.length}`);
  for (const p of unexplained) console.log("  UNEXPLAINED", p);
  process.exit(unexplained.length ? 1 : 0);
}

// "run": compute every page's displayed related sections from ./content/knowledge.
const { getConnectedKnowledge, getEntityDetail, knowledgeIndex, URL_BY_TYPE, slugOf } = await import(path.join(FE, "lib", "knowledge.js"));
const { intentSections } = await import(path.join(FE, "lib", "related-intent.js"));
const out = {};
for (const e of await knowledgeIndex()) {
  const related = await getConnectedKnowledge(e.global_entity_id);
  const sections = intentSections(related, e.entity_type);
  const detail = await getEntityDetail(e);
  out[`/knowledge/${URL_BY_TYPE[e.entity_type]}/${slugOf(e)}`] = {
    detail: detail?.sync_row_key || null,
    // count per group, and the first entry (NextSteps links to it)
    groups: Object.fromEntries(Object.entries(related).map(([t, rows]) => [t, [rows.length, rows[0]?.global_entity_id || null]])),
    sections: sections.map((s) => [s.title || s.id || s.key, s.total ?? null, (s.items || s.entities || []).map((x) => [x.global_entity_id, x._bridge || null, x._via || null])]),
  };
}
process.stdout.write(JSON.stringify(out));
