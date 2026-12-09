#!/usr/bin/env node
// End-to-end browser verification with Supabase blocked (Phase 6). READ-ONLY.
//
//   node scripts/static/e2e.mjs --site <origin> [--out report.json] [--header "Name: value"]
//
// Chromium, with every request to *.supabase.co / *.supabase.in BLOCKED at the
// network layer (so a hidden dependency would break the page, not pass quietly):
//   1. key public pages answer 200 with no console errors, page errors, failed
//      requests or same-origin 4xx/5xx, and make no Supabase request at all;
//   2. search works: the header search suggests as you type and Enter opens the
//      results page; the /knowledge search box returns results;
//   3. the /discover assessment can be completed (all questions answered) and
//      shows a result with links onward;
//   4. on a phone (iPhone 13 emulation) the menu opens, lists the seven sections
//      and the assessment button, and navigates; no key page scrolls sideways.

import fs from "node:fs";
import { createRequire } from "node:module";
const { chromium, devices } = createRequire(import.meta.url)("playwright");

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const SITE = arg("--site").replace(/\/$/, ""), OUT = arg("--out");
const HEADERS = Object.fromEntries(process.argv.flatMap((a, i) => (a === "--header" ? [process.argv[i + 1].split(/:\s*/)] : [])));
const ORIGIN = new URL(SITE).origin;

const PAGES = ["/", "/research", "/research/battery-recycling-business-india", "/research/pmmy-mudra-loan-telugu",
  "/knowledge", "/knowledge?type=scheme", "/districts/warangal", "/ideas/soil-testing-micro-lab",
  "/schemes/pradhan-mantri-mudra-yojana", "/discover", "/privacy", "/terms"];
const isSupabase = (u) => /(^|\.)supabase\.(co|in)$/.test(new URL(u).hostname);

const report = { site: SITE, pages: [], search: {}, discover: {}, mobile: {}, third_party_hosts: {}, violations: [] };
const violate = (where, what) => { report.violations.push({ where, what }); console.log(`FAIL ${where}: ${what}`); };

const browser = await chromium.launch();
async function newContext(opts = {}) {
  const ctx = await browser.newContext(opts);
  ctx.blocked = [];
  await ctx.route("**/*", (route) => {
    const req = route.request(), u = req.url();
    if (isSupabase(u)) { ctx.blocked.push(u); return route.abort("blockedbyclient"); }
    // --header values (e.g. a preview's protection bypass) go to this site only,
    // never to third parties such as video or image hosts.
    if (Object.keys(HEADERS).length && new URL(u).origin === ORIGIN) return route.continue({ headers: { ...req.headers(), ...HEADERS } });
    return route.continue();
  });
  return ctx;
}
function watch(page) {
  // Third-party content (an article's externally hosted image, a YouTube
  // player) is recorded separately: whether another site answers is not a
  // fault of this one, and the network a check runs on may not reach it.
  //
  // Requests the browser itself cancels because the page navigated away
  // (net::ERR_ABORTED — typically Next.js prefetching the pages its links point
  // to) are not failures, and neither is Next's matching "Failed to fetch RSC
  // payload … Falling back to browser navigation" line for those same URLs.
  // Every other failed request, 4xx/5xx and page error still fails the run.
  const raw = { console: [], errors: [], failed: [], bad: [], external: [], aborted: new Set() };
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const at = m.location()?.url || "";
    if (/^Failed to load resource/.test(m.text()) && at && new URL(at).origin !== ORIGIN) return;
    raw.console.push(m.text().slice(0, 300));
  });
  page.on("pageerror", (e) => raw.errors.push(String(e.message).slice(0, 200)));
  page.on("requestfailed", (r) => {
    const text = r.failure()?.errorText || "";
    const line = `${r.url().slice(0, 120)} (${text})`;
    if (new URL(r.url()).origin !== ORIGIN && !isSupabase(r.url())) return raw.external.push(line);
    if (text === "net::ERR_ABORTED" && !isSupabase(r.url())) return raw.aborted.add(r.url().split("?")[0].replace(/\.txt$/, ""));
    raw.failed.push(line);
  });
  const w = {
    get console() {
      return raw.console.filter((c) => !(/^Failed to fetch RSC payload for (\S+)/.test(c) && raw.aborted.has(c.match(/^Failed to fetch RSC payload for (\S+?)\.?\s/)?.[1]?.split("?")[0])));
    },
    get errors() { return raw.errors; }, get failed() { return raw.failed; }, get bad() { return raw.bad; },
    get external() { return raw.external; }, get aborted() { return [...raw.aborted]; },
  };
  page.on("response", (r) => {
    const u = new URL(r.url());
    if (u.origin === ORIGIN && r.status() >= 400) raw.bad.push(`${r.status()} ${u.pathname}`);
    if (u.origin !== ORIGIN) report.third_party_hosts[u.hostname] = (report.third_party_hosts[u.hostname] || 0) + 1;
  });
  return w;
}

