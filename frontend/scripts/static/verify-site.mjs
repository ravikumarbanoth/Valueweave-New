#!/usr/bin/env node
// End-to-end SEO and content verification over HTTP (Phase 6). READ-ONLY.
//
//   node scripts/static/verify-site.mjs --site <origin> [--out report.json] [--header "Name: value"]
//
// Host-agnostic: run it against `next start`, the static export served by
// serve-static.mjs, or a Vercel preview. Fails unless:
//   - /robots.txt allows the site, blocks /admin and names the sitemap;
//   - /sitemap.xml lists only https://valueweave.in URLs, no duplicates, none of
//     them a redirect source, retired pattern or /admin;
//   - every sitemap page answers 200 as HTML with <html lang="en">, a title,
//     a meta description, a canonical equal to its own https://valueweave.in URL,
//     og:url equal to it, og:title, og:description, og:image and a Twitter card;
//   - every JSON-LD block parses, declares schema.org, and every
//     https://valueweave.in URL inside it is a sitemap page or a public file;
//   - research articles written in Telugu carry lang="te" on their body, and
//     English ones do not (Telugu letters > 30% of the letters in the article);
//   - every non-page URL in JSON-LD (the logo…) answers 200;
//   - no two pages share a title;
//   - the share image answers 200 as a 1200×630 PNG.

