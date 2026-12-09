#!/usr/bin/env node
// Static content build verification (runs after `next build`, after the
// research check). Fails the build unless:
//   - every researched entity (647) is prerendered, with the canonical URL of
//     its own path, and the 56 legacy knowledge URLs are redirects, not pages;
//   - all 122 ideas are prerendered, with the researched-knowledge section
//     rendered into the HTML (not its loading state);
//   - no public page regenerates or renders on request (only /admin, which
//     Phase 5 separates, is dynamic), and middleware matches /admin only;
//   - the 315 approved redirects are served as 301s, each one hop to a
//     prerendered page, and no redirect source or retired pattern is a page;
//   - /sitemap.xml lists exactly the prerendered public pages, robots.txt
//     blocks /admin, and every listed page has a self-canonical, a description
//     and Open Graph title, description, url and image;
//   - every internal link on every page reaches a page (not a redirect, not a
//     retired URL, not a 404);
//   - /search-index.json exists, holds every entity and research article, and
//     contains no personal data or secrets;
//   - the public output (client JavaScript, prerendered HTML and RSC payloads)
//     contains no secret, the client JavaScript no contact details at all, and
//     every email or phone number on a page is one already published in the
//     reviewed content in Git (official helplines and training-centre
//     contacts in research articles), so nothing reaches a page from outside.

import fs from "node:fs";
import path from "node:path";
import { scanText, matchesOf } from "./scan.mjs";
import { loadPublishedContacts } from "./contacts.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const APP = path.join(ROOT, ".next", "server", "app");
const read = (p) => fs.readFileSync(p, "utf8");
const json = (p) => JSON.parse(read(p));
const problems = [];
const fail = (m) => problems.push(m);

const prerender = json(path.join(ROOT, ".next", "prerender-manifest.json"));
const entities = json(path.join(ROOT, "content", "knowledge", "kg_entities.json"));
const { URL_BY_TYPE, slugOf } = await import(path.join(ROOT, "lib", "knowledge-shared.js"));
const LEGACY = ["districts", "industries", "manufacturing", "products", "training", "skills", "schemes"]
  .flatMap((t) => json(path.join(ROOT, "data", `${t}.json`)).map((i) => `/knowledge/${t}/${i.slug}`));
for (const url of LEGACY) if (prerender.routes[url]) fail(`${url}: legacy knowledge page is still prerendered (it is a redirect)`);
const ideas = json(path.join(ROOT, "lib", "idea-library", "ideas.json"));

// Knowledge pages.
const knowledgeUrls = entities.map((e) => `/knowledge/${URL_BY_TYPE[e.entity_type]}/${slugOf(e)}`);
for (const url of knowledgeUrls) {
  const file = path.join(APP, `${url}.html`);
  if (!prerender.routes[url] || !fs.existsSync(file)) { fail(`${url}: not prerendered`); continue; }
  const canon = read(file).match(/<link rel="canonical" href="([^"]*)"/)?.[1];
  if (canon !== `https://valueweave.in${url}`) fail(`${url}: canonical ${canon}`);
}
if (prerender.dynamicRoutes["/knowledge/[type]/[slug]"]?.fallback !== false) fail("/knowledge/[type]/[slug] must have fallback: false");

// Idea pages.
for (const idea of ideas) {
  const url = `/ideas/${idea.slug}`;
  const file = path.join(APP, `${url}.html`);
  if (!prerender.routes[url] || !fs.existsSync(file)) { fail(`${url}: not prerendered`); continue; }
  const html = read(file);
  if (html.includes('data-testid="business-knowledge-loading"')) fail(`${url}: researched-knowledge section is still in its loading state`);
}
if (prerender.dynamicRoutes["/ideas/[slug]"]?.fallback !== false) fail("/ideas/[slug] must have fallback: false");

// No regeneration, and nothing public rendered on request.
for (const [route, v] of Object.entries(prerender.routes)) {
  if (v.initialRevalidateSeconds !== false) fail(`${route}: revalidates every ${v.initialRevalidateSeconds}s`);
}
const isAdmin = (r) => r === "/admin" || r.startsWith("/admin/");
const appPaths = Object.keys(json(path.join(ROOT, ".next", "server", "app-paths-manifest.json")))
  .map((k) => k.replace(/\/(page|route)$/, "") || "/").map((r) => (r === "" ? "/" : r));
