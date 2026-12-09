#!/usr/bin/env node
// Convert the read-only Supabase export into MDX files, losslessly.
//
//   node scripts/research/convert-export.mjs [--export FILE] [--check]
//
// For every published row it writes content/research/<slug>.mdx:
//
//   ---json
//   { "source": "supabase", "render": "mdx" | "markdown", "slug": "...",
//     "supabase": { every column except content, verbatim, original names } }
//   ---
//   <content, byte for byte>
//
// JSON front matter is used on purpose: it round-trips every value exactly
// (Telugu text, nulls, numbers, arrays, timestamps as the API returned them),
// where YAML would re-type dates and needs escaping rules for quotes.
//
// "render" is decided once, here, by the SAME rule the live site applies on
// every request today (app/research/[slug]/page.js renderBody): compile with
// next-mdx-remote + remark-gfm; if that throws, render as plain Markdown with
// marked. Recording it makes the choice visible instead of a silent fallback.
//
// Every file is read back and compared with its row: one difference, an
// unknown column, a duplicate slug or a slug collision with a native MDX file
// stops the conversion with an error. --check verifies existing files without
// writing anything.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import matter from "gray-matter";
import { compileMDX } from "next-mdx-remote/rsc";
import remarkGfm from "remark-gfm";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const CONTENT = path.join(ROOT, "content", "research");
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : d; };
const EXPORT = path.resolve(arg("--export", path.join(CONTENT, "_import", "supabase-published.json")));
const CHECK = process.argv.includes("--check");

// The table's columns (frontend/migrations/001 + supabase/migrations/202606200001).
// A column outside this list stops the conversion: nothing is dropped silently.
export const KNOWN_COLUMNS = [
  "id", "title", "slug", "excerpt", "content", "category", "district", "author", "cover_image",
  "status", "published_at", "seo_title", "seo_description", "keywords", "faq_json",
  "created_at", "updated_at", "youtube_url", "video_title", "video_description", "video_view_count",
];

// Component names the article page provides (components/research/MDXContent.jsx).
// Stubs are enough to find out whether a body renders: an MDX body fails at
// render time only when it uses a component that is not provided.
const PROVIDED = ["h2", "h3", "p", "ul", "ol", "li", "a", "strong", "blockquote", "table", "th", "td", "hr", "Callout"];
const STUBS = Object.fromEntries(PROVIDED.map((name) => [name, ({ children, ...p }) =>
  createElement(/^[a-z]/.test(name) ? name : "div", /^[a-z]/.test(name) ? p : null, children)]));

const sha256 = (s) => crypto.createHash("sha256").update(s, "utf8").digest("hex");
const codepoints = (s) => [...s].length;

export async function renderFormat(source) {
  try {
    const { content } = await compileMDX({ source, components: STUBS, options: { mdxOptions: { remarkPlugins: [remarkGfm] } } });
    try {
      renderToStaticMarkup(content);
      return { render: "mdx", note: null };
    } catch (e) {
      // Compiles but cannot render: the live page returns HTTP 500 for this today.
      return { render: "mdx-render-error", note: String(e.message).split("\n")[0] };
    }
  } catch (e) {
    // Today's live behaviour for this body: plain Markdown via marked.
    const lines = String(e.message).split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("[next-mdx-remote]"));
    return { render: "markdown", note: (lines[0] || "MDX compile error").slice(0, 200) };
  }
}

export function fileText(frontMatter, body) {
  return `---json\n${JSON.stringify(frontMatter, null, 2)}\n---\n${body}`;
}

