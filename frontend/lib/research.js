// ValueWeave — research article loader. Single source of truth for the public
// Research Hub, article pages, sitemap, homepage research section and site
// search.
//
// GIT IS THE PUBLISHING SOURCE. Every public article is a file in
// content/research/:
//
//   - native MDX articles (YAML front matter), read by lib/mdx.js;
//   - the 42 articles migrated from the Supabase research_articles table
//     (JSON front matter, `source: "supabase"`). Each keeps every database
//     column verbatim, and is normalised by the SAME function that normalised
//     the live database rows (normalizeDbArticle), so pages, metadata and
//     structured data are unchanged.
//
// No database query is made for public research content. The admin editor
// still reads and writes the Supabase table; those writes no longer reach the
// public site (the editor says so).

import fs from "fs";
import path from "path";
import matter from "gray-matter";
import { getAllArticles as getMdxArticles, getArticleBySlug as getMdxArticleBySlug } from "@/lib/mdx";
import { normalizeDbArticle } from "@/lib/research-normalize";

const CONTENT_DIR = path.join(process.cwd(), "content/research");
const SLUG = /^[a-z0-9-]+$/i;

function readMigrated(file) {
  const raw = fs.readFileSync(path.join(CONTENT_DIR, file), "utf-8");
  if (!raw.startsWith("---json\n")) return null;
  const { data, content } = matter(raw);
  if (data?.source !== "supabase" || !data.supabase) return null;
  // Rebuild the exact row the database returned, then normalise it as before.
  const row = { ...data.supabase, content };
  if (row.status !== "published") return null;
  return { ...normalizeDbArticle(row), render: data.render === "markdown" ? "markdown" : "mdx" };
}

function getMigratedArticles() {
  if (!fs.existsSync(CONTENT_DIR)) return [];
  return fs.readdirSync(CONTENT_DIR)
    .filter((f) => f.endsWith(".mdx") && !f.startsWith("_"))
    .map(readMigrated)
    .filter(Boolean);
}

const byNewest = (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();

export async function getCombinedArticles() {
  const migrated = getMigratedArticles();
  const taken = new Set(migrated.map((a) => a.slug));
  const native = getMdxArticles().filter((a) => !taken.has(a.slug));
  return [...migrated, ...native].sort(byNewest);
}

export async function getCombinedArticleBySlug(slug) {
  if (!SLUG.test(slug || "")) return null;
  const file = `${slug}.mdx`;
  if (fs.existsSync(path.join(CONTENT_DIR, file))) {
    const migrated = readMigrated(file);
    if (migrated) return migrated;
  }
  return getMdxArticleBySlug(slug);
}
