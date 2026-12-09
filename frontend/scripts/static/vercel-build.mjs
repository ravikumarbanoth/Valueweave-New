#!/usr/bin/env node
// Vercel build entry point (package.json "vercel-build", which Vercel runs in
// place of "build"). One repository, two kinds of Vercel deployment, chosen by
// whether the project has Supabase settings:
//
//   PUBLIC SITE (no NEXT_PUBLIC_SUPABASE_URL / _ANON_KEY — valueweave.in):
//     the admin (app/admin) and its middleware are removed from Vercel's
//     disposable build checkout, then `npm run build` runs with every gate.
//     The deployment contains no admin route, no admin JavaScript and no
//     middleware: /admin is the public 404, exactly like the static export.
//
//   PRIVATE ADMIN (both Supabase settings present — a separate, protected
//     project): the full application, admin included, is built with
//     `next build`. (The public-output gates are not run: a private admin
//     build legitimately carries the anon key in its admin JavaScript.)
//
// Files are only ever removed inside Vercel's build container (VERCEL=1); run
// anywhere else, this script refuses rather than delete a working checkout.

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const run = (cmd) => execSync(cmd, { cwd: ROOT, stdio: "inherit", env: process.env });
const hasSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

if (hasSupabase) {
  console.log("vercel-build: Supabase settings present → PRIVATE ADMIN build (full application, admin included)");
  run("npx next build");
  process.exit(0);
}

console.log("vercel-build: no Supabase settings → PUBLIC SITE build (admin and middleware left out)");
if (process.env.VERCEL !== "1" && process.env.VW_DISPOSABLE_CHECKOUT !== "1") {
  console.error("vercel-build: refusing to remove app/admin outside Vercel's build container. " +
    "Use `npm run build` locally, or set VW_DISPOSABLE_CHECKOUT=1 in a throwaway copy.");
  process.exit(1);
}
for (const p of [path.join(ROOT, "app", "admin"), path.join(ROOT, "middleware.js")]) {
  if (fs.existsSync(p)) { fs.rmSync(p, { recursive: true, force: true }); console.log(`vercel-build: removed ${path.relative(ROOT, p)} from the build checkout`); }
}
run("npm run build");
