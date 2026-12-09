#!/usr/bin/env node
// URL-by-URL comparison of the research pages served by two running builds:
// the current site (`main`, articles read from Supabase) and the migration
// (articles read from files).
//
//   node scripts/research/compare-urls.mjs --old http://localhost:3001 --new http://localhost:3002 \
//        [--out report.json] [--summary summary.md]
//
// URLs: /research, every /research/<slug> in content/research/_manifest.json,
// an unknown slug, and /sitemap.xml. For each page it compares the HTTP status,
// every <title>/<meta>/canonical tag, the parsed JSON-LD, the <h1>, the article
// element's HTML, text and links, its images, every link on the page and the
// visible page text. Exit code 1 if anything differs.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
const OLD = arg("--old"), NEW = arg("--new");
const OUT = arg("--out"), SUMMARY = arg("--summary");
const URLS_FILE = arg("--urls"); // optional: one path per line, compared as plain pages
if (!OLD || !NEW) { console.error("usage: --old URL --new URL"); process.exit(2); }

const slugs = JSON.parse(fs.readFileSync(path.join(ROOT, "content/research/_manifest.json"), "utf8")).articles.map((a) => a.slug);
const sha = (s) => crypto.createHash("sha256").update(s, "utf8").digest("hex");
const ent = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const text = (html) => ent(html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ")
  .replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const tight = (html) => html.replace(/<!--[\s\S]*?-->/g, "").replace(/>\s+</g, "><").replace(/\s+/g, " ").trim();
const hrefs = (html) => [...html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((m) => ent(m[1]));
const imgs = (html) => [...html.matchAll(/<img\b[^>]*\ssrc="([^"]*)"/g)].map((m) => ent(m[1]));

async function get(base, p) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(base + p, { redirect: "manual", headers: { "user-agent": "valueweave-research-compare" } });
      return { status: res.status, body: await res.text() };
    } catch (e) { if (i >= 3) throw e; await new Promise((r) => setTimeout(r, 1000 * (i + 1))); }
  }
}

function extract(html) {
  const head = html.match(/<head>([\s\S]*?)<\/head>/)?.[1] || "";
  const body = html.match(/<body[^>]*>([\s\S]*)<\/body>/)?.[1] || "";
  const meta = {};
  meta.title = ent(head.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "");
  for (const m of head.matchAll(/<meta\b([^>]*)>/g)) {
    const a = m[1];
    const k = a.match(/\s(?:name|property)="([^"]+)"/)?.[1];
    const v = a.match(/\scontent="([^"]*)"/)?.[1];
    if (k && v !== undefined && k !== "next-size-adjust") (meta[k] ||= []).push(ent(v));
  }
  for (const m of head.matchAll(/<link\b([^>]*)>/g)) {
    const rel = m[1].match(/\srel="([^"]+)"/)?.[1];
    if (["canonical", "alternate"].includes(rel)) (meta[`link:${rel}`] ||= []).push(ent(m[1].match(/\shref="([^"]*)"/)?.[1] || ""));
  }
  const jsonld = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { jsonld.push(JSON.parse(m[1])); } catch { jsonld.push({ unparsable: m[1].slice(0, 200) }); }
  }
  const article = body.match(/<article\b[^>]*>([\s\S]*?)<\/article>/)?.[1] ?? null;
  const pageLinks = hrefs(body).filter((h) => !h.startsWith("/_next/"));
  return {
    head: meta,
    jsonld,
    h1: (body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g) || []).map(text),
    article_html_sha256: article === null ? null : sha(tight(article)),
    article_text: article === null ? null : text(article),
    article_links: article === null ? null : hrefs(article),
    article_images: article === null ? null : imgs(article),
    page_links: pageLinks,
    page_text_sha256: sha(text(body)),
    _page_text: text(body),
    research_links_in_order: [...new Set(pageLinks.filter((h) => /^\/research\/[^/?#]+$/.test(h)))],
  };
}

function firstDiff(a, b) {
  const x = typeof a === "string" ? a : JSON.stringify(a), y = typeof b === "string" ? b : JSON.stringify(b);
  let i = 0; while (i < x.length && x[i] === y[i]) i++;
  return { at: i, old: x.slice(Math.max(0, i - 60), i + 120), new: (y ?? "").slice(Math.max(0, i - 60), i + 120) };
}

// Classify a difference: only dates (the knowledge build-date stamps), only
// order (ties without a defined order), or real content.
const DATE_RX = /\b\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z?)?\b|\b\d{1,2}\s(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?,?\s\d{4}\b|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s\d{1,2},?\s\d{4}\b|\b\d{1,2}\/\d{1,2}\/\d{4}\b/g;
const undated = (v) => JSON.parse(JSON.stringify(v).replace(DATE_RX, "<DATE>"));
const sortedDeep = (v) => Array.isArray(v) ? v.map(sortedDeep).map((x) => JSON.stringify(x)).sort() : (v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sortedDeep(x)])) : v);
const tokens = (t) => String(t || "").split(" ").sort();
function classify(a, b) {
  const keys = Object.keys(a).filter((k) => k !== "_page_text" && !k.endsWith("_sha256"));
  const pick = (x, f) => Object.fromEntries(keys.map((k) => [k, f(x[k])]));
  const ua = pick(a, undated), ub = pick(b, undated);
  const ta = undated(a._page_text), tb = undated(b._page_text);
  if (isDeepStrictEqual(ua, ub) && ta === tb) return "dates-only";
  if (isDeepStrictEqual(sortedDeep(ua), sortedDeep(ub)) && isDeepStrictEqual(tokens(ta), tokens(tb))) return "order-only";
  return "content";
}

