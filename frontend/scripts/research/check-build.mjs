#!/usr/bin/env node
// Research build verification. Runs after `next build` and fails the build if
// the output does not contain every expected research article, correctly.
//
// For every article in content/research/_manifest.json it checks the
// prerendered page (.next/server/app/research/<slug>.html):
//   - it exists (built ahead of time, not rendered on request);
//   - canonical URL is https://valueweave.in/research/<slug>;
//   - the Article JSON-LD headline equals the article title;
//   - a VideoObject is present exactly when the article has a valid YouTube URL;
//   - FAQPage JSON-LD is present exactly when the article has FAQs;
//   - the cover image URL appears as the page's <img src> when it has one;
//   - no U+FFFD replacement character (broken text encoding).
// And for the site:
//   - /research/[slug] has fallback: false (unknown slugs are 404, not rendered);
//   - no other /research/<slug> page was built;
//   - the sitemap lists exactly the published research URLs;
//   - the Research Hub contains every article;
//   - the article page's server bundle includes every article file.

import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const NEXT = path.join(ROOT, ".next");
const APP = path.join(NEXT, "server", "app");
const CONTENT = path.join(ROOT, "content", "research");
const BASE = "https://valueweave.in";

const problems = [];
const fail = (m) => problems.push(m);
const read = (p) => fs.readFileSync(p, "utf8");
const attr = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

// The site's own YouTube validity rule (lib/youtube.js), loaded as-is.
const yt = await import("data:text/javascript," + encodeURIComponent(read(path.join(ROOT, "lib", "youtube.js"))));

if (!fs.existsSync(path.join(NEXT, "prerender-manifest.json"))) {
  console.error("check-build: .next/prerender-manifest.json not found; run next build first");
  process.exit(1);
}
const manifest = JSON.parse(read(path.join(CONTENT, "_manifest.json"))).articles;
const expected = new Set(manifest.map((e) => e.slug));
const prerender = JSON.parse(read(path.join(NEXT, "prerender-manifest.json")));

function article(slug) {
  const { data } = matter(read(path.join(CONTENT, `${slug}.mdx`)), {});
  return data.source === "supabase" ? { title: data.supabase.title } : { title: data.title };
}

function jsonLd(html) {
  const out = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { const v = JSON.parse(m[1]); out.push(...(Array.isArray(v) ? v : [v])); } catch { /* other scripts */ }
  }
  return out;
}

for (const e of manifest) {
  const { slug } = e;
  const file = path.join(APP, "research", `${slug}.html`);
  if (!fs.existsSync(file)) { fail(`${slug}: not prerendered (${path.relative(ROOT, file)} missing)`); continue; }
  const html = read(file);
  if (!prerender.routes[`/research/${slug}`]) fail(`${slug}: not in prerender-manifest routes`);

  const canon = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
  if (canon !== `${BASE}/research/${slug}`) fail(`${slug}: canonical is ${canon}`);

  const ld = jsonLd(html);
  const art = ld.find((x) => x["@type"] === "Article");
  const { title } = article(slug);
  if (!art) fail(`${slug}: Article JSON-LD missing`);
  else if (art.headline !== title) fail(`${slug}: JSON-LD headline ${JSON.stringify(art.headline)} differs from title ${JSON.stringify(title)}`);

  const wantVideo = !!e.youtube_url && yt.isValidYouTubeUrl(e.youtube_url);
  const hasVideo = art?.video?.["@type"] === "VideoObject";
  if (wantVideo !== hasVideo) fail(`${slug}: VideoObject ${hasVideo ? "present" : "missing"}, youtube_url ${JSON.stringify(e.youtube_url)}`);
  if (wantVideo && art.video.embedUrl !== yt.getYouTubeEmbedUrl(e.youtube_url)) fail(`${slug}: video embedUrl ${art.video.embedUrl}`);

  const faq = ld.find((x) => x["@type"] === "FAQPage");
  if ((e.faq_count > 0) !== !!faq) fail(`${slug}: FAQPage ${faq ? "present" : "missing"} with faq_count ${e.faq_count}`);

  if (e.cover_image) {
    const srcs = [...html.matchAll(/<img src="([^"]*)"/g)].map((m) => attr(m[1]));
    if (!srcs.includes(e.cover_image)) fail(`${slug}: cover image ${e.cover_image} not rendered`);
  }
  if (html.includes("�")) fail(`${slug}: page contains U+FFFD`);
}

const dyn = prerender.dynamicRoutes["/research/[slug]"];
if (!dyn) fail("/research/[slug] is not a prerendered dynamic route");
else if (dyn.fallback !== false) fail(`/research/[slug] fallback is ${JSON.stringify(dyn.fallback)}, expected false`);
for (const r of Object.keys(prerender.routes)) {
  const m = r.match(/^\/research\/([^/]+)$/);
  if (m && !expected.has(m[1])) fail(`unexpected research page built: ${r}`);
}

const sitemap = read(path.join(APP, "sitemap.xml.body"));
const inSitemap = new Set([...sitemap.matchAll(/<loc>https:\/\/valueweave\.in\/research\/([^<]+)<\/loc>/g)].map((m) => m[1]));
for (const s of expected) if (!inSitemap.has(s)) fail(`sitemap: /research/${s} missing`);
for (const s of inSitemap) if (!expected.has(s)) fail(`sitemap: unexpected /research/${s}`);

const hub = read(path.join(APP, "research.html")) + read(path.join(APP, "research.rsc"));
for (const s of expected) if (!hub.includes(s)) fail(`Research Hub does not include ${s}`);

const nft = JSON.parse(read(path.join(APP, "research", "[slug]", "page.js.nft.json"))).files;
for (const s of expected) if (!nft.some((f) => f.endsWith(`content/research/${s}.mdx`))) fail(`function bundle does not include content/research/${s}.mdx`);

if (problems.length) {
  console.error(`\nresearch build check FAILED — ${problems.length} problem(s):\n  ` + problems.join("\n  "));
  process.exit(1);
}
console.log(`research build check passed: ${expected.size} articles prerendered, sitemap and hub complete, unknown slugs 404`);
