#!/usr/bin/env node
// Static content build verification (runs after `next build`, after the
// research check). Fails the build unless:
//   - every researched entity (647) and every legacy knowledge page (56) is
//     prerendered, with the canonical URL of its own path;
//   - all 122 ideas are prerendered, with the researched-knowledge section
//     rendered into the HTML (not its loading state);
//   - none of the pages built from static content regenerates on request (only
//     the retired marketplace pages, redirected in a later phase, still do);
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
const ideas = json(path.join(ROOT, "lib", "idea-library", "ideas.json"));

// Knowledge pages.
const knowledgeUrls = [...entities.map((e) => `/knowledge/${URL_BY_TYPE[e.entity_type]}/${slugOf(e)}`), ...LEGACY];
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

// No regeneration on static-content pages.
const STILL_DYNAMIC = new Set(["/collaborators", "/collaborators/[sector]", "/opportunities/[id]", "/opportunities/[id]/[district]"]);
for (const [route, v] of Object.entries(prerender.routes)) {
  const src = v.srcRoute || route;
  if (v.initialRevalidateSeconds !== false && !STILL_DYNAMIC.has(src)) fail(`${route}: revalidates every ${v.initialRevalidateSeconds}s`);
}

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
const sources = [path.join(ROOT, "content"), path.join(ROOT, "data")]
  .flatMap(walk).filter((f) => /\.(mdx|json)$/.test(f) && !f.includes(`${path.sep}_import${path.sep}`));
const published = new Set(sources.flatMap((f) => matchesOf(read(f)).map((m) => m.value)));
let contacts = 0;
for (const f of pageFiles) {
  for (const m of matchesOf(read(f))) {
    if (SECRET.has(m.kind)) problems.push(`${rel(f)}: ${m.kind} found (${m.value.slice(0, 4)}…)`);
    else if (!published.has(m.value)) problems.push(`${rel(f)}: ${m.kind} not in reviewed content (${m.value.slice(0, 4)}…)`);
    else contacts++;
  }
}

const counts = { knowledge: knowledgeUrls.length, ideas: ideas.length };
if (problems.length) {
  console.error(`\nstatic build check FAILED — ${problems.length} problem(s):\n  ` + problems.slice(0, 60).join("\n  "));
  process.exit(1);
}
console.log(`static build check passed: ${counts.knowledge} knowledge pages and ${counts.ideas} idea pages prerendered, no static-content page regenerates, search index clean, ${clientFiles.length + pageFiles.length} public output files free of secrets (${contacts} published contact details, all from reviewed content)`);
