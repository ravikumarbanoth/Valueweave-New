#!/usr/bin/env node
// Static content validation (runs before `next build`, after the research check).
//
//   content/knowledge/  every file matches its manifest SHA-256 and row count
//                       (no hand edits; re-run scripts/static/export_knowledge.py),
//                       ids unique, every relationship endpoint and every resolved
//                       vocabulary term points at an entity that exists
//   content/site/       settings keys are known; homepage buttons point at static
//                       pages; announcements are well formed
//   content/cms/        published rows only, with a slug; no personal columns
//   everything above    no personal data (emails, phone, Aadhaar- or PAN-like
//   + content/redirects numbers) and no secrets (JWTs, service-role, Supabase
//                       URLs, private keys). The one allowed email is the public
//                       contact address already shown on the site.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { scanText } from "./scan.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const C = path.join(ROOT, "content");
const problems = [];
const fail = (m) => problems.push(m);
const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

// ── knowledge ────────────────────────────────────────────────────────────────
const KDIR = path.join(C, "knowledge");
const manifest = readJson(path.join(KDIR, "_manifest.json"));
const K = {};
for (const [name, meta] of Object.entries(manifest.files)) {
  const p = path.join(KDIR, name);
  if (!fs.existsSync(p)) { fail(`knowledge/${name}: missing`); continue; }
  const text = fs.readFileSync(p, "utf8");
  const sha = crypto.createHash("sha256").update(text, "utf8").digest("hex");
  if (sha !== meta.sha256) fail(`knowledge/${name}: SHA-256 differs from the manifest (hand edit? re-run the export)`);
  const rows = JSON.parse(text);
  if (rows.length !== meta.rows) fail(`knowledge/${name}: ${rows.length} rows, manifest says ${meta.rows}`);
  K[name.replace(/\.json$/, "")] = rows;
}
for (const f of fs.readdirSync(KDIR)) if (f.endsWith(".json") && f !== "_manifest.json" && !manifest.files[f]) fail(`knowledge/${f}: not in the manifest`);
const ids = new Set();
for (const e of K.kg_entities || []) {
  if (ids.has(e.global_entity_id)) fail(`duplicate entity ${e.global_entity_id}`);
  ids.add(e.global_entity_id);
}
for (const r of K.kg_relationships || []) {
  if (!ids.has(r.from_entity) || !ids.has(r.to_entity)) fail(`relationship ${r.relationship_id}: endpoint missing`);
}
for (const v of K.kg_vocabulary_map || []) {
  if (v.match_method !== "NO_COUNTERPART" && !ids.has(v.global_entity_id)) fail(`vocabulary ${v.term_kind}/${v.normalised_term}: entity ${v.global_entity_id} missing`);
}

// ── site settings and announcements ─────────────────────────────────────────
const schemaSrc = fs.readFileSync(path.join(ROOT, "lib", "settings-schema.js"), "utf8");
const defaults = await import("data:text/javascript," + encodeURIComponent(schemaSrc));
const known = new Set([...Object.keys(defaults.DEFAULT_PLATFORM_SETTINGS),
  "homepage.cta.primary.href", "homepage.cta.secondary.href", "homepage.cta.tertiary.href"]);
const site = readJson(path.join(C, "site", "settings.json")).settings || {};
for (const k of Object.keys(site)) if (!known.has(k)) fail(`settings: unknown key ${k}`);
const STATIC_CTA = new Set(["/research", "/districts", "/discover", "/ideas", "/schemes", "/skills", "/knowledge", "/readiness"]);
for (const k of ["primary", "secondary", "tertiary"]) {
  const href = site[`homepage.cta.${k}.href`];
  if (!STATIC_CTA.has(href)) fail(`settings: homepage.cta.${k}.href is ${JSON.stringify(href)}, not an active static page`);
  if (!site[`homepage.cta.${k}.label`]) fail(`settings: homepage.cta.${k}.label is empty`);
}
const ann = readJson(path.join(C, "site", "announcements.json"));
if (!Array.isArray(ann.announcements)) fail("announcements: `announcements` must be a list");
for (const a of ann.announcements || []) {
  for (const f of ["id", "title", "message"]) if (!a[f]) fail(`announcement ${a.id}: ${f} missing`);
  if (a.priority && !["high", "normal", "low"].includes(a.priority)) fail(`announcement ${a.id}: priority ${a.priority}`);
}

// ── CMS records ──────────────────────────────────────────────────────────────
const CMSDIR = path.join(C, "cms");
const PERSONAL_COLUMN = /(^|_)(created_by|updated_by|author_id|owner|owner_id|user_id|email|phone|mobile)$/i;
if (fs.existsSync(CMSDIR)) {
  for (const f of fs.readdirSync(CMSDIR).filter((f) => f.endsWith(".json"))) {
    const rows = readJson(path.join(CMSDIR, f)).rows;
    if (!Array.isArray(rows)) { fail(`cms/${f}: \`rows\` must be a list`); continue; }
    for (const r of rows) {
      if (r.status !== "published") fail(`cms/${f}: ${r.slug} is not published`);
      if (!/^[a-z0-9-]+$/.test(r.slug || "")) fail(`cms/${f}: bad slug ${r.slug}`);
      for (const c of Object.keys(r)) if (PERSONAL_COLUMN.test(c)) fail(`cms/${f}: ${r.slug} has personal column ${c}`);
    }
  }
}

// ── personal data and secrets, across every static data file ────────────────

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(path.join(dir, d.name)) : d.name.endsWith(".json") ? [path.join(dir, d.name)] : []);
}
let scanned = 0;
// content/site/published-contacts.json IS the reviewed list of official
// contacts; scripts/static/contacts.mjs checks every file against it.
const CONTACT_LIST = path.join(C, "site", "published-contacts.json");
for (const p of ["knowledge", "site", "cms", "redirects"].flatMap((d) => walk(path.join(C, d))).filter((p) => p !== CONTACT_LIST)) {
  scanned++;
  problems.push(...scanText(path.relative(ROOT, p), fs.readFileSync(p, "utf8")));
}

console.log(`static content: ${K.kg_entities?.length ?? 0} entities, ${K.kg_relationships?.length ?? 0} relationships, `
  + `${Object.keys(site).length} settings, ${ann.announcements?.length ?? 0} announcements, ${scanned} files scanned for personal data and secrets`);
if (problems.length) {
  console.error(`\nstatic content validation FAILED — ${problems.length} problem(s):\n  ` + problems.slice(0, 60).join("\n  "));
  process.exit(1);
}
console.log("static content validation passed");