// 1. Key pages.
{
  const ctx = await newContext();
  for (const path of PAGES) {
    const page = await ctx.newPage();
    const w = watch(page);
    const res = await page.goto(SITE + path, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    const row = { path, status: res?.status(), console: w.console, errors: w.errors, failed: w.failed, bad: w.bad, aborted_prefetches: w.aborted.length };
    report.pages.push(row);
    if (w.external.length) (report.external_failures ??= []).push({ path, requests: w.external });
    if (res?.status() !== 200) violate(path, `HTTP ${res?.status()}`);
    for (const k of ["console", "errors", "failed", "bad"]) if (w[k].length) violate(path, `${k}: ${w[k].join(" | ")}`);
    console.log(`${row.status === 200 && !w.console.length && !w.errors.length && !w.failed.length && !w.bad.length ? "ok  " : "FAIL"} ${row.status} ${path}`);
    await page.close();
  }
  if (ctx.blocked.length) violate("network", `${ctx.blocked.length} Supabase requests attempted: ${ctx.blocked.slice(0, 3).join(", ")}`);
  report.supabase_requests_blocked = ctx.blocked.length;
  await ctx.close();
}

// 2. Search.
{
  const ctx = await newContext();
  const page = await ctx.newPage();
  const w = watch(page);
  await page.goto(SITE + "/research", { waitUntil: "networkidle" });
  await page.click('[data-testid="header-search-toggle"]');
  const box = page.locator("#header-search-panel input").first();
  await box.fill("pmegp");
  await page.waitForSelector('#header-search-panel [role="option"]', { timeout: 15000 }).catch(() => {});
  const suggestions = await page.locator('#header-search-panel [role="option"]').count();
  await box.press("Enter");
  await page.waitForURL(/\/knowledge\?q=pmegp/, { timeout: 15000 }).catch(() => {});
  await page.waitForFunction(() => !document.querySelector('[data-testid="explorer-loading"]'), null, { timeout: 15000 }).catch(() => {});
  const resultLinks = await page.locator('main a[href^="/knowledge/"], main a[href^="/research/"]').count();
  report.search.header = { query: "pmegp", suggestions, landed_on: new URL(page.url()).pathname + new URL(page.url()).search, result_links: resultLinks };
  if (!suggestions) violate("search", "header search showed no suggestions for pmegp");
  if (!/\/knowledge\?q=pmegp/.test(page.url())) violate("search", `Enter did not open /knowledge?q=pmegp (at ${page.url()})`);
  if (!resultLinks) violate("search", "the results page shows no results for pmegp");

  await page.waitForLoadState("networkidle").catch(() => {}); // let prefetches settle before leaving
  await page.goto(SITE + "/knowledge", { waitUntil: "networkidle" });
  const kbox = page.locator('[data-testid="explorer-search-input"]').first();
  if (await kbox.count()) {
    await kbox.fill("solar");
    await kbox.press("Enter");
    await page.waitForURL(/q=solar/, { timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => !document.querySelector('[data-testid="explorer-loading"]'), null, { timeout: 15000 }).catch(() => {});
    const n = await page.locator('main a[href^="/knowledge/"], main a[href^="/research/"]').count();
    report.search.knowledge = { query: "solar", result_links: n };
    if (!n) violate("search", "/knowledge search returned nothing for solar");
  } else violate("search", "/knowledge has no search box");
  for (const k of ["console", "errors", "failed", "bad"]) if (w[k].length) violate("search", `${k}: ${w[k].join(" | ")}`);
  if (ctx.blocked.length) violate("search", `${ctx.blocked.length} Supabase requests attempted`);
  console.log(`search: ${suggestions} suggestions for "pmegp", ${resultLinks} result links; /knowledge "solar": ${report.search.knowledge?.result_links ?? 0}`);
  await ctx.close();
}

// 3. The assessment, completed.
{
  const ctx = await newContext();
  const page = await ctx.newPage();
  const w = watch(page);
  await page.goto(SITE + "/discover", { waitUntil: "networkidle" });
  await page.click('[data-testid="discover-begin"]');
  let answered = 0;
  for (let i = 0; i < 40; i++) {
    const next = page.locator("button", { hasText: /Next →|See My Results/ }).first();
    if (!(await next.count())) break;
    const select = page.locator("select.input-field");
    if (await select.count()) {
      await select.selectOption("Telangana");
      await page.locator("div.max-h-56 button").first().click();
    } else {
      // The question's first answer: MCQ (A., B., …) or the Likert scale.
      const option = page.locator("div.mt-5 > button").nth(i % 2 === 0 ? 0 : 1);
      await option.click();
    }
    answered++;
    const last = /See My Results/.test(await next.textContent());
    await next.click();
    if (last) break;
  }
  await page.waitForTimeout(800);
  const heading = (await page.locator("h2.text-2xl").first().textContent().catch(() => "")) || "";
  const onward = await page.locator('a[href^="/ideas/"], a[href^="/knowledge?q="], a[href^="/research"]').count();
  report.discover = { questions_answered: answered, result_heading: heading.trim(), onward_links: onward };
  if (answered < 20) violate("discover", `only ${answered} questions could be answered`);
  if (!heading.trim()) violate("discover", "no result shown after the last question");
  if (!onward) violate("discover", "the result links nowhere");
  for (const k of ["console", "errors", "failed", "bad"]) if (w[k].length) violate("discover", `${k}: ${w[k].join(" | ")}`);
  if (ctx.blocked.length) violate("discover", `${ctx.blocked.length} Supabase requests attempted`);
  console.log(`discover: ${answered} questions answered → "${heading.trim()}", ${onward} onward links`);
  await ctx.close();
}

// 4. Phone.
{
  const ctx = await newContext({ ...devices["iPhone 13"] });
  const page = await ctx.newPage();
  const w = watch(page);
  await page.goto(SITE + "/", { waitUntil: "networkidle" });
  await page.click('[data-testid="mobile-nav-toggle"]');
  const nav = page.locator('nav[aria-label="Site"]');
  await nav.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  const labels = (await nav.locator("a").allTextContents()).map((t) => t.trim());
  const want = ["Research", "Districts", "Business Ideas", "Schemes & Support", "Skills & Careers", "Readiness", "Knowledge"];
  const missing = want.filter((l) => !labels.some((x) => x.includes(l)));
  const cta = await page.locator('[data-testid="mobile-nav-cta"]').isVisible().catch(() => false);
  await nav.locator("a", { hasText: "Research" }).first().click();
  await page.waitForURL(/\/research$/, { timeout: 10000 }).catch(() => {});
  const navigated = new URL(page.url()).pathname === "/research";
  const overflow = {};
  for (const p of ["/", "/research/pmmy-mudra-loan-telugu", "/knowledge", "/districts/warangal", "/ideas/soil-testing-micro-lab", "/discover", "/schemes/pradhan-mantri-mudra-yojana"]) {
    await page.goto(SITE + p, { waitUntil: "networkidle" });
    const px = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (px > 1) overflow[p] = px;
  }
  report.mobile = { device: "iPhone 13", menu_items: labels, missing, assessment_button: cta, menu_navigates: navigated, sideways_scroll: overflow };
  if (missing.length) violate("mobile", `menu lacks ${missing.join(", ")}`);
  if (!cta) violate("mobile", "menu has no assessment button");
  if (!navigated) violate("mobile", "tapping Research did not navigate");
  for (const [p, px] of Object.entries(overflow)) violate("mobile", `${p} scrolls sideways by ${px}px`);
  for (const k of ["errors", "bad"]) if (w[k].length) violate("mobile", `${k}: ${w[k].join(" | ")}`);
  console.log(`mobile: ${labels.length} menu links, assessment button ${cta}, navigates ${navigated}, sideways scroll on ${Object.keys(overflow).length} pages`);
  await ctx.close();
}

await browser.close();
report.summary = {
  pages: report.pages.length, pages_ok: report.pages.filter((p) => p.status === 200 && !p.console.length && !p.errors.length && !p.failed.length && !p.bad.length).length,
  supabase_requests: report.supabase_requests_blocked, violations: report.violations.length,
};
if (OUT) fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report.summary));
process.exit(report.violations.length ? 1 : 0);
