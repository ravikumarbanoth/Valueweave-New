#!/usr/bin/env node
// Admin / public separation, checked in the source (Phase 5). READ-ONLY.
//
//   node scripts/static/check-separation.mjs
//
// Walks the import graph from every public route (every page, layout, route
// handler and special file under app/ except app/admin) and fails if any of
// them can reach:
//   - a Supabase package (@supabase/*);
//   - the Supabase-backed libraries the admin uses (lib/supabase*, lib/settings-db.js,
//     lib/knowledge-graph.js, and anything else that imports @supabase);
//   - admin code (app/admin, components/admin) or the admin middleware.
// Runs before every build, so a public page can never pull Supabase or admin
// code back into the public bundle — on Vercel or in a static export.

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const rel = (f) => path.relative(ROOT, f);
const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const EXTS = ["", ".js", ".jsx", ".mjs", ".ts", ".tsx", ".json", "/index.js", "/index.jsx"];

const resolve = (from, spec) => {
  let base;
  if (spec.startsWith("@/")) base = path.join(ROOT, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
  else return { pkg: spec };
  for (const e of EXTS) {
    const p = base + e;
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return { file: p };
  }
  return { missing: spec };
};
const importsOf = (file) => {
  if (!/\.(js|jsx|mjs|ts|tsx)$/.test(file)) return [];
  const src = fs.readFileSync(file, "utf8");
  const out = [];
  for (const m of src.matchAll(/(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|require\(\s*["']([^"']+)["']\s*\)|^\s*import\s+["']([^"']+)["']/gm))
    out.push(resolve(file, m[1] || m[2] || m[3] || m[4]));
  return out;
};

const ADMIN = [path.join(ROOT, "app", "admin"), path.join(ROOT, "components", "admin")];
const FORBIDDEN_FILES = [/^lib\/supabase/, /^lib\/settings-db\.js$/, /^lib\/knowledge-graph\.js$/, /^middleware\.js$/];
const isAdmin = (f) => ADMIN.some((a) => f === a || f.startsWith(a + path.sep));

const entries = walk(path.join(ROOT, "app")).filter((f) => !isAdmin(f)
  && /\/(page|layout|route|loading|error|not-found|template|default|sitemap|robots)\.(js|jsx)$/.test(f));

// Breadth-first, remembering how each file was reached, so a failure names the chain.
const via = new Map(entries.map((e) => [e, null]));
const queue = [...entries];
const problems = [];
while (queue.length) {
  const f = queue.shift();
  for (const dep of importsOf(f)) {
    const chain = () => { const c = [rel(f)]; let p = via.get(f); while (p) { c.unshift(rel(p)); p = via.get(p); } return c.join(" → "); };
    if (dep.pkg) {
      if (dep.pkg.startsWith("@supabase/")) problems.push(`${chain()} imports ${dep.pkg}`);
      continue;
    }
    if (!dep.file) continue;
    const r = rel(dep.file);
    if (isAdmin(dep.file)) problems.push(`${chain()} imports admin code ${r}`);
    else if (FORBIDDEN_FILES.some((rx) => rx.test(r))) problems.push(`${chain()} imports ${r}`);
    if (!via.has(dep.file)) { via.set(dep.file, f); queue.push(dep.file); }
  }
}

if (problems.length) {
  console.error(`admin/public separation check FAILED — ${problems.length} problem(s):\n  ` + [...new Set(problems)].slice(0, 40).join("\n  "));
  process.exit(1);
}
console.log(`admin/public separation check passed: ${entries.length} public route files reach ${via.size} modules; none reaches Supabase, the admin libraries, admin code or the middleware`);
