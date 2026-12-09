#!/usr/bin/env node
// Static bundle sizes from a static export (Phase 6). READ-ONLY.
//
//   node scripts/static/bundle-report.mjs --out <export dir> [--report file.json]
//
// For each key page: the HTML, and the JavaScript and CSS its HTML loads
// (summed raw and gzip-compressed, which is roughly what travels on the
// wire); plus the search index (fetched only when someone searches) and the
// largest JavaScript chunks overall.

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const OUT = path.resolve(arg("--out")), REPORT = arg("--report");
const gz = (buf) => zlib.gzipSync(buf, { level: 9 }).length;
const kb = (n) => Math.round(n / 102.4) / 10;
const PAGES = { "/": "index.html", "/research": "research.html", "/research/[slug]": "research/pmmy-mudra-loan-telugu.html",
  "/knowledge": "knowledge.html", "/knowledge/[type]/[slug]": "knowledge/scheme/pradhan-mantri-mudra-yojana.html",
  "/districts/[slug]": "districts/warangal.html", "/ideas/[slug]": "ideas/soil-testing-micro-lab.html",
  "/schemes/[slug]": "schemes/pradhan-mantri-mudra-yojana.html", "/discover": "discover.html", "/privacy": "privacy.html" };

const rows = [];
for (const [route, file] of Object.entries(PAGES)) {
  const html = fs.readFileSync(path.join(OUT, file));
  const text = html.toString("utf8");
  // Modern browsers skip <script noModule> (the legacy polyfills), so it is not counted.
  const assets = [...new Set([...text.matchAll(/<(?:script|link)\b([^>]*?)(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css))"([^>]*)>/g)]
    .filter((m) => !/noModule|nomodule/.test(m[1] + m[3])).map((m) => m[2]))];
  let js = 0, jsGz = 0, css = 0, cssGz = 0;
  for (const a of assets) {
    const b = fs.readFileSync(path.join(OUT, decodeURIComponent(a)));
    if (a.endsWith(".js")) { js += b.length; jsGz += gz(b); } else { css += b.length; cssGz += gz(b); }
  }
  rows.push({ route, html_kb: kb(html.length), html_gzip_kb: kb(gz(html)), js_files: assets.filter((a) => a.endsWith(".js")).length,
    js_kb: kb(js), js_gzip_kb: kb(jsGz), css_kb: kb(css), css_gzip_kb: kb(cssGz),
    total_gzip_kb: kb(gz(html) + jsGz + cssGz) });
}
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const chunks = walk(path.join(OUT, "_next", "static")).filter((f) => f.endsWith(".js"))
  .map((f) => { const b = fs.readFileSync(f); return { file: path.relative(OUT, f), kb: kb(b.length), gzip_kb: kb(gz(b)) }; })
  .sort((a, b) => b.kb - a.kb);
const idx = fs.readFileSync(path.join(OUT, "search-index.json"));
const report = {
  pages: rows,
  search_index: { kb: kb(idx.length), gzip_kb: kb(gz(idx)), loaded: "only when a visitor searches or filters /knowledge" },
  all_js: { files: chunks.length, kb: kb(chunks.reduce((n, c) => n + c.kb * 1024, 0)) },
  largest_chunks: chunks.slice(0, 8),
};
if (REPORT) fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + "\n");
console.log("route".padEnd(26), "HTML gz", "JS files", "JS gz", "CSS gz", "total gz (KB)");
for (const r of rows) console.log(r.route.padEnd(26), String(r.html_gzip_kb).padStart(7), String(r.js_files).padStart(8), String(r.js_gzip_kb).padStart(6), String(r.css_gzip_kb).padStart(6), String(r.total_gzip_kb).padStart(8));
console.log(`search index: ${report.search_index.kb} KB (${report.search_index.gzip_kb} KB gzip), ${report.search_index.loaded}`);
console.log(`largest chunks: ${report.largest_chunks.slice(0, 4).map((c) => `${path.basename(c.file)} ${c.gzip_kb} KB gz`).join(", ")}`);
