// Marketplace districts, sectors and archetype mappings — pure data (static
// Phase 5). Split out of lib/collab.js, which also holds the Supabase fetchers
// of the retired collaborator marketplace, so public pages (business ideas,
// sitemap) never import the Supabase client. lib/collab.js re-exports these.

// ── Marketplace districts (Phase 2 target list) ──
export const MARKETPLACE_DISTRICTS = [
  // Telangana
  { slug: "hyderabad",     name: "Hyderabad",     state: "Telangana" },
  { slug: "rangareddy",    name: "Rangareddy",    state: "Telangana" },
  { slug: "medchal",       name: "Medchal",       state: "Telangana" },
  { slug: "medak",         name: "Medak",         state: "Telangana" },
  { slug: "sangareddy",    name: "Sangareddy",    state: "Telangana" },
  { slug: "warangal",      name: "Warangal",      state: "Telangana" },
  { slug: "karimnagar",    name: "Karimnagar",    state: "Telangana" },
  { slug: "nizamabad",     name: "Nizamabad",     state: "Telangana" },
  { slug: "khammam",       name: "Khammam",       state: "Telangana" },
  { slug: "mahabubnagar",  name: "Mahabubnagar",  state: "Telangana" },
  { slug: "siddipet",      name: "Siddipet",      state: "Telangana" },
  { slug: "nalgonda",      name: "Nalgonda",      state: "Telangana" },
  // Andhra Pradesh
  { slug: "visakhapatnam", name: "Visakhapatnam", state: "Andhra Pradesh" },
  { slug: "vijayawada",    name: "Vijayawada",    state: "Andhra Pradesh" },
  { slug: "guntur",        name: "Guntur",        state: "Andhra Pradesh" },
  { slug: "tirupati",      name: "Tirupati",      state: "Andhra Pradesh" },
  { slug: "kurnool",       name: "Kurnool",       state: "Andhra Pradesh" },
  { slug: "nellore",       name: "Nellore",       state: "Andhra Pradesh" },
  { slug: "kakinada",      name: "Kakinada",      state: "Andhra Pradesh" },
  { slug: "anantapur",     name: "Anantapur",     state: "Andhra Pradesh" },
  { slug: "rajahmundry",   name: "Rajahmundry",   state: "Andhra Pradesh" },
  { slug: "kadapa",        name: "Kadapa",        state: "Andhra Pradesh" },
];

export const STATE_SLUGS = {
  telangana: "Telangana",
  "andhra-pradesh": "Andhra Pradesh",
  ap: "Andhra Pradesh", // short alias from the spec (/opportunities/ap/guntur)
};

export function getMarketplaceDistrict(slug) {
  return MARKETPLACE_DISTRICTS.find((d) => d.slug === slug) || null;
}
export function districtsForState(stateName) {
  return MARKETPLACE_DISTRICTS.filter((d) => d.state === stateName);
}

// ── Marketplace sectors (extends the existing opportunity categories;
//    `category` on the opportunities table IS the sector field) ──
export const MARKETPLACE_SECTORS = [
  { id: "healthcare",    emoji: "🏥", label: "Healthcare" },
  { id: "education",     emoji: "📚", label: "Education" },
  { id: "agri",          emoji: "🌾", label: "Agriculture" },
  { id: "ai-tech",       emoji: "🤖", label: "Technology" },
  { id: "manufacturing", emoji: "🏭", label: "Manufacturing" },
];

// ── Recommendation engine: archetype → opportunity matching ──
// Mirrors the Discover Yourself archetypes (app/discover/page.js).
export const ARCHETYPE_CATEGORY_MAP = {
  Builder:    ["manufacturing", "agri", "trades", "local-business"],
  Innovator:  ["ai-tech", "digital", "ev-electronics"],
  Leader:     ["local-business", "education", "manufacturing"],
  Analyst:    ["ai-tech", "local-business", "education"],
  Caregiver:  ["healthcare", "education", "local-business"],
  Explorer:   ["agri", "local-business", "digital"],
  Researcher: ["healthcare", "ai-tech", "agri"],
  Influencer: ["digital", "education", "local-business"],
};

export const ARCHETYPE_FOUNDER_ROLE = {
  Builder:    "Operations & Delivery Lead",
  Innovator:  "Product & Strategy Lead",
  Leader:     "CEO / Managing Director",
  Analyst:    "Finance & Research Lead",
  Caregiver:  "Community & Impact Lead",
  Explorer:   "Business Development Lead",
  Researcher: "R&D & Quality Lead",
  Influencer: "Marketing & Sales Lead",
};

// Complementary archetypes — who a founder should look for as co-founders.
export const COMPLEMENTARY_ARCHETYPES = {
  Builder:    ["Innovator", "Influencer", "Analyst"],
  Innovator:  ["Builder", "Analyst", "Influencer"],
  Leader:     ["Builder", "Analyst", "Researcher"],
  Analyst:    ["Leader", "Innovator", "Influencer"],
  Caregiver:  ["Analyst", "Builder", "Influencer"],
  Explorer:   ["Builder", "Analyst", "Caregiver"],
  Researcher: ["Influencer", "Leader", "Builder"],
  Influencer: ["Builder", "Analyst", "Researcher"],
};
