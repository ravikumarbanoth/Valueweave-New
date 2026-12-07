#!/usr/bin/env node
// Research content validation. Runs before `next build` and stops the build on
// any problem, so a broken or incomplete article set can never be deployed.
//
//   node scripts/research/validate.mjs            validate
//   node scripts/research/validate.mjs --accept <slug> [<slug> ...]
//                                                record an INTENTIONAL edit
//                                                (or a new article) in the
//                                                manifest, then validate
//
// content/research/_manifest.json is the expected set of published articles.
// The 42 migrated entries were written from the Supabase export, not from the
// files, so it is an independent record of what the database held. Checks:
//
//   - every manifest article has a file, and every published file is in the
//     manifest (an unrecorded file fails until it is --accept-ed);
//   - slugs: unique, [a-z0-9-], equal to the file name and, for migrated files,
//     to both slug fields in the front matter;
//   - front matter: migrated files have exactly source/render/slug/supabase,
//     with exactly the 20 database columns other than content, status
//     "published"; native files have a title, a valid publishedAt, a category;
//   - the body's SHA-256 and code-point count match the manifest, and no
//     U+FFFD replacement character appears anywhere (sign of broken encoding);
//   - render: MDX bodies compile and render; "markdown" bodies parse with marked;
//   - cover image, YouTube URL, FAQ and keyword counts match the manifest;
//   - every /research/<slug> link inside an article points to a published article.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import matter from "gray-matter";
import { marked } from "marked";
import { KNOWN_COLUMNS, renderFormat } from "./convert-export.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const CONTENT = path.join(ROOT, "content", "research");
const MANIFEST = path.join(CONTENT, "_manifest.json");
const SLUG = /^[a-z0-9-]+$/;
const DB_COLUMNS = KNOWN_COLUMNS.filter((c) => c !== "content").sort();

const sha256 = (s) => crypto.createHash("sha256").update(s, "utf8").digest("hex");
const codepoints = (s) => [...s].length;
const problems = [];
const fail = (m) => problems.push(m);

function readFile(file) {
  const raw = fs.readFileSync(path.join(CONTENT, file), "utf8");
  const slug = file.slice(0, -4);
  // A fresh parse every time: gray-matter caches by input string.
  const { data, content } = matter(raw, {});
  const migrated = raw.startsWith("---json\n") && data?.source === "supabase";
  return { file, slug, raw, data, body: content, migrated };
}

// The fields the manifest records, read the way the site reads them.
function facts(a) {
  if (a.migrated) {
    const s = a.data.supabase || {};
    return { source: "supabase", render: a.data.render, published: s.status === "published",
             cover_image: s.cover_image ?? null, youtube_url: s.youtube_url ?? null,
             faq_count: (s.faq_json || []).length, keyword_count: (s.keywords || []).length };
  }
  const d = a.data;
  return { source: "file", render: "mdx", published: d.published !== false,
           cover_image: d.coverImage ?? null, youtube_url: d.youtubeUrl ?? null,
           faq_count: (d.faq || []).length, keyword_count: (d.keywords || []).length };
}

function entryFor(a) {
  const f = facts(a);
  return { slug: a.slug, source: f.source, render: f.render, sha256: sha256(a.body), codepoints: codepoints(a.body),
           cover_image: f.cover_image, youtube_url: f.youtube_url, faq_count: f.faq_count, keyword_count: f.keyword_count };
}

function checkSchema(a) {
  const { slug, data } = a;
  if (!SLUG.test(slug)) fail(`${a.file}: file name is not a valid slug ([a-z0-9-])`);
  if (a.migrated) {
    const keys = Object.keys(data).sort().join(",");
    if (keys !== "render,slug,source,supabase") fail(`${slug}: front matter keys are [${keys}], expected [render,slug,source,supabase]`);
    if (!["mdx", "markdown"].includes(data.render)) fail(`${slug}: render is "${data.render}", expected "mdx" or "markdown"`);
    if (data.slug !== slug) fail(`${slug}: front matter slug "${data.slug}" differs from the file name`);
    const s = data.supabase;
    if (!s || typeof s !== "object") return fail(`${slug}: missing "supabase" object`);
    const cols = Object.keys(s).sort();
    const missing = DB_COLUMNS.filter((c) => !cols.includes(c));
    const extra = cols.filter((c) => !DB_COLUMNS.includes(c));
    if (missing.length) fail(`${slug}: database columns missing: ${missing.join(", ")}`);
    if (extra.length) fail(`${slug}: unknown columns: ${extra.join(", ")}`);
    if (s.slug !== slug) fail(`${slug}: supabase.slug "${s.slug}" differs from the file name`);
    if (s.status !== "published") fail(`${slug}: supabase.status is "${s.status}"; only published articles belong in the repository`);
    if (!s.title) fail(`${slug}: empty title`);
    if (s.published_at && Number.isNaN(Date.parse(s.published_at))) fail(`${slug}: published_at is not a date`);
  } else {
    if (typeof data.title !== "string" || !data.title.trim()) fail(`${slug}: front matter needs a title`);
    if (!data.publishedAt || Number.isNaN(Date.parse(data.publishedAt))) fail(`${slug}: front matter needs a valid publishedAt`);
    if (!data.category) fail(`${slug}: front matter needs a category`);
    if (data.faq && !Array.isArray(data.faq)) fail(`${slug}: faq must be a list`);
    if (data.keywords && !Array.isArray(data.keywords)) fail(`${slug}: keywords must be a list`);
  }
}

