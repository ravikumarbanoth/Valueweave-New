// Knowledge CMS records for the public site — static. SERVER ONLY.
//
// The CMS tables (kg_skills, kg_schemes, kg_resources, kg_roadmaps,
// kg_district_profiles) are filled by hand in the admin. On 2026-12-07 exactly
// one record was published: the Mudra scheme page. Published records were
// exported read-only to content/cms/<table>.json; a missing file means the
// table had nothing published. Same functions and filters as the Supabase
// version (lib/knowledge-graph.js, kept for the admin): published only, newest
// `updated_at` first, the same limit, lookup by slug.

import fs from "fs";
import path from "path";
import { KG_ENTITY_CONFIG, KG_ENTITY_TYPES, slugify, kgStructuredData } from "@/lib/kg-config";

export { KG_ENTITY_CONFIG, KG_ENTITY_TYPES, slugify, kgStructuredData };

const DIR = path.join(process.cwd(), "content", "cms");
const cache = new Map();

function rows(type) {
  const config = KG_ENTITY_CONFIG[type];
  if (!config) return [];
  if (!cache.has(config.table)) {
    let data = [];
    try {
      data = JSON.parse(fs.readFileSync(path.join(DIR, `${config.table}.json`), "utf8")).rows || [];
    } catch {
      data = [];
    }
    cache.set(config.table, data);
  }
  return cache.get(config.table);
}

const newestFirst = (a, b) => {
  const x = a.updated_at, y = b.updated_at;
  if (x == null && y == null) return 0;
  if (x == null) return -1; // DESC NULLS FIRST, as Postgres
  if (y == null) return 1;
  return x < y ? 1 : x > y ? -1 : 0;
};

export async function getKgEntities(type, { publishedOnly = true, limit = 100 } = {}) {
  let list = rows(type);
  if (publishedOnly) list = list.filter((r) => r.status === "published");
  return [...list].sort(newestFirst).slice(0, limit).map((r) => ({ ...r }));
}

export async function getKgEntityBySlug(type, slug) {
  if (!KG_ENTITY_CONFIG[type] || !/^[a-z0-9-]+$/i.test(slug || "")) return null;
  const hit = rows(type).find((r) => r.slug === slug && r.status === "published");
  return hit ? { ...hit } : null;
}
