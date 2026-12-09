#!/usr/bin/env node
// Content sync: Supabase admin → Git (Phase 5). READ-ONLY against Supabase.
//
//   npm run content:sync                 write the changes into content/
//   npm run content:sync -- --check      dry run: report what would change, write nothing
//   options: --report <file.json>   --strict (with --check: exit 1 when content would change)
//
// Needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (the public
// anon key — a service-role key is refused). Row Level Security returns only
// what an anonymous visitor may read.
//
//   1. Research: every research_articles row with status = 'published'
//      (scripts/research/export-published.mjs) → content/research/<slug>.mdx,
//      losslessly (scripts/research/convert-export.mjs, which refuses unknown
//      columns, so a new private column can never slip into the site). Articles
//      no longer published are removed. Unchanged data leaves every file
//      byte-identical.
//   2. CMS overrides: published rows of the kg_* CMS tables
//      (scripts/static/export_cms.py) → content/cms/<table>.json, personal
//      columns (created_by, updated_by, owner, email, phone…) dropped, and any
//      remaining personal-looking value stops the export.
//   3. Validation: front matter, MDX compilation, the article manifest, static
//      content, reviewed contact details, admin/public separation and the
//      redirect table. The search index (/search-index.json) is regenerated
//      from content/ by the next build; CI runs the full build and its checks
//      on the pull request.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const REPO = path.resolve(ROOT, "..");
const RESEARCH = path.join(ROOT, "content", "research");
const EXPORT = path.join(RESEARCH, "_import", "supabase-published.json");
const CMS = path.join(ROOT, "content", "cms");
const CHECK = process.argv.includes("--check");
const STRICT = process.argv.includes("--strict");
const REPORT = (() => { const i = process.argv.indexOf("--report"); return i > -1 ? path.resolve(process.argv[i + 1]) : null; })();

const run = (cmd, args, opts = {}) => {
  try {
    return execFileSync(cmd, args, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", ...opts });
  } catch (e) {
    if (opts.rethrow) throw e;
    console.error(`${path.basename(args[0])} failed:\n${((e.stdout || "") + (e.stderr || "")).trim()}`);
    process.exit(1);
  }
};
const say = (s) => console.log(s);
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
  console.error("content sync needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (the public anon key)");
  process.exit(2);
}
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "vw-sync-"));
const report = { mode: CHECK ? "check" : "write", research: {}, cms: {}, validation: {} };

// ── 1. Research ──────────────────────────────────────────────────────────────
const freshExport = path.join(TMP, "supabase-published.json");
if (fs.existsSync(EXPORT)) fs.copyFileSync(EXPORT, freshExport); // lets the exporter detect "unchanged"
say(run("node", ["scripts/research/export-published.mjs", "--out", freshExport]).trim());
const before = fs.existsSync(EXPORT) ? JSON.parse(fs.readFileSync(EXPORT, "utf8")).rows : [];
const after = JSON.parse(fs.readFileSync(freshExport, "utf8")).rows;
const bySlug = (rows) => new Map(rows.map((r) => [r.slug, r]));
const b = bySlug(before), a = bySlug(after);
report.research = {
  published: after.length,
  added: [...a.keys()].filter((s) => !b.has(s)).sort(),
  updated: [...a.keys()].filter((s) => b.has(s) && !isDeepStrictEqual(a.get(s), b.get(s))).sort(),
  removed: [...b.keys()].filter((s) => !a.has(s)).sort(),
};
const researchChanged = report.research.added.length + report.research.updated.length + report.research.removed.length > 0;

if (!CHECK && researchChanged) {
  fs.copyFileSync(freshExport, EXPORT);
  const rep = freshExport.replace(/\.json$/, ".report.json");
  if (fs.existsSync(rep)) fs.copyFileSync(rep, EXPORT.replace(/\.json$/, ".report.json"));
  // Remove articles that are no longer published (only files that came from
  // Supabase — native MDX files are authored in Git and never touched).
  for (const slug of report.research.removed) {
    const file = path.join(RESEARCH, `${slug}.mdx`);
    if (fs.existsSync(file) && fs.readFileSync(file, "utf8").startsWith("---json\n")) fs.unlinkSync(file);
  }
  say(run("node", ["scripts/research/convert-export.mjs"]).trim());
} else {
  // Unchanged (or a dry run): the committed files must still match the committed export.
  say(run("node", ["scripts/research/convert-export.mjs", "--check"]).trim());
}

// ── 2. CMS overrides ─────────────────────────────────────────────────────────
const freshCms = path.join(TMP, "cms");
say(run("python3", [path.join(REPO, "scripts", "static", "export_cms.py"), "--out", freshCms]).trim());
const names = new Set([...fs.readdirSync(freshCms), ...(fs.existsSync(CMS) ? fs.readdirSync(CMS) : [])].filter((f) => f.endsWith(".json")));
for (const f of [...names].sort()) {
  const next = fs.existsSync(path.join(freshCms, f)) ? fs.readFileSync(path.join(freshCms, f), "utf8") : null;
  const cur = fs.existsSync(path.join(CMS, f)) ? fs.readFileSync(path.join(CMS, f), "utf8") : null;
  const state = next === cur ? "unchanged" : !cur ? "added" : !next ? "removed" : "updated";
  report.cms[f] = state;
  if (!CHECK && state !== "unchanged") {
    if (next) fs.writeFileSync(path.join(CMS, f), next); else fs.unlinkSync(path.join(CMS, f));
  }
}
const cmsChanged = Object.values(report.cms).some((s) => s !== "unchanged");
fs.rmSync(TMP, { recursive: true, force: true });

// ── 3. Validation ────────────────────────────────────────────────────────────
const checks = [
  ["research", ["scripts/research/validate.mjs"]],
  ["static content", ["scripts/static/validate-static.mjs"]],
  ["contact review", ["scripts/static/contacts.mjs"]],
  ["admin/public separation", ["scripts/static/check-separation.mjs"]],
  ["redirect table", ["scripts/static/build-redirects.mjs", "--check"]],
];
let failed = false;
for (const [name, args] of checks) {
  try { run("node", args, { rethrow: true }); report.validation[name] = "passed"; }
  catch (e) { failed = true; report.validation[name] = "FAILED"; console.error(`\n${name} validation failed:\n${(e.stdout || "") + (e.stderr || "")}`.trimEnd()); }
}

report.changed = researchChanged || cmsChanged;
const r = report.research;
say(`\nresearch: ${r.published} published — ${r.added.length} new, ${r.updated.length} updated, ${r.removed.length} removed` +
  (r.added.length ? `\n  new: ${r.added.join(", ")}` : "") + (r.updated.length ? `\n  updated: ${r.updated.join(", ")}` : "") +
  (r.removed.length ? `\n  removed: ${r.removed.join(", ")}` : ""));
say(`cms: ${Object.entries(report.cms).map(([f, s]) => `${f} ${s}`).join(", ") || "no published rows"}`);
say(`validation: ${Object.entries(report.validation).map(([k, v]) => `${k} ${v}`).join(", ")}`);
say(CHECK ? (report.changed ? "dry run: the content above WOULD change (nothing written)" : "dry run: Git content already matches Supabase (nothing to publish)")
          : (report.changed ? "content/ updated — review the diff, run `npm run build`, and open a pull request" : "nothing to publish: content/ already matches Supabase"));
if (REPORT) { fs.mkdirSync(path.dirname(REPORT), { recursive: true }); fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + "\n"); }
process.exit(failed ? 1 : CHECK && STRICT && report.changed ? 3 : 0);