async function checkRender(a, expected) {
  const got = await renderFormat(a.body);
  if (expected === "markdown") {
    try { marked.parse(a.body); } catch (e) { fail(`${a.slug}: Markdown failed to parse: ${e.message}`); }
    // Still recorded as markdown, but it now compiles: harmless, the page
    // renders exactly as before. Mention it so it can be switched deliberately.
    if (got.render === "mdx") console.log(`  note: ${a.slug} is marked render "markdown" but now compiles as MDX`);
  } else if (got.render !== "mdx") {
    fail(`${a.slug}: MDX does not ${got.render === "markdown" ? "compile" : "render"}: ${got.note}`);
  }
}

function researchLinks(body) {
  const out = new Set();
  for (const m of body.matchAll(/(?:\]\(|href=["'{`]+|https?:\/\/(?:www\.)?valueweave\.in)\/research\/([^)\s"'`#?}]+)/g)) out.add(m[1].replace(/\/$/, ""));
  return [...out];
}

async function main() {
  const accept = process.argv.includes("--accept") ? process.argv.slice(process.argv.indexOf("--accept") + 1) : [];
  if (!fs.existsSync(MANIFEST)) { console.error(`missing ${MANIFEST}`); process.exit(1); }
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));

  const files = fs.readdirSync(CONTENT).filter((f) => f.endsWith(".mdx") && !f.startsWith("_")).sort();
  const articles = files.flatMap((f) => {
    try { return [readFile(f)]; } catch (e) { fail(`${f}: front matter cannot be parsed: ${String(e.message).split("\n")[0]}`); return []; }
  });
  const bySlug = new Map(articles.map((a) => [a.slug, a]));

  if (accept.length) {
    for (const slug of accept) {
      const a = bySlug.get(slug);
      if (!a) { console.error(`--accept ${slug}: no file content/research/${slug}.mdx`); process.exit(1); }
      const entry = entryFor(a);
      manifest.articles = manifest.articles.filter((e) => e.slug !== slug).concat(facts(a).published ? [entry] : []);
      console.log(`accepted ${slug} (sha256 ${entry.sha256.slice(0, 12)}…)`);
    }
    manifest.articles.sort((x, y) => x.slug.localeCompare(y.slug));
    fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
  }

  const expected = new Map();
  for (const e of manifest.articles) {
    if (expected.has(e.slug)) fail(`manifest lists ${e.slug} twice`);
    expected.set(e.slug, e);
  }

  const frontSlugs = new Map();
  for (const a of articles) {
    checkSchema(a);
    const own = a.migrated ? a.data.slug : a.slug;
    if (frontSlugs.has(own)) fail(`duplicate slug ${own} in ${frontSlugs.get(own)} and ${a.file}`);
    frontSlugs.set(own, a.file);
    if (a.raw.includes("�")) fail(`${a.slug}: contains U+FFFD (replacement character) — text encoding is broken`);
  }

  const published = articles.filter((a) => facts(a).published);
  const publishedSlugs = new Set(published.map((a) => a.slug));

  for (const [slug, e] of expected) {
    const a = bySlug.get(slug);
    if (!a) { fail(`${slug}: in the manifest but content/research/${slug}.mdx is missing or unreadable`); continue; }
    if (!facts(a).published) { fail(`${slug}: in the manifest but not published`); continue; }
    const got = entryFor(a);
    for (const k of ["source", "render", "sha256", "codepoints", "cover_image", "youtube_url", "faq_count", "keyword_count"]) {
      if (got[k] !== e[k]) fail(`${slug}: ${k} is ${JSON.stringify(got[k])}, manifest has ${JSON.stringify(e[k])}` +
        (k === "sha256" || k === "codepoints" ? " (body changed; if intended, run with --accept " + slug + ")" : ""));
    }
  }
  for (const a of published) if (!expected.has(a.slug)) fail(`${a.slug}: published file not in the manifest (new article? run with --accept ${a.slug})`);

  for (const a of published) {
    await checkRender(a, facts(a).render);
    for (const target of researchLinks(a.body)) {
      if (!publishedSlugs.has(target)) fail(`${a.slug}: links to /research/${target}, which is not a published article`);
    }
  }

  const counts = published.reduce((acc, a) => ((acc[facts(a).source] = (acc[facts(a).source] || 0) + 1), acc), {});
  console.log(`research: ${published.length} published articles (${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", ")}), ` +
              `${articles.length - published.length} unpublished file(s), manifest ${expected.size}`);
  if (problems.length) {
    console.error(`\nresearch validation FAILED — ${problems.length} problem(s):\n  ` + problems.join("\n  "));
    process.exit(1);
  }
  console.log("research validation passed");
}

main().catch((e) => { console.error(e); process.exit(1); });
