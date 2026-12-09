#!/usr/bin/env node
// READ-ONLY export of the published research articles (one-time in Phase 1;
// since Phase 5 also the first step of scripts/content/sync.mjs).
//
// Reads exactly what any visitor's browser can read: the public Supabase URL and
// the public ANON key are taken from valueweave.in's own JavaScript bundle, and
// Row Level Security on research_articles returns published rows only. Nothing
// is written to Supabase. The key is never printed or saved; a key whose role is
// not "anon" is refused.
//
//   node scripts/research/export-published.mjs [--site https://valueweave.in] [--out FILE]
//
// Output: every column of every published row, unmodified (JSON strings keep the
// exact Unicode text), plus a small report with per-row character counts and
// SHA-256 of each body for the converter's byte-exact checks.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const SITE = arg("--site", "https://valueweave.in").replace(/\/$/, "");
const OUT = path.resolve(arg("--out", "content/research/_import/supabase-published.json"));

async function text(url) {
  const res = await fetch(url, { headers: { "user-agent": "valueweave-research-export" } });
  if (!res.ok) throw new Error(`${res.status} fetching ${url}`);
  return res.text();
}

function decodeJwtPayload(jwt) {
  try {
    return JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

async function discoverSupabase() {
  const pages = ["/", "/research", "/signin"];
  const scripts = new Set();
  for (const p of pages) {
    const html = await text(SITE + p);
    for (const m of html.matchAll(/src="(\/_next\/static\/[^"]+\.js)"/g)) scripts.add(m[1]);
  }
  let url = null;
  let key = null;
  for (const s of scripts) {
    const js = await text(SITE + s);
    url ||= (js.match(/https:\/\/[a-z0-9]{20}\.supabase\.co/) || [])[0] || null;
    for (const m of js.matchAll(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g)) {
      const payload = decodeJwtPayload(m[0]);
      if (payload?.role === "anon") { key = m[0]; break; }
      if (payload?.role && payload.role !== "anon") {
        throw new Error(`refusing: found a key with role "${payload.role}" in public JavaScript`);
      }
    }
    if (url && key) break;
  }
  if (!url || !key) throw new Error(`could not find the public Supabase URL/anon key in ${scripts.size} scripts`);
  return { url, key };
}

// Fallback when the live site is unavailable (e.g. HTTP 402): a build directory
// committed by accident on 2026-05-19 (frontend/.next) carries the same PUBLIC
// URL and anon key the site ships to browsers. Read it from Git history; accept
// only an anon-role key whose project ref matches the URL.
async function discoverFromGitHistory() {
  const { execFileSync } = await import("node:child_process");
  const top = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  // Run from the repository root: `git log -- <path>` resolves paths against cwd.
  const git = (...a) => execFileSync("git", a, { cwd: top, encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] });
  const commits = git("log", "--all", "--format=%H", "--", "frontend/.next/server/middleware.js").trim().split("\n").filter(Boolean);
  for (const c of commits) {
    let js;
    try { js = git("show", `${c}:frontend/.next/server/middleware.js`); } catch { continue; }
    const url = (js.match(/https:\/\/[a-z0-9]{20}\.supabase\.co/) || [])[0];
    if (!url) continue;
    const ref = new URL(url).hostname.split(".")[0];
    for (const m of js.matchAll(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g)) {
      const p = decodeJwtPayload(m[0]);
      if (p?.role === "anon" && p?.ref === ref) return { url, key: m[0] };
      if (p?.role && p.role !== "anon") throw new Error(`refusing: non-anon key ("${p.role}") in history`);
    }
  }
  throw new Error("no public anon key found in Git history");
}

// The public URL and anon key from the environment (what the publishing
// workflow and a local `npm run content:sync` provide). Only an anon-role key
// for the same project is accepted — never a service-role key.
function fromEnvironment() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const p = decodeJwtPayload(key);
  if (p?.role !== "anon") throw new Error(`refusing: NEXT_PUBLIC_SUPABASE_ANON_KEY has role "${p?.role}", expected "anon"`);
  const ref = new URL(url).hostname.split(".")[0];
  if (p.ref && p.ref !== ref) throw new Error("refusing: the anon key belongs to a different project than the URL");
  return { url, key };
}

async function main() {
  let found = fromEnvironment();
  if (!found) {
    try {
      found = await discoverSupabase();
    } catch (e) {
      console.log(`live site unavailable (${e.message}); using the public build committed in Git history`);
      found = await discoverFromGitHistory();
    }
  }
  const { url, key } = found;
  console.log(`supabase project: ${new URL(url).hostname.split(".")[0].slice(0, 4)}… (anon role confirmed)`);

  const endpoint = `${url}/rest/v1/research_articles?select=*&status=eq.published&order=published_at.desc`;
  const res = await fetch(endpoint, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/json", Prefer: "count=exact" },
  });
  if (!res.ok) throw new Error(`${res.status} reading research_articles`);
  const raw = await res.text();
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows)) throw new Error("unexpected response shape");

  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const report = rows.map((r) => ({
    slug: r.slug,
    status: r.status,
    content_codepoints: [...String(r.content ?? "")].length,
    content_utf16_length: String(r.content ?? "").length,
    content_sha256: crypto.createHash("sha256").update(String(r.content ?? ""), "utf8").digest("hex"),
  }));

  // Deterministic: when the published rows are the same as the committed export
  // (same rows, any order), the file is left untouched — including its
  // timestamp — so a sync with nothing new produces no diff at all.
  if (fs.existsSync(OUT)) {
    const prev = JSON.parse(fs.readFileSync(OUT, "utf8"));
    const key = (rs) => JSON.stringify([...rs].sort((a, b) => String(a.slug).localeCompare(String(b.slug))));
    if (Array.isArray(prev.rows) && key(prev.rows) === key(rows)) {
      console.log(`unchanged: ${rows.length} published rows, identical to ${path.relative(process.cwd(), OUT)}`);
      return;
    }
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({
    exported_at: new Date().toISOString(),
    source: "public anon read of research_articles where status = 'published' (RLS)",
    content_range: res.headers.get("content-range"),
    columns,
    rows,
  }, null, 2) + "\n");
  fs.writeFileSync(OUT.replace(/\.json$/, ".report.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(`exported ${rows.length} published rows, ${columns.length} columns: ${columns.join(", ")}`);
}

main().catch((e) => {
  console.error(`export failed: ${e.message}`);
  process.exit(1);
});
