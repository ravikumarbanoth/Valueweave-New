#!/usr/bin/env node
// Build the redirect and retirement table approved in Phase 1 (with the Phase 2
// decisions), as DATA, and validate it. Writes content/redirects/redirects.json.
//
//   node scripts/static/build-redirects.mjs           write + validate
//   node scripts/static/build-redirects.mjs --check   validate the committed file is current
//
// next.config.js serves this table as 301s (Vercel); scripts/static/export-redirects.mjs
// writes it to out/_redirects for a static export. Every target is checked to
// be a page the static site will serve (a route that exists, with a slug that exists in the data).
//
// Run from frontend/. Plain node: imports lib modules that use relative paths.

import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { TYPE_BY_URL, URL_BY_TYPE, slugOf } from "../../lib/knowledge-shared.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const CHECK = process.argv.includes("--check");
const OUT = path.join(ROOT, "content", "redirects", "redirects.json");

const entities = read("content/knowledge/kg_entities.json");
const byId = new Map(entities.map((e) => [e.global_entity_id, e]));
const href = (e) => `/knowledge/${URL_BY_TYPE[e.entity_type]}/${slugOf(e)}`;
const ofType = (t) => entities.filter((e) => e.entity_type === t);
const src = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

// ── Inputs read from the code that defines today's URLs ─────────────────────
const collab = src("lib/marketplace-data.js");
const MARKET = [...collab.split("MARKETPLACE_SECTORS")[0].matchAll(/slug: "([a-z-]+)"[^}]*state: "([A-Za-z ]+)"/g)]
  .map((m) => ({ slug: m[1], state: m[2] === "Telangana" ? "telangana" : "andhra-pradesh" }));
const SECTORS = [...collab.split("MARKETPLACE_SECTORS")[1].split("];")[0].matchAll(/id: "([a-z-]+)"/g)].map((m) => m[1]);
const EDITORIAL_DISTRICTS = [...src("lib/districts-data.js").matchAll(/slug: "([a-z-]+)"/g)].map((m) => m[1]);
const LEGACY = {
  districts: read("data/districts.json"), industries: read("data/industries.json"),
  manufacturing: read("data/manufacturing.json"), products: read("data/products.json"),
  training: read("data/training.json"), skills: read("data/skills.json"), schemes: read("data/schemes.json"),
};
const supportSlugs = new Set((read("data/scheme-support-resources.json").records || []).map((r) => r.slug));

// ── Redirects ───────────────────────────────────────────────────────────────
const redirects = [];
const add = (from, to, group, note) => redirects.push({ from, to, status: 301, group, ...(note ? { note } : {}) });

// Decision 1: plural district URLs.
add("/district", "/districts", "districts");
for (const s of EDITORIAL_DISTRICTS) add(`/district/${s}`, `/districts/${s}`, "districts");
// Decisions 2-4.
add("/scale", "/manufacturing", "consolidation");
add("/network", "/resources", "consolidation");
add("/district-opportunity-index", "/districts", "consolidation");
// Retired marketplace and account entry points with a useful successor.
add("/explore", "/ideas", "retired-feature");
add("/get-started", "/discover", "retired-feature");
add("/network/collaborators", "/ideas", "retired-feature");
add("/collaborators", "/ideas", "retired-feature");
for (const s of SECTORS) add(`/collaborators/${s}`, "/ideas", "retired-feature");
add("/roadmaps", "/ideas", "retired-feature");
for (const st of ["telangana", "andhra-pradesh", "ap"]) add(`/opportunities/${st}`, "/districts", "opportunities");
// Decision 8: keep the 22 district opportunity URLs (and the /ap/ alias).
for (const d of MARKET) {
  add(`/opportunities/${d.state}/${d.slug}`, `/business-ideas/${d.slug}`, "opportunities");
  if (d.state === "andhra-pradesh") add(`/opportunities/ap/${d.slug}`, `/business-ideas/${d.slug}`, "opportunities");
}
// Directory detail pages that already redirect at request time (CMS empty).
for (const e of ofType("Skill")) add(`/skills/${slugOf(e)}`, href(e), "directory");
for (const e of ofType("GovernmentScheme")) {
  const slug = slugOf(e);
  if (slug === "pradhan-mantri-mudra-yojana") continue; // hand-written CMS page is kept
  if (supportSlugs.has(slug)) continue;                 // support-resource page is kept
  add(`/schemes/${slug}`, href(e), "directory");
}
// Resources: the first graph type with that slug, in the order lib/kg-fallback.js tries them.
const resourceSlugs = new Set();
for (const t of ["TrainingProvider", "FinancialInstitution", "Institution"]) {
  for (const e of ofType(t)) {
    const slug = slugOf(e);
    if (resourceSlugs.has(slug)) continue;
    resourceSlugs.add(slug);
    add(`/resources/${slug}`, href(e), "directory");
  }
}
// Decision 5: each legacy knowledge page to its researched successor, from the
// hand-curated table (content/redirects/legacy-knowledge-successors.json).
const curated = read("content/redirects/legacy-knowledge-successors.json").entries;
const legacyUrls = Object.entries(LEGACY).flatMap(([type, items]) => items.map((i) => `/knowledge/${type}/${i.slug}`));
const curatedFrom = new Set(curated.map((c) => c.from));
const legacyReview = curated.map((c) => ({ from: c.from, to: c.to, kind: c.kind, basis: c.basis }));
for (const c of curated) add(c.from, c.to, "legacy-knowledge", `${c.kind}: ${c.basis}`);

