#!/usr/bin/env node
// Prints, for GitHub Actions, the PUBLIC Supabase URL and anon key that the
// site ships to every browser, so a CI build of `main` can read published
// research articles the way the live site did. Read-only: the anon role is
// limited by row-level security to published rows.
//
// Source: the frontend/.next build committed to Git history on 2026-05-19.
// Only a key whose role is "anon" and whose project ref matches the URL is
// accepted. The key is masked in the job log and written to $GITHUB_ENV.

import fs from "node:fs";
import { execFileSync } from "node:child_process";

const decode = (jwt) => { try { return JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8")); } catch { return null; } };

const top = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const git = (...a) => execFileSync("git", a, { cwd: top, encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] });
const FILE = "frontend/.next/server/middleware.js";

let found = null;
for (const c of git("log", "--all", "--format=%H", "--", FILE).trim().split("\n").filter(Boolean)) {
  let js;
  try { js = git("show", `${c}:${FILE}`); } catch { continue; }
  const url = (js.match(/https:\/\/[a-z0-9]{20}\.supabase\.co/) || [])[0];
  if (!url) continue;
  const ref = new URL(url).hostname.split(".")[0];
  for (const m of js.matchAll(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g)) {
    const p = decode(m[0]);
    if (p?.role && p.role !== "anon") { console.error(`refusing: non-anon key ("${p.role}") in history`); process.exit(1); }
    if (p?.role === "anon" && p.ref === ref) { found = { url, key: m[0] }; break; }
  }
  if (found) break;
}
if (!found) { console.error("no public anon key found in Git history"); process.exit(1); }

console.log(`::add-mask::${found.key}`);
if (!process.env.GITHUB_ENV) { console.error("GITHUB_ENV is not set (this script is for GitHub Actions)"); process.exit(1); }
fs.appendFileSync(process.env.GITHUB_ENV,
  `NEXT_PUBLIC_SUPABASE_URL=${found.url}\nNEXT_PUBLIC_SUPABASE_ANON_KEY=${found.key}\n`);
console.log(`public Supabase config set (project ${new URL(found.url).hostname.slice(0, 4)}…, anon role)`);
