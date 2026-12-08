#!/usr/bin/env node
// Browser checks for the static site (Phase 3). READ-ONLY.
//
//   node scripts/static/browser-checks.mjs --site http://localhost:3002 [--old http://localhost:3001] [--out report.json]
//
// 1. Zero runtime dependencies: loads public pages in Chromium, types into the
//    header search, and records every network request. Any request to a
//    Supabase host or to an /api/ route, and any page error, is a failure.
// 2. Explorer parity (with --old): for /knowledge with ?type&page and ?q, the
//    result links main renders on the server are compared, in order, with the
//    links the static explorer renders in the browser.

import fs from "node:fs";
import { createRequire } from "node:module";
// Playwright is a CI/dev tool, not a site dependency: resolve it from the
// project, NODE_PATH or a global install rather than package.json.
const { chromium } = createRequire(import.meta.url)("playwright");

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const SITE = arg("--site"), OLD = arg("--old"), OUT = arg("--out");
const json = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

const PAGES = ["/", "/research", "/research/battery-recycling-business-india", "/research/aif-agriculture-infrastructure-fund-telugu",
  "/ideas", "/ideas/soil-testing-micro-lab", "/districts", "/districts/warangal", "/districts/medak", "/districts/hyderabad", "/business-ideas/guntur",
  "/schemes", "/schemes/pradhan-mantri-mudra-yojana", "/skills", "/resources", "/readiness", "/manufacturing", "/ai",
  "/knowledge", "/knowledge?type=skill", "/knowledge?type=msme&page=2", "/knowledge?q=electrician", "/knowledge?q=zzzzqq",
  "/knowledge/district/warangal", "/knowledge/business/aluminium-fabrication", "/opportunity-radar", "/opportunity-radar/students",
  "/start/student", "/discover", "/about", "/privacy", "/terms"];

const isSupabase = (u) => /supabase\.(co|in)/.test(new URL(u).hostname);
const isApi = (u) => new URL(u).pathname.startsWith("/api/");

const browser = await chromium.launch();
const report = { site: SITE, pages: [], violations: [], explorer: [] };

for (const path of PAGES) {
  const page = await browser.newPage();
  const requests = [], errors = [];
  page.on("request", (r) => requests.push(r.url()));
  page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 200)));
  const res = await page.goto(SITE + path, { waitUntil: "networkidle" });
  if (path === "/") {
    // Use the header search the way a visitor does.
    await page.click('[data-testid="header-search-toggle"]').catch(() => {});
    const box = page.locator('#header-search-panel input').first();
    if (await box.count()) { await box.fill("electrician"); await page.waitForTimeout(1200); }
  }
  const bad = requests.filter((u) => isSupabase(u) || isApi(u));
  report.pages.push({ path, status: res?.status(), requests: requests.length, supabase_or_api: bad, page_errors: errors });
  if (bad.length || errors.length || (res && res.status() >= 400)) report.violations.push({ path, status: res?.status(), bad, errors });
  console.log(`${bad.length || errors.length ? "FAIL" : "ok  "} ${res?.status()} ${path}  (${requests.length} requests${bad.length ? `, ${bad.length} to Supabase/API` : ""}${errors.length ? `, ${errors.length} errors` : ""})`);
  await page.close();
}

// Retired features and unknown URLs: HTTP 404 and the static not-found page,
// whose heading says which (the retired check runs in the browser).
for (const [path, heading] of [["/dashboard", "This feature has been retired"], ["/profile/someone", "This feature has been retired"],
  ["/questions", "This feature has been retired"], ["/no-such-page", "find that page"]]) {
  const page = await browser.newPage();
  const errors = [], requests = [];
  page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 200)));
  page.on("request", (r) => requests.push(r.url()));
  const res = await page.goto(SITE + path, { waitUntil: "networkidle" });
  const text = (await page.locator('[data-testid="not-found-heading"]').textContent().catch(() => "")) || "";
  const bad = requests.filter((u) => isSupabase(u) || isApi(u));
  const ok = res?.status() === 404 && text.includes(heading) && !errors.length && !bad.length;
  (report.not_found ??= []).push({ path, status: res?.status(), heading: text.trim(), ok });
  if (!ok) report.violations.push({ path, status: res?.status(), heading: text.trim(), errors, bad });
  console.log(`${ok ? "ok  " : "FAIL"} ${res?.status()} ${path}  "${text.trim()}"`);
  await page.close();
}

