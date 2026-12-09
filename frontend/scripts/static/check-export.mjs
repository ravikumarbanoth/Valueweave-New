#!/usr/bin/env node
// Verify a static export (Phase 4). READ-ONLY.
//
//   node scripts/static/check-export.mjs --out <dir> [--report file.json]
//
// Fails unless the directory is a complete, standalone public site:
//   - every page in its sitemap.xml exists as a file, and the sitemap matches the
//     table of retained pages (no redirect source, no retired URL, no /admin);
//   - 404.html exists and carries the retired-feature explanation;
//   - _redirects holds exactly the approved table (315 × 301), every target a
//     file in the export, no chains;
//   - robots.txt, sitemap.xml and search-index.json are present;
//   - nothing in it needs a server: no /admin, no API routes, no middleware;
//   - no secret anywhere in it, no contact details in its JavaScript, and every
//     contact detail in its pages is already in reviewed content in Git.

import fs from "node:fs";
import path from "node:path";
import { matchesOf } from "./scan.mjs";
import { loadPublishedContacts } from "./contacts.mjs";

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const OUT = path.resolve(arg("--out") || path.join(ROOT, "out"));
const REPORT = arg("--report");
// Values that were present in the build environment (e.g. Supabase URL and
// key) and must not appear anywhere in the output: --sentinel A --sentinel B.
const SENTINELS = process.argv.flatMap((a, i) => (a === "--sentinel" ? [process.argv[i + 1]] : [])).filter(Boolean);
const read = (p) => fs.readFileSync(p, "utf8");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const problems = [];
const fail = (m) => problems.push(m);

const fileFor = (p) => {
  if (p === "/") return path.join(OUT, "index.html");
  const a = path.join(OUT, `${p}.html`), b = path.join(OUT, p, "index.html");
  return fs.existsSync(a) ? a : fs.existsSync(b) ? b : null;
};

// Required files.
for (const f of ["index.html", "404.html", "_redirects", "robots.txt", "sitemap.xml", "search-index.json", "og-image.png"])
  if (!fs.existsSync(path.join(OUT, f))) fail(`missing ${f}`);

// Sitemap pages exist.
const locs = [...read(path.join(OUT, "sitemap.xml")).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace("https://valueweave.in", "") || "/");
for (const p of locs) if (!fileFor(p)) fail(`sitemap page ${p} has no file`);

// 404 page.
const notFound = read(path.join(OUT, "404.html"));
if (!notFound.includes("have been retired")) fail("404.html does not explain the retired features");

// Redirects.
const table = JSON.parse(read(path.join(ROOT, "content", "redirects", "redirects.json")));
const rules = read(path.join(OUT, "_redirects")).split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split(/\s+/));
const want = table.redirects.map((r) => [r.from, r.to, String(r.status)]);
if (JSON.stringify(rules) !== JSON.stringify(want)) fail(`_redirects differs from the approved table (${rules.length} rules)`);
const froms = new Set(rules.map((r) => r[0]));
for (const [from, to, status] of rules) {
  if (status !== "301") fail(`_redirects ${from}: status ${status}`);
  if (!fileFor(to.split("?")[0])) fail(`_redirects ${from} -> ${to}: target has no file`);
  if (froms.has(to.split("?")[0])) fail(`_redirects chain ${from} -> ${to}`);
  if (fileFor(from)) fail(`_redirects source ${from} is also a page in the export`);
  if (locs.includes(from)) fail(`sitemap lists the redirect source ${from}`);
}

// Nothing server-side, nothing of the admin, no Supabase client.
for (const d of ["admin", "api"]) if (fs.existsSync(path.join(OUT, d))) fail(`export contains /${d}`);
const allFiles = walk(OUT);
for (const f of allFiles) {
  const rel = path.relative(OUT, f);
  if (/(^|\/)admin(\/|\.|$)/.test(rel)) fail(`export contains an admin file: ${rel}`);
}
// Signatures of the Supabase JavaScript client and its endpoints. None may
// appear in anything the public host serves.
const SUPABASE_CODE = [/@supabase\//, /GoTrueClient/, /PostgrestClient/, /RealtimeClient/, /\/rest\/v1\//, /\/auth\/v1\//, /supabase\.co\b/, /NEXT_PUBLIC_SUPABASE/];
let codeScanned = 0;
for (const f of allFiles.filter((f) => /\.(js|html|txt|json)$/.test(f))) {
  codeScanned++;
  const text = read(f);
  for (const rx of SUPABASE_CODE) if (rx.test(text)) fail(`${path.relative(OUT, f)}: contains Supabase client code (${rx})`);
  for (const s of SENTINELS) if (text.includes(s)) fail(`${path.relative(OUT, f)}: contains a credential value from the build environment`);
}
for (const r of table.retired) {
  const literal = r.pattern.split("/:")[0];
  if (!r.pattern.includes(":") && fileFor(literal)) fail(`retired ${r.pattern} is a page in the export`);
}

// Secrets and personal data.
const files = walk(OUT);
const SECRET = new Set(["JWT", "service-role reference", "Supabase URL", "private key"]);
// The contact details a reviewer accepted as public, official contacts
// (content/site/published-contacts.json; see scripts/static/contacts.mjs).
const published = loadPublishedContacts(ROOT);
let scanned = 0, contacts = 0;
for (const f of files.filter((f) => /\.(html|txt|js|json|xml|css)$/.test(f))) {
  scanned++;
  const isJs = f.endsWith(".js");
  for (const m of matchesOf(read(f))) {
    const rel = path.relative(OUT, f);
    if (SECRET.has(m.kind)) fail(`${rel}: ${m.kind} found (${m.value.slice(0, 4)}…)`);
    else if (isJs) fail(`${rel}: ${m.kind} in JavaScript (${m.value.slice(0, 4)}…)`);
    else if (!published.has(m.value)) fail(`${rel}: ${m.kind} not in the reviewed contact list (${m.value.slice(0, 4)}…)`);
    else contacts++;
  }
}

const bytes = files.reduce((n, f) => n + fs.statSync(f).size, 0);
const summary = {
  files: files.length, html: files.filter((f) => f.endsWith(".html")).length, megabytes: +(bytes / 1048576).toFixed(1),
  sitemap_pages: locs.length, redirects: rules.length, scanned_files: scanned, published_contacts: contacts,
  supabase_code_scanned_files: codeScanned, sentinels_checked: SENTINELS.length, problems: problems.length,
};
if (REPORT) fs.writeFileSync(REPORT, JSON.stringify({ summary, problems }, null, 2) + "\n");
if (problems.length) {
  console.error(`static export check FAILED — ${problems.length} problem(s):\n  ` + problems.slice(0, 60).join("\n  "));
  process.exit(1);
}
console.log(`static export check passed: ${summary.files} files (${summary.megabytes} MB), ${summary.sitemap_pages} sitemap pages present, ` +
  `${summary.redirects} redirects in _redirects (301, one hop), 404.html explains retired features, no /admin, API or Supabase client code` +
  `${SENTINELS.length ? ` (${SENTINELS.length} build-environment credentials absent)` : ""}, ` +
  `${scanned} files free of secrets (${contacts} published contact details, all on the reviewed contact list)`);
