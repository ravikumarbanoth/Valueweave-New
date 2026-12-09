// ValueWeave — Collaborator Marketplace shared data & helpers.
// Single source of truth for marketplace districts, the archetype →
// category/founder-role mappings used by the recommendation engine, and
// fail-soft server-side fetchers for the SEO pages.

import { createClient } from "@supabase/supabase-js";

// The data moved to lib/marketplace-data.js (pure, no database) so public pages
// never import this file; re-exported here for existing callers.
export {
  MARKETPLACE_DISTRICTS,
  STATE_SLUGS,
  getMarketplaceDistrict,
  districtsForState,
  MARKETPLACE_SECTORS,
  ARCHETYPE_CATEGORY_MAP,
  ARCHETYPE_FOUNDER_ROLE,
  COMPLEMENTARY_ARCHETYPES,
} from "@/lib/marketplace-data";
import { MARKETPLACE_DISTRICTS, STATE_SLUGS, getMarketplaceDistrict, districtsForState, MARKETPLACE_SECTORS, ARCHETYPE_CATEGORY_MAP, ARCHETYPE_FOUNDER_ROLE, COMPLEMENTARY_ARCHETYPES } from "@/lib/marketplace-data";

// ── Fail-soft server-side fetchers (anon key, no cookies) ──
// Used by SSG/ISR SEO pages — must return empty data when Supabase is
// unreachable (e.g. CI builds with placeholder env vars).
function anonClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function getOpenOpportunities({ district, state, category, limit = 30 } = {}) {
  try {
    const supabase = anonClient();
    if (!supabase) return [];
    let q = supabase
      .from("opportunities")
      .select("*, owner:profiles!opportunities_owner_id_fkey(id,name,picture)")
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (district) q = q.eq("district", district);
    if (state) q = q.eq("state", state);
    if (category) q = q.eq("category", category);
    const { data, error } = await q;
    if (error) return [];
    return data || [];
  } catch {
    return [];
  }
}

export async function getCollaborators({ sector, district, limit = 30 } = {}) {
  try {
    const supabase = anonClient();
    if (!supabase) return [];
    let q = supabase
      .from("collaborator_profiles")
      .select("*")
      .eq("open_to_collaborate", true)
      .order("updated_at", { ascending: false })
      .limit(limit);
    if (sector) q = q.contains("top_sectors", [sector]);
    if (district) q = q.eq("district", district);
    const { data, error } = await q;
    if (error) return [];
    return data || [];
  } catch {
    return [];
  }
}

export async function getOpportunityCountsByDistrict(stateName) {
  try {
    const supabase = anonClient();
    if (!supabase) return {};
    const { data, error } = await supabase
      .from("opportunities")
      .select("district")
      .eq("status", "open")
      .eq("state", stateName);
    if (error) return {};
    const counts = {};
    for (const row of data || []) {
      if (row.district) counts[row.district] = (counts[row.district] || 0) + 1;
    }
    return counts;
  } catch {
    return {};
  }
}