// Header search actually shows suggestions (ranked in the browser).
{
  const page = await browser.newPage();
  await page.goto(SITE + "/research", { waitUntil: "networkidle" });
  await page.click('[data-testid="header-search-toggle"]');
  const box = page.locator('#header-search-panel input').first();
  await box.fill("pmegp");
  await page.waitForTimeout(1500);
  const options = await page.locator('#header-search-panel [role="option"]').allTextContents();
  report.header_search = { query: "pmegp", suggestions: options.slice(0, 5) };
  console.log(`header search "pmegp": ${options.length} suggestions${options[0] ? ` — first: ${options[0].trim().slice(0, 60)}` : ""}`);
  if (!options.length) report.violations.push({ path: "header search", bad: ["no suggestions for pmegp"] });
  await page.close();
}

if (OLD) {
  const types = ["district", "industry", "business", "msme", "skill", "scheme", "crop", "certification", "institution", "provider",
    "machinery", "market", "bank", "material", "export", "soil", "climate", "state", "country"];
  const entities = json("content/knowledge/kg_entities.json");
  const { TYPE_BY_URL: TYPE } = await import("../../lib/knowledge-shared.js");
  const urls = [];
  for (const t of types) {
    const n = entities.filter((e) => e.entity_type === TYPE[t]).length;
    for (let p = 1; p <= Math.max(1, Math.ceil(n / 24)); p++) urls.push(`/knowledge?type=${t}${p > 1 ? `&page=${p}` : ""}`);
  }
  for (const q of ["electrician", "pmegp", "dairy", "medak", "solar", "weldng", "loan", "millet", "తెలంగాణ", "vyavasayam", "zzzzqq", "ai"])
    urls.push(`/knowledge?q=${encodeURIComponent(q)}`);
  urls.push("/knowledge?q=solar&type=skill", "/knowledge?q=bank&type=scheme");

  const linksFromHtml = (html) => {
    const main = html.split("<main")[1]?.split("</main>")[0] || "";
    return [...main.matchAll(/href="(\/(?:knowledge\/[a-z]+\/[a-z0-9-]+|research\/[a-z0-9-]+|knowledge\?[^"]*))"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  };
  for (const u of urls) {
    const oldHtml = await (await fetch(OLD + u)).text();
    const page = await browser.newPage();
    await page.goto(SITE + u, { waitUntil: "networkidle" });
    await page.waitForFunction(() => !document.querySelector('[data-testid="explorer-loading"]'), null, { timeout: 15000 }).catch(() => {});
    const newHtml = await page.content();
    await page.close();
    const a = linksFromHtml(oldHtml), b = linksFromHtml(newHtml);
    const same = JSON.stringify(a) === JSON.stringify(b);
    const sameSet = JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
    report.explorer.push({ url: u, same, ...(same ? {} : { same_set: sameSet, old_count: a.length, new_count: b.length, old_first: a.slice(0, 5), new_first: b.slice(0, 5) }) });
    console.log(`${same ? "same   " : sameSet ? "ORDER  " : "DIFFERS"} ${u}  (${a.length} links)`);
  }
}

await browser.close();
report.summary = {
  pages: report.pages.length, violations: report.violations.length,
  explorer_urls: report.explorer.length, explorer_identical: report.explorer.filter((r) => r.same).length,
  explorer_different: report.explorer.filter((r) => !r.same && !r.same_set).length,
};
if (OUT) fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report.summary));
process.exit(report.violations.length || report.summary.explorer_different ? 1 : 0);