for (const r of appPaths) {
  if (isAdmin(r) || r === "/_not-found") continue;
  if (r.includes("[")) { if (prerender.dynamicRoutes[r]?.fallback !== false) fail(`${r}: dynamic route without fallback: false`); }
  else if (!prerender.routes[r]) fail(`${r}: public route is not prerendered`);
}
const mw = json(path.join(ROOT, ".next", "server", "middleware-manifest.json"));
for (const m of Object.values(mw.middleware || {})) for (const x of m.matchers || [])
  if (!String(x.originalSource).startsWith("/admin")) fail(`middleware matches ${x.originalSource} (public routes must have no middleware)`);

// Redirects and retired patterns.
const table = json(path.join(ROOT, "content", "redirects", "redirects.json"));
const pages = new Set(Object.keys(prerender.routes).filter((r) => !isAdmin(r)));
const served = new Map(json(path.join(ROOT, ".next", "routes-manifest.json")).redirects.filter((r) => !r.internal).map((r) => [r.source, r]));
if (table.redirects.length !== 315) fail(`redirect table has ${table.redirects.length} entries, expected 315`);
if (served.size !== table.redirects.length) fail(`${served.size} redirects served, table has ${table.redirects.length}`);
const sources = new Set(table.redirects.map((r) => r.from));
for (const r of table.redirects) {
  const s = served.get(r.from);
  if (!s) fail(`redirect ${r.from} is not served`);
  else if (s.destination !== r.to || s.statusCode !== 301) fail(`redirect ${r.from}: served ${s.statusCode} -> ${s.destination}`);
  const target = r.to.split("?")[0];
  if (!pages.has(target)) fail(`redirect ${r.from} -> ${r.to}: target is not a prerendered page`);
  if (sources.has(target)) fail(`redirect chain: ${r.from} -> ${r.to}`);
  if (pages.has(r.from)) fail(`redirect source ${r.from} is also a prerendered page`);
}
const retiredRx = table.retired.map((t) => [t.pattern, new RegExp("^" + t.pattern.split("/").map((p) =>
  p === ":id+" ? "[^/]+(?:/[^/]+)*" : p.startsWith(":") ? "[^/]+" : p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("/") + "$")]);
for (const r of [...pages, ...appPaths]) for (const [pat, rx] of retiredRx) if (rx.test(r) && !sources.has(r)) fail(`retired pattern ${pat} matches the route ${r}`);

// Search index.
const indexFile = path.join(APP, "search-index.json.body");
if (!fs.existsSync(indexFile)) fail("/search-index.json was not written");
else {
  const text = read(indexFile);
  const index = JSON.parse(text);
  const articles = fs.readdirSync(path.join(ROOT, "content", "research")).filter((f) => f.endsWith(".mdx") && !f.startsWith("_")).length;
  if (index.knowledge?.length !== entities.length) fail(`search index: ${index.knowledge?.length} entities, expected ${entities.length}`);
  if (index.documents?.length !== articles) fail(`search index: ${index.documents?.length} documents, expected ${articles} research articles`);
  const cols = new Set(index.knowledge.flatMap((r) => Object.keys(r)));
  for (const c of cols) if (!["global_entity_id", "entity_type", "canonical_name", "source_package", "confidence_score"].includes(c)) fail(`search index: unexpected column ${c}`);
  problems.push(...scanText("search-index.json", text));
}

// Public output: secrets and personal data.
const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const SECRET = new Set(["JWT", "service-role reference", "Supabase URL", "private key"]);
const clientFiles = walk(path.join(ROOT, ".next", "static")).filter((f) => /\.(js|json|css)$/.test(f));
const pageFiles = walk(APP).filter((f) => /\.(html|rsc|body)$/.test(f));
const rel = (f) => path.relative(ROOT, f);
for (const f of clientFiles) problems.push(...scanText(rel(f), read(f)));
// The contact details a reviewer accepted as public, official contacts
// (content/site/published-contacts.json; see scripts/static/contacts.mjs).
const published = loadPublishedContacts(ROOT);
let contacts = 0;
for (const f of pageFiles) {
  for (const m of matchesOf(read(f))) {
    if (SECRET.has(m.kind)) problems.push(`${rel(f)}: ${m.kind} found (${m.value.slice(0, 4)}…)`);
    else if (!published.has(m.value)) problems.push(`${rel(f)}: ${m.kind} not in the reviewed contact list (${m.value.slice(0, 4)}…)`);
    else contacts++;
  }
}

// Sitemap, robots, canonical and Open Graph.
const htmlFile = (r) => path.join(APP, `${r === "/" ? "/index" : r}.html`);
const publicPages = [...pages].filter((r) => !/\.(txt|xml|json)$/.test(r));
const sitemap = read(path.join(APP, "sitemap.xml.body"));
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const locPaths = new Set(locs.map((u) => u.replace("https://valueweave.in", "") || "/"));
if (locPaths.size !== locs.length) fail("sitemap has duplicate URLs");
for (const r of publicPages) if (!locPaths.has(r)) fail(`sitemap: missing ${r}`);
for (const r of locPaths) if (!pages.has(r)) fail(`sitemap: ${r} is not a prerendered public page`);
const robots = read(path.join(APP, "robots.txt.body"));
if (!/Disallow: \/admin/.test(robots) || !robots.includes("Sitemap: https://valueweave.in/sitemap.xml")) fail("robots.txt must disallow /admin and name the sitemap");
const metaOf = (h, attr, key) => (h.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`)) || [])[1];
for (const u of locs) {
  const r = u.replace("https://valueweave.in", "") || "/";
  if (!pages.has(r)) continue; // reported above
  const h = read(htmlFile(r));
  const canon = (h.match(/<link rel="canonical" href="([^"]*)"/) || [])[1];
  if (canon !== u) fail(`${r}: canonical ${canon || "missing"}`);
  if (metaOf(h, "property", "og:url") !== u) fail(`${r}: og:url ${metaOf(h, "property", "og:url") || "missing"}`);
  for (const k of ["og:title", "og:description", "og:image"]) if (!metaOf(h, "property", k)) fail(`${r}: no ${k}`);
  if (!metaOf(h, "name", "description")) fail(`${r}: no meta description`);
  if (/<meta name="robots" content="[^"]*noindex/.test(h)) fail(`${r}: listed in the sitemap but noindex`);
}

// Structured data and titles: every JSON-LD block parses and declares
// schema.org; every https://valueweave.in URL in it is a page or a public file;
// no two pages share a title.
const titleOf = new Map();
let jsonLd = 0;
for (const r of publicPages) {
  const h = read(htmlFile(r));
  const t = (h.match(/<title>([^<]*)<\/title>/) || [])[1];
  if (t) { if (titleOf.has(t)) fail(`${r}: same title as ${titleOf.get(t)} ("${t}")`); else titleOf.set(t, r); }
  for (const [, raw] of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    jsonLd++;
    let data;
    try { data = JSON.parse(raw); } catch { fail(`${r}: JSON-LD does not parse`); continue; }
    for (const node of Array.isArray(data) ? data : [data])
      if (!String(node?.["@context"] || "").includes("schema.org")) fail(`${r}: JSON-LD without a schema.org @context`);
    const walk = (v) => {
      if (typeof v === "string" && v.startsWith("https://valueweave.in")) {
        const q = new URL(v).pathname.replace(/(.)\/$/, "$1") || "/";
        if (!pages.has(q) && !fs.existsSync(path.join(ROOT, "public", q))) fail(`${r}: JSON-LD links ${q}, which does not exist`);
      } else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(data);
  }
}

// Internal links.
const publicFiles = new Set(fs.readdirSync(path.join(ROOT, "public")).map((f) => `/${f}`));
const badLinks = new Map();
let linkCount = 0;
for (const r of publicPages) {
  for (const [, href] of read(htmlFile(r)).matchAll(/href="(\/[^"#]*)/g)) {
    if (href.startsWith("/_next/")) continue;
    linkCount++;
    const p = href.replace(/&amp;/g, "&").split("?")[0].replace(/(.)\/$/, "$1");
    const why = sources.has(p) ? "redirects" : !pages.has(p) && !publicFiles.has(p) ? "is not a page" : null;
    if (why) badLinks.set(`${p} ${why}`, r);
  }
}
for (const [k, r] of badLinks) fail(`internal link ${k} (e.g. on ${r})`);

const counts = { knowledge: knowledgeUrls.length, ideas: ideas.length, sitemap: locs.length, links: linkCount, redirects: served.size };
if (problems.length) {
  console.error(`\nstatic build check FAILED — ${problems.length} problem(s):\n  ` + problems.slice(0, 60).join("\n  "));
  process.exit(1);
}
console.log(`static build check passed: ${counts.knowledge} knowledge pages and ${counts.ideas} idea pages prerendered, no public page renders on request, ${counts.redirects} redirects served (301, one hop), sitemap = ${counts.sitemap} prerendered pages with canonical + Open Graph, ${jsonLd} JSON-LD blocks valid, titles unique, ${counts.links} internal links all reach pages, search index clean, ${clientFiles.length + pageFiles.length} public output files free of secrets (${contacts} published contact details, all on the reviewed contact list)`);
