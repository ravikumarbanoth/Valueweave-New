#!/usr/bin/env node
// Static export validation build (Phase 4). READ-ONLY on the working tree.
//
//   node scripts/static/export-build.mjs --out <dir>
//
// Builds the public site with `output: "export"` into a standalone static
// directory, the form any static host (Cloudflare Pages, Netlify, S3, nginx…)
// can serve with no server at all:
//
//   1. copies frontend/ to a scratch directory, leaving out /admin and the
//      middleware that guards it — both render on request with Supabase and are
//      separated from the public site in Phase 5 (Admin & Publishing
//      Separation). Nothing in the working tree is changed or deleted;
//   2. runs `STATIC_EXPORT=1 next build` there (next.config.js switches to
//      output: "export" with unoptimised images);
//   3. writes the approved redirect table to out/_redirects (exact paths, 301),
//      the format Cloudflare Pages and Netlify read;
//   4. copies the result to --out.
// Verification of the result is scripts/static/check-export.mjs.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const OUT = path.resolve(arg("--out") || path.join(ROOT, "out"));
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "vw-export-"));

const SKIP = new Set(["node_modules", ".next", "out", ".vercel", "middleware.js", "tsconfig.tsbuildinfo"]);
const ADMIN_ONLY = [path.join("app", "admin")];
fs.cpSync(ROOT, WORK, {
  recursive: true,
  filter: (src) => {
    const rel = path.relative(ROOT, src);
    if (!rel) return true;
    if (SKIP.has(rel.split(path.sep)[0]) && !rel.includes(path.sep)) return false;
    return !ADMIN_ONLY.some((a) => rel === a || rel.startsWith(a + path.sep));
  },
});
fs.symlinkSync(path.join(ROOT, "node_modules"), path.join(WORK, "node_modules"), "dir");
console.log(`export: building in ${WORK} (without app/admin and middleware.js)`);

execFileSync("npx", ["next", "build"], { cwd: WORK, stdio: "inherit", env: { ...process.env, STATIC_EXPORT: "1", NEXT_TELEMETRY_DISABLED: "1" } });

const out = path.join(WORK, "out");
const table = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "redirects", "redirects.json"), "utf8"));
fs.writeFileSync(path.join(out, "_redirects"),
  "# Approved redirect table (content/redirects/redirects.json): exact paths, one hop, 301.\n" +
  table.redirects.map((r) => `${r.from} ${r.to} ${r.status}`).join("\n") + "\n");

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(out, OUT, { recursive: true });
fs.rmSync(WORK, { recursive: true, force: true });
console.log(`export: wrote ${OUT} (with _redirects, ${table.redirects.length} rules)`);
