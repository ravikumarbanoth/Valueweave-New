// Research article normaliser — pure, no database (static Phase 5).
//
// Turns a research_articles row (as exported to content/research/*.mdx with
// JSON front matter) into the article shape the public pages render. Split out
// of lib/research-db.js so the public site can normalise migrated articles
// without importing the Supabase client; lib/research-db.js re-exports it.

import { resolveCategory } from "./theme.js";
import { getYouTubeEmbedUrl, isValidYouTubeUrl } from "./youtube.js";

function estimateReadingTime(content) {
  const words = String(content || "").trim().split(/\s+/).length;
  return Math.max(1, Math.ceil(words / 200));
}

function normalizeVideo(row) {
  if (!row?.youtube_url || !isValidYouTubeUrl(row.youtube_url)) return null;
  return {
    youtubeUrl: row.youtube_url,
    embedUrl: getYouTubeEmbedUrl(row.youtube_url),
    title: row.video_title || row.title || "ValueWeave research video",
    description: row.video_description || "",
    viewCount: row.video_view_count || 0,
  };
}

// Normalize a research_articles row to the SAME shape lib/mdx.js produces,
// so every downstream consumer (cards, template, SEO, internal links)
// works identically for both sources.
export function normalizeDbArticle(row) {
  if (!row) return null;
  const faq = Array.isArray(row.faq_json) ? row.faq_json : [];
  // The column is free text: a predefined id ("healthcare"), a custom
  // category ("Drone Services"), or an older hand-typed spelling ("Food
  // processing"). resolveCategory turns all three into one id for filtering
  // and one label for display, so cards, chips and badges agree.
  const cat = resolveCategory(row.category);
  return {
    source: "db",
    dbId: row.id,
    slug: row.slug,
    published: row.status === "published",
    title: row.title || "",
    metaTitle: row.seo_title || row.title || "",
    metaDescription: row.seo_description || row.excerpt || "",
    category: cat.id,
    categoryLabel: cat.label,
    // `sector` is what the hub's search box and the universal search match
    // on. It was the raw column, so an article filed under
    // "government-schemes-public-welfare" could not be found by typing
    // "government schemes"; the label can.
    sector: row.category ? cat.label : "Research",
    districtTags: row.district
      ? [String(row.district).trim().toLowerCase().replace(/\s+/g, "-")]
      : [],
    stateTags: [],
    investmentRange: { min: 0, max: 0, currency: "INR", label: null },
    coverImage: row.cover_image || null,
    content: row.content || "",
    faq: faq.filter((f) => f && f.question && f.answer),
    relatedIdeas: [],
    keywords: Array.isArray(row.keywords) ? row.keywords : [],
    video: normalizeVideo(row),
    publishedAt: row.published_at || row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
    author: row.author || "ValueWeave Research Team",
    readingTime: estimateReadingTime(row.content),
  };
}