const results = [];
async function compare(p, kind) {
  const [o, n] = await Promise.all([get(OLD, p), get(NEW, p)]);
  const r = { path: p, kind, status: { old: o.status, new: n.status }, same: [], differs: {} };
  if (o.status !== n.status) r.differs.status = { old: o.status, new: n.status };
  else r.same.push("status");
  if (kind === "sitemap") {
    const locs = (x) => [...x.matchAll(/<loc>([^<]*\/research(?:\/[^<]*)?)<\/loc>/g)].map((m) => m[1]).sort();
    const a = locs(o.body), b = locs(n.body);
    if (isDeepStrictEqual(a, b)) r.same.push(`research_urls(${a.length})`); else r.differs.research_urls = { old: a, new: b };
  } else if (o.status === 200 && n.status === 200) {
    const a = extract(o.body), b = extract(n.body);
    for (const k of Object.keys(a).filter((k) => k !== "_page_text")) {
      if (isDeepStrictEqual(a[k], b[k])) r.same.push(k);
      else r.differs[k] = firstDiff(a[k], b[k]);
    }
    if (Object.keys(r.differs).length) r.category = classify(a, b);
    r.facts = { title: a.head.title, h1: a.h1, article_text_chars: a.article_text?.length ?? null, jsonld_types: b.jsonld.flatMap((j) => (Array.isArray(j) ? j : [j]).map((x) => x["@type"])) };
  }
  r.ok = Object.keys(r.differs).length === 0;
  r.category ||= r.ok ? "identical" : "content";
  results.push(r);
  process.stdout.write(`${r.ok ? "same   " : r.category.padEnd(7)} ${o.status}/${n.status} ${p}${r.ok ? "" : "  → " + Object.keys(r.differs).join(", ")}\n`);
}

if (URLS_FILE) {
  for (const p of fs.readFileSync(URLS_FILE, "utf8").split("\n").map((l) => l.trim()).filter(Boolean)) await compare(p, "page");
} else {
  await compare("/research", "hub");
  for (const s of slugs) await compare(`/research/${s}`, "article");
  await compare("/research/this-article-does-not-exist-404-check", "unknown");
  await compare("/sitemap.xml", "sitemap");
}

const failed = results.filter((r) => !r.ok);
const byCategory = results.reduce((acc, r) => ((acc[r.category] = (acc[r.category] || 0) + 1), acc), {});
const report = { by_category: byCategory, compared_at: new Date().toISOString(), old: OLD, new: NEW, urls: results.length, identical: results.length - failed.length, different: failed.length, results };
if (OUT) fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
if (SUMMARY) {
  const lines = [`## Research URL comparison`, ``, `${report.identical} of ${report.urls} URLs identical; ${report.different} differ.`, ``, `By category: ${Object.entries(byCategory).map(([k, v]) => `${k} ${v}`).join(", ")}`, ``,
    `| URL | status old/new | result |`, `|---|---|---|`,
    ...results.map((r) => `| \`${r.path}\` | ${r.status.old}/${r.status.new} | ${r.ok ? "identical" : `**${r.category}:** ` + Object.keys(r.differs).join(", ")} |`)];
  fs.writeFileSync(SUMMARY, lines.join("\n") + "\n");
}
console.log(`\n${report.identical}/${report.urls} identical`);
process.exit(failed.length ? 1 : 0);
