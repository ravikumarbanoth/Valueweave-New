#!/usr/bin/env node
// Redirect and retired-URL verification over HTTP (Phase 4). READ-ONLY.
//
//   node scripts/static/check-redirects.mjs --site http://localhost:3002 [--out report.json] [--header "Name: value"]
//
// Works against any host serving the site (next start, a static host for the
// export, a preview deployment):
//   - all 315 approved redirects answer 301 with the approved Location, and the
//     Location answers 200 — one hop, no chain;
//   - a concrete URL for each of the 15 retired patterns answers 404 with the
//     static not-found page that explains the retirement;
//   - every URL in /sitemap.xml answers 200;
//   - with --admin 404 (the static public host): /admin URLs answer 404 with the
//     public not-found page and reference no admin code;
//     with --admin gate (the full app, run privately with Supabase settings):
//     /admin URLs redirect a visitor without a session to /admin/sign-in, which
//     renders, and the OAuth callback without a code returns to it.

import fs from "node:fs";

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const SITE = arg("--site"), OUT = arg("--out"), ADMIN = arg("--admin");
const table = JSON.parse(fs.readFileSync(new URL("../../content/redirects/redirects.json", import.meta.url), "utf8"));
const HEADERS = Object.fromEntries(process.argv.flatMap((a, i) => (a === "--header" ? [process.argv[i + 1].split(/:\s*/)] : [])));
const get = (u) => fetch(SITE + u, { redirect: "manual", headers: HEADERS });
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

// Admin separation.
if (ADMIN) {
  report.admin = [];
  for (const u of ["/admin", "/admin/research", "/admin/knowledge-graph", "/admin/seo"]) {
    const res = await get(u);
    const body = res.status === 200 || res.status === 404 ? await res.text() : "";
    const row = { url: u, status: res.status, location: res.headers.get("location") };
    if (ADMIN === "404") {
      if (res.status !== 404 || !body.includes('data-testid="not-found"')) row.problem = "expected the public 404 page";
      else if (/app\/admin|AdminShell|admin-sidebar/.test(body)) row.problem = "the 404 page references admin code";
    } else if (ADMIN === "gate") {
      if (![302, 303, 307, 308].includes(res.status) || !String(row.location).includes(`/admin/sign-in?next=${encodeURIComponent(u)}`)) row.problem = "expected a redirect to /admin/sign-in";
    }
    report.admin.push(row);
  }
  if (ADMIN === "gate") {
    // The admin's own sign-in renders without a session (no redirect loop), and
    // the callback without a code goes back to it with an error.
    const page = await get("/admin/sign-in");
    const html = page.status === 200 ? await page.text() : "";
    report.admin.push({ url: "/admin/sign-in", status: page.status,
      ...(page.status === 200 && html.includes('data-testid="admin-sign-in"') ? {} : { problem: "expected the admin sign-in page" }) });
    const cb = await get("/admin/auth/callback");
    report.admin.push({ url: "/admin/auth/callback", status: cb.status, location: cb.headers.get("location"),
      ...([302, 303, 307, 308].includes(cb.status) && String(cb.headers.get("location")).includes("/admin/sign-in?error=1") ? {} : { problem: "expected a redirect to /admin/sign-in?error=1" }) });
  } else if (ADMIN === "404") {
    for (const u of ["/admin/sign-in", "/admin/auth/callback"]) {
      const res = await get(u);
      report.admin.push({ url: u, status: res.status, ...(res.status === 404 ? {} : { problem: "the admin sign-in must not exist on the public host" }) });
    }
  }
}

const bad = report.redirects.filter((r) => r.problem);
const badAdmin = (report.admin || []).filter((r) => r.problem);
const badRetired = report.retired.filter((r) => r.problem);
report.summary = {
  redirects: report.redirects.length, redirects_ok: report.redirects.length - bad.length,
  retired: report.retired.length, retired_ok: report.retired.length - badRetired.length,
  sitemap_urls: report.sitemap.checked, sitemap_failures: report.sitemap.failures.length,
  ...(ADMIN ? { admin_mode: ADMIN, admin_urls: report.admin.length, admin_ok: report.admin.length - badAdmin.length } : {}),
};
report.redirects.sort((a, b) => a.from.localeCompare(b.from));
if (OUT) fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
for (const r of bad.slice(0, 20)) console.log(`FAIL redirect ${r.from}: ${r.status} -> ${r.location} (${r.problem})`);
for (const r of badRetired) console.log(`FAIL retired ${r.url}: ${r.status}`);
for (const r of report.sitemap.failures.slice(0, 20)) console.log(`FAIL sitemap ${r.url}: ${r.status}`);
for (const r of badAdmin) console.log(`FAIL admin ${r.url}: ${r.status} ${r.location || ""} (${r.problem})`);
console.log(JSON.stringify(report.summary));
process.exit(bad.length || badRetired.length || report.sitemap.failures.length || badAdmin.length ? 1 : 0);