import fs from "node:fs";

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const SITE = arg("--site").replace(/\/$/, ""), OUT = arg("--out");
const HEADERS = Object.fromEntries(process.argv.flatMap((a, i) => (a === "--header" ? [process.argv[i + 1].split(/:\s*/)] : [])));
const BASE = "https://valueweave.in";
const table = JSON.parse(fs.readFileSync(new URL("../../content/redirects/redirects.json", import.meta.url), "utf8"));
const REDIRECT_FROM = new Set(table.redirects.map((r) => r.from));
const retiredRx = table.retired.map((t) => new RegExp("^" + t.pattern.split("/").map((p) =>
  p === ":id+" ? "[^/]+(?:/[^/]+)*" : p.startsWith(":") ? "[^/]+" : p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("/") + "$"));

const problems = [];
const fail = (m) => problems.push(m);
const get = (p) => fetch(SITE + p, { headers: HEADERS, redirect: "manual" });
const batch = async (items, n, fn) => { for (let i = 0; i < items.length; i += n) await Promise.all(items.slice(i, i + n).map(fn)); };
const meta = (h, attr, key) => (h.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`)) || [])[1];

// robots.txt
{
  const res = await get("/robots.txt");
  const t = await res.text();
  if (res.status !== 200) fail(`robots.txt: ${res.status}`);
  if (!/User-Agent: \*/i.test(t) || !/Allow: \//.test(t)) fail("robots.txt: must allow the site to all agents");
  if (!/Disallow: \/admin/.test(t)) fail("robots.txt: must disallow /admin");
  if (!t.includes(`Sitemap: ${BASE}/sitemap.xml`)) fail("robots.txt: must name the sitemap");
  const disallows = [...t.matchAll(/Disallow: (\S+)/g)].map((m) => m[1]);
  if (disallows.some((d) => d !== "/admin")) fail(`robots.txt: unexpected Disallow ${disallows}`);
}

// sitemap.xml
const sm = await get("/sitemap.xml");
const smText = await sm.text();
if (sm.status !== 200 || !/xml/.test(sm.headers.get("content-type") || "")) fail(`sitemap.xml: ${sm.status} ${sm.headers.get("content-type")}`);
const locs = [...smText.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const paths = locs.map((u) => u.replace(BASE, "") || "/");
const pathSet = new Set(paths);
if (pathSet.size !== locs.length) fail("sitemap.xml: duplicate URLs");
for (const u of locs) if (!u.startsWith(BASE)) fail(`sitemap.xml: ${u} is not on ${BASE}`);
for (const p of paths) {
  if (REDIRECT_FROM.has(p)) fail(`sitemap.xml: lists the redirect source ${p}`);
  if (retiredRx.some((rx) => rx.test(p))) fail(`sitemap.xml: lists the retired URL ${p}`);
  if (p === "/admin" || p.startsWith("/admin/")) fail(`sitemap.xml: lists ${p}`);
}

// Every page.
const titles = new Map();
const linkedFiles = new Map(); // non-page site URLs referenced from JSON-LD (logo, images): fetched below
const telugu = { te: [], en: [] };
let jsonLdBlocks = 0, jsonLdUrls = 0;
await batch(paths, 16, async (p) => {
  const url = BASE + (p === "/" ? "" : p);
  const res = await get(p);
  if (res.status !== 200) return fail(`${p}: HTTP ${res.status}`);
  if (!/text\/html/.test(res.headers.get("content-type") || "")) fail(`${p}: content-type ${res.headers.get("content-type")}`);
  const h = await res.text();
  if (!/<html lang="en"/.test(h)) fail(`${p}: <html lang="en"> missing`);
  const title = (h.match(/<title>([^<]*)<\/title>/) || [])[1];
  if (!title) fail(`${p}: no <title>`); else titles.set(title, [...(titles.get(title) || []), p]);
  if (!meta(h, "name", "description")) fail(`${p}: no meta description`);
  const canon = (h.match(/<link rel="canonical" href="([^"]*)"/) || [])[1];
  if (canon !== url) fail(`${p}: canonical ${canon || "missing"}`);
  if (meta(h, "property", "og:url") !== url) fail(`${p}: og:url ${meta(h, "property", "og:url") || "missing"}`);
  for (const k of ["og:title", "og:description", "og:image"]) if (!meta(h, "property", k)) fail(`${p}: no ${k}`);
  if (!meta(h, "name", "twitter:card")) fail(`${p}: no twitter:card`);
  if (/<meta name="robots" content="[^"]*noindex/.test(h)) fail(`${p}: noindex`);

  for (const [, raw] of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    jsonLdBlocks++;
    let data;
    try { data = JSON.parse(raw); } catch (e) { fail(`${p}: JSON-LD does not parse (${e.message.slice(0, 60)})`); continue; }
    for (const node of Array.isArray(data) ? data : [data]) {
      if (!String(node?.["@context"] || "").includes("schema.org")) fail(`${p}: JSON-LD without a schema.org @context`);
      if (!node?.["@type"] && !node?.["@graph"]) fail(`${p}: JSON-LD without @type`);
    }
    const walk = (v) => {
      if (typeof v === "string") {
        if (v.startsWith(BASE)) {
          jsonLdUrls++;
          const q = new URL(v).pathname.replace(/(.)\/$/, "$1") || "/";
          if (!pathSet.has(q)) (linkedFiles.get(q) || linkedFiles.set(q, p).get(q));
        }
      } else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(data);
  }

  if (p.startsWith("/research/")) {
    const body = (h.split("<main")[1] || h).split("</main>")[0].replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
    const te = (body.match(/[\u0C00-\u0C7F]/g) || []).length, la = (body.match(/[A-Za-z]/g) || []).length;
    const expectTe = te > 0.3 * (te + la);
    const hasTe = /<div lang="te"/.test(h);
    (hasTe ? telugu.te : telugu.en).push(p);
    if (expectTe !== hasTe) fail(`${p}: lang="te" is ${hasTe ? "set" : "missing"} but ${Math.round((100 * te) / Math.max(1, te + la))}% of its letters are Telugu`);
  }
});

// Every non-page URL that structured data points at must exist (e.g. the logo).
for (const [f, page] of linkedFiles) {
  const res = await get(f);
  if (res.status !== 200) fail(`${page}: JSON-LD links ${f}, which answers ${res.status}`);
}

// Share image.
{
  const res = await get("/og-image.png");
  const buf = Buffer.from(await res.arrayBuffer());
  const w = buf.readUInt32BE(16), hgt = buf.readUInt32BE(20);
  if (res.status !== 200 || buf.toString("ascii", 1, 4) !== "PNG" || w !== 1200 || hgt !== 630) fail(`og-image.png: ${res.status}, ${w}×${hgt}`);
}

const duplicateTitles = [...titles].filter(([, ps]) => ps.length > 1).map(([t, ps]) => ({ title: t, pages: ps.length }));
const report = {
  site: SITE,
  summary: {
    sitemap_pages: paths.length, pages_ok: paths.length - new Set(problems.map((m) => m.split(":")[0])).size,
    json_ld_blocks: jsonLdBlocks, json_ld_site_urls: jsonLdUrls, json_ld_files_checked: linkedFiles.size,
    research_articles: telugu.te.length + telugu.en.length, telugu_articles: telugu.te.length, english_articles: telugu.en.length,
    distinct_titles: titles.size, duplicate_titles: duplicateTitles.length, problems: problems.length,
  },
  duplicate_titles: duplicateTitles,
  problems: problems.slice(0, 200),
};
for (const d of duplicateTitles) fail(`${d.pages} pages share the title "${d.title}"`);
report.summary.problems = problems.length; report.problems = problems.slice(0, 200);
if (OUT) fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
for (const m of problems.slice(0, 30)) console.log(`FAIL ${m}`);
console.log(JSON.stringify(report.summary));
process.exit(problems.length ? 1 : 0);
