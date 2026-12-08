// ValueWeave — Supabase-backed research articles (server-side, anon key).
// Public reads only (RLS exposes published rows to anon). Every fetcher
// fails soft — builds and pages must work even when Supabase is unreachable
// (e.g., CI builds with placeholder env vars).

import { createClient } from "@supabase/supabase-js";

function anonClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

// The normaliser moved to lib/research-normalize.js (pure, no database) so the
// public site never imports this file; re-exported here for existing callers.
export { normalizeDbArticle } from "@/lib/research-normalize";
import { normalizeDbArticle } from "@/lib/research-normalize";

export async function getPublishedDbArticles() {
  try {
    const supabase = anonClient();
    if (!supabase) return [];
    const { data, error } = await supabase
      .from("research_articles")
      .select("*")
      .eq("status", "published")
      .order("published_at", { ascending: false });
    if (error) return [];
    return (data || []).map(normalizeDbArticle);
  } catch {
    return [];
  }
}

export async function getDbArticleBySlug(slug) {
  try {
    if (!/^[a-z0-9-]+$/i.test(slug || "")) return null;
    const supabase = anonClient();
    if (!supabase) return null;
    const { data, error } = await supabase
      .from("research_articles")
      .select("*")
      .eq("slug", slug)
      .eq("status", "published")
      .maybeSingle();
    if (error || !data) return null;
    return normalizeDbArticle(data);
  } catch {
    return null;
  }
}
