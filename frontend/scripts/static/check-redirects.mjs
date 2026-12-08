#!/usr/bin/env node
// Redirect and retired-URL verification over HTTP (Phase 4). READ-ONLY.
//
//   node scripts/static/check-redirects.mjs --site http://localhost:3002 [--out report.json]
//
// Works against any host serving the site (next start, a static host for the
// export, a preview deployment):
//   - all 315 approved redirects answer 301 with the approved Location, and the
//     Location answers 200 — one hop, no chain;
//   - a concrete URL for each of the 15 retired patterns answers 404 with the
//     static not-found page that explains the retirement;
//   - every URL in /sitemap.xml answers 200.

import fs from "node:fs";

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const SITE = arg("--site"), OUT = arg("--out");
const table = JSON.parse(fs.readFileSync(new URL("../../content/redirects/redirects.json", import.meta.url), "utf8"));
const get = (u) => fetch(SITE + u, { redirect: "manual" });
const pathOf = (loc) => { const u = new URL(loc, SITE); return u.pathname + u.search; };

const report = { site: SITE, redirects: [], retired: [], sitemap: { checked: 0, failures: [] } };

// Redirects, in parallel batches.
const batch = async (items, n, fn) => { for (let i = 0; i < items.length; i += n) await Promise.all(items.slice(i, i + n).map(fn)); };
await batch(table.redirects, 16, async (r) => {
  const res = await get(r.from);
  const loc = res.headers.get("location");
  const row = { from: r.from, to: r.to, status: res.status, location: loc ? pathOf(loc) : null };
  if (res.status !== 301 || row.location !== r.to) row.problem = "wrong status or location";
  else {
    const next = await get(r.to);
    row.target_status = next.status;
    if (next.status !== 200) row.problem = `target answered ${next.status} (chain or missing)`;
  }
  report.redirects.push(row);
});

// Retired patterns, each with a concrete URL.
const sample = (p) => p.replace(":id+", "abc/def").replace(/:[a-z]+/g, "example-123");
for (const r of table.retired) {
  const u = sample(r.pattern);
  const res = await get(u);
  const body = await res.text();
  const row = { pattern: r.pattern, url: u, status: res.status, explains_retirement: body.includes("have been retired") };
  if (res.status !== 404 || !row.explains_retirement) row.problem = "expected the 404 retired page";
  report.retired.push(row);
}

// Every sitemap URL.
const sitemap = await (await fetch(SITE + "/sitemap.xml")).text();
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace("https://valueweave.in", "") || "/");
await batch(urls, 24, async (u) => {
  const res = await get(u);
  report.sitemap.checked++;
  if (res.status !== 200) report.sitemap.failures.push({ url: u, status: res.status });
});

const bad = report.redirects.filter((r) => r.problem);
const badRetired = report.retired.filter((r) => r.problem);
report.summary = {
  redirects: report.redirects.length, redirects_ok: report.redirects.length - bad.length,
  retired: report.retired.length, retired_ok: report.retired.length - badRetired.length,
  sitemap_urls: report.sitemap.checked, sitemap_failures: report.sitemap.failures.length,
};
report.redirects.sort((a, b) => a.from.localeCompare(b.from));
if (OUT) fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
for (const r of bad.slice(0, 20)) console.log(`FAIL redirect ${r.from}: ${r.status} -> ${r.location} (${r.problem})`);
for (const r of badRetired) console.log(`FAIL retired ${r.url}: ${r.status}`);
for (const r of report.sitemap.failures.slice(0, 20)) console.log(`FAIL sitemap ${r.url}: ${r.status}`);
console.log(JSON.stringify(report.summary));
process.exit(bad.length || badRetired.length || report.sitemap.failures.length ? 1 : 0);