async function main() {
  const exp = JSON.parse(fs.readFileSync(EXPORT, "utf8"));
  const rows = exp.rows;
  const problems = [];
  const fail = (m) => problems.push(m);

  const unknown = [...new Set(rows.flatMap(Object.keys))].filter((c) => !KNOWN_COLUMNS.includes(c));
  if (unknown.length) fail(`unknown column(s) in export: ${unknown.join(", ")}`);

  const native = fs.readdirSync(CONTENT).filter((f) => f.endsWith(".mdx"))
    .filter((f) => !fs.readFileSync(path.join(CONTENT, f), "utf8").startsWith("---json\n"))
    .map((f) => f.slice(0, -4));
  const seen = new Set();
  const report = [];

  for (const row of rows) {
    const slug = row.slug;
    if (row.status !== "published") fail(`${slug}: status is "${row.status}" (only published rows may be migrated)`);
    if (!/^[a-z0-9-]+$/.test(slug || "")) fail(`${slug}: slug outside [a-z0-9-]`);
    if (seen.has(slug)) fail(`${slug}: duplicate slug in export`);
    if (native.includes(slug)) fail(`${slug}: collides with an existing native MDX file`);
    seen.add(slug);
    if (typeof row.content !== "string" || row.content.length === 0) fail(`${slug}: empty content`);

    const body = row.content ?? "";
    const { content: _omit, ...columns } = row;
    const { render, note } = await renderFormat(body);
    const fm = { source: "supabase", render, slug, supabase: columns };
    const file = path.join(CONTENT, `${slug}.mdx`);
    const text = fileText(fm, body);

    if (CHECK) {
      if (!fs.existsSync(file)) { fail(`${slug}: file missing`); continue; }
      if (fs.readFileSync(file, "utf8") !== text) fail(`${slug}: file differs from the export`);
    } else {
      fs.writeFileSync(file, text);
    }

    // Round-trip proof: parse the file exactly as the site will.
    const parsed = matter(fs.readFileSync(file, "utf8"));
    matter.clearCache?.();
    if (parsed.content !== body) fail(`${slug}: body changed in round trip`);
    if (!isDeepStrictEqual(parsed.data, fm)) fail(`${slug}: front matter changed in round trip`);
    const rebuilt = { ...parsed.data.supabase, content: parsed.content };
    if (!isDeepStrictEqual(rebuilt, row)) fail(`${slug}: rebuilt row differs from the export row`);

    report.push({ slug, render, note, codepoints: codepoints(body), sha256: sha256(body) });
  }

  // The expected published set. Migrated entries come from the EXPORT (not from
  // the files), so later validation compares files against an independent source.
  const manifest = {
    note: "Expected published research articles. Built from the Supabase export (source=supabase) and the native MDX files (source=file). The build fails if any entry is missing or its body checksum changes.",
    generated_from_export: exp.exported_at,
    articles: [
      ...rows.map((r) => {
        const body = r.content ?? "";
        const rep = report.find((x) => x.slug === r.slug);
        return { slug: r.slug, source: "supabase", render: rep.render, sha256: sha256(body), codepoints: codepoints(body),
                 cover_image: r.cover_image ?? null, youtube_url: r.youtube_url ?? null, faq_count: (r.faq_json || []).length, keyword_count: (r.keywords || []).length };
      }),
      ...native.map((slug) => {
        const { data, content } = matter(fs.readFileSync(path.join(CONTENT, `${slug}.mdx`), "utf8"));
        matter.clearCache?.();
        return { slug, source: "file", render: "mdx", sha256: sha256(content), codepoints: codepoints(content),
                 cover_image: data.coverImage ?? null, youtube_url: data.youtubeUrl ?? null, faq_count: (data.faq || []).length, keyword_count: (data.keywords || []).length };
      }),
    ].sort((a, b) => a.slug.localeCompare(b.slug)),
  };
  const manifestPath = path.join(CONTENT, "_manifest.json");
  const manifestText = JSON.stringify(manifest, null, 2) + "\n";
  if (CHECK) {
    const current = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : null;
    if (!current || !isDeepStrictEqual(current.articles, manifest.articles)) fail("_manifest.json differs from the export");
  } else {
    fs.writeFileSync(manifestPath, manifestText);
  }

  const reportPath = path.join(CONTENT, "_import", "conversion-report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
  const counts = report.reduce((a, r) => ((a[r.render] = (a[r.render] || 0) + 1), a), {});
  console.log(`${CHECK ? "checked" : "converted"} ${report.length} rows; render: ${JSON.stringify(counts)}`);
  for (const r of report.filter((x) => x.render !== "mdx")) console.log(`  ${r.render}: ${r.slug} — ${r.note}`);
  if (problems.length) {
    console.error(`\n${problems.length} problem(s):\n  ` + problems.join("\n  "));
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