// ── Retired (served by the static "Feature retired" page; no middleware) ────
const retired = [
  "/signin", "/auth/callback", "/dashboard", "/onboarding", "/profile", "/profile/:id",
  "/connections", "/notifications", "/opportunities/new", "/opportunities/:id", "/explore/:id+",
  "/questions", "/questions/:id", "/roadmaps/:slug", "/api/search/suggest",
].map((pattern) => ({ pattern, disposition: "retired", served_as: "static Feature Retired page (HTTP 404)" }));

// ── Validation: every target is a page the static site serves ───────────────
const ideaSlugs = new Set(read("lib/idea-library/ideas.json").map((i) => i.slug));
const marketSlugs = new Set(MARKET.map((d) => d.slug));
const STATIC_PAGES = new Set(["/", "/districts", "/ideas", "/discover", "/resources", "/manufacturing", "/research", "/schemes", "/skills", "/knowledge"]);
function targetExists(to) {
  const [p] = to.split("?");
  if (STATIC_PAGES.has(p)) return true;
  let m;
  if ((m = p.match(/^\/districts\/([a-z0-9-]+)$/))) return EDITORIAL_DISTRICTS.includes(m[1]);
  if ((m = p.match(/^\/business-ideas\/([a-z0-9-]+)$/))) return marketSlugs.has(m[1]);
  if ((m = p.match(/^\/ideas\/([a-z0-9-]+)$/))) return ideaSlugs.has(m[1]);
  if ((m = p.match(/^\/schemes\/([a-z0-9-]+)$/))) return supportSlugs.has(m[1]) || m[1] === "pradhan-mantri-mudra-yojana";
  if ((m = p.match(/^\/knowledge\/([a-z]+)\/([a-z0-9-]+)$/))) return !!TYPE_BY_URL[m[1]] && byId.has(`vw:${TYPE_BY_URL[m[1]].toLowerCase()}:${m[2]}`);
  return false;
}
const problems = [];
for (const u of legacyUrls) if (!curatedFrom.has(u)) problems.push(`legacy page ${u} has no curated successor`);
for (const u of curatedFrom) if (!legacyUrls.includes(u)) problems.push(`curated entry ${u} is not a legacy page`);
const seen = new Set();
for (const r of redirects) {
  if (seen.has(r.from)) problems.push(`duplicate source ${r.from}`);
  seen.add(r.from);
  if (!targetExists(r.to)) problems.push(`${r.from} -> ${r.to}: target is not a static page`);
  if (seen.has(r.to)) problems.push(`${r.from} -> ${r.to}: target is itself redirected (chain)`);
}
for (const r of redirects) if (redirects.some((x) => x.from === r.to)) problems.push(`chain: ${r.from} -> ${r.to} -> …`);

const out = {
  note: "Redirect and retirement table for the static site (Phase 1 map + Phase 2 decisions). Generated by scripts/static/build-redirects.mjs from the static content. Served by next.config.js (301) and, for a static export, out/_redirects. Retired patterns have no route and reach the static not-found page (HTTP 404).",
  counts: Object.fromEntries(Object.entries(redirects.reduce((a, r) => ((a[r.group] = (a[r.group] || 0) + 1), a), {})).sort()),
  redirects,
  retired,
  legacy_knowledge_review: legacyReview,
};
const text = JSON.stringify(out, null, 2) + "\n";
if (CHECK) {
  const current = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : null;
  if (!current || !isDeepStrictEqual(current, out)) problems.push("content/redirects/redirects.json is not current; re-run without --check");
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, text);
}
console.log(`redirects: ${redirects.length} (${Object.entries(out.counts).map(([k, v]) => `${k} ${v}`).join(", ")}); retired patterns: ${retired.length}`);
const weak = legacyReview.filter((r) => r.kind !== "successor");
console.log(`legacy knowledge: ${legacyReview.length - weak.length} successors, ${weak.length} category fallbacks (for review)`);
if (problems.length) {
  console.error(`redirect validation FAILED — ${problems.length} problem(s):\n  ` + problems.join("\n  "));
  process.exit(1);
}
console.log("redirect validation passed");
