// ValueWeave — knowledge layer data access. SERVER ONLY (reads files).
//
// SOURCE: content/knowledge/<table>.json, written by scripts/static/export_knowledge.py
// from the committed packages and knowledge graph, using knowledge_sync's own
// extract and transform. Those are exactly the rows the sync sent to the
// Supabase `knowledge` schema; Phase 0 compared all 1,812 and found no
// difference except the graph's build-date stamps. No database is queried.
//
// SAME FUNCTIONS, SAME RESULTS. Every export keeps the name, signature and
// return shape it had when it queried PostgREST, and applies the same filter,
// ordering and limit:
//   - `order(x, { ascending: false })` is DESC with NULLS FIRST, as Postgres does
//     by default (there are no NULL confidence values today);
//   - ties keep source order, which is the order the sync inserted the rows;
//   - unordered lookups (`.in(...)`) return rows in source order.
// `latestKnowledge` ordered by a column the projection does not have
// (sync_updated_at), so the live query always failed and returned []; it still
// returns [].
//
// Client components must import from lib/knowledge-shared.js instead.

import fs from "fs";
import path from "path";
// Relative, not "@/lib/...": tests import this module in plain node.
import { rankEntities, relatedSearches } from "./knowledge-search.js";
import { TYPE_BY_URL, URL_BY_TYPE, PACKAGE_LABELS, slugOf, hrefFor, entityIdFor, normaliseTerm } from "./knowledge-shared.js";

export { TYPE_BY_URL, URL_BY_TYPE, PACKAGE_LABELS, slugOf, hrefFor, entityIdFor, normaliseTerm };

// Kept for callers that read it; there is no schema to query any more.
export const KNOWLEDGE_SCHEMA = "knowledge";

const DIR = path.join(process.cwd(), "content", "knowledge");
const cache = new Map();

function table(name) {
  if (!cache.has(name)) {
    let rows = [];
    try {
      rows = JSON.parse(fs.readFileSync(path.join(DIR, `${name}.json`), "utf8"));
    } catch {
      rows = [];
    }
    cache.set(name, rows);
  }
  return cache.get(name);
}

let entityIndex = null;
function entitiesById() {
  if (!entityIndex) entityIndex = new Map(table("kg_entities").map((e) => [e.global_entity_id, e]));
  return entityIndex;
}

// DESC NULLS FIRST, stable (ties keep source order).
const desc = (key) => (a, b) => {
  const x = a[key], y = b[key];
  if (x == null && y == null) return 0;
  if (x == null) return -1;
  if (y == null) return 1;
  return y - x;
};
const byName = (a, b) => String(a.canonical_name || "").localeCompare(String(b.canonical_name || ""), "en");
const copy = (rows) => rows.map((r) => ({ ...r }));

// ─── Entities ───────────────────────────────────────────────────────────────
export async function getEntity(globalEntityId) {
  if (!globalEntityId) return null;
  const hit = entitiesById().get(globalEntityId);
  return hit ? { ...hit } : null;
}

export async function getEntitiesByType(entityType, { limit = 50, minConfidence = 0 } = {}) {
  let rows = table("kg_entities").filter((e) => e.entity_type === entityType);
  if (minConfidence > 0) rows = rows.filter((e) => e.confidence_score != null && e.confidence_score >= minConfidence);
  return copy([...rows].sort(desc("confidence_score")).slice(0, limit));
}

// ─── Relationships ──────────────────────────────────────────────────────────
// `direction` is "out" (this entity is from_entity) or "in".
export async function getNeighbours(globalEntityId, { relationshipType, direction = "out", limit = 60 } = {}) {
  if (!globalEntityId) return [];
  const anchor = direction === "out" ? "from_entity" : "to_entity";
  const other = direction === "out" ? "to_entity" : "from_entity";
  let edges = table("kg_relationships").filter((r) => r[anchor] === globalEntityId);
  if (relationshipType) edges = edges.filter((r) => r.relationship_type === relationshipType);
  edges = [...edges].sort(desc("confidence")).slice(0, limit);
  const byId = entitiesById();
  return edges
    .map((edge) => ({ edge: { ...edge }, entity: byId.has(edge[other]) ? { ...byId.get(edge[other]) } : null }))
    .filter((pair) => pair.entity !== null);
}

// ─── District intelligence ──────────────────────────────────────────────────
export async function getDistrictKnowledge(districtEntityId) {
  const pairs = await getNeighbours(districtEntityId, { direction: "in", limit: 200 });
  const grouped = {};
  for (const { entity, edge } of pairs) {
    const type = entity.entity_type;
    if (!grouped[type]) grouped[type] = [];
    grouped[type].push({ ...entity, _via: edge.relationship_type, _edge: edge });
  }
  return grouped;
}

// ─── Vocabulary crosswalk ───────────────────────────────────────────────────
// `NO_COUNTERPART` rows are returned too: a term we have no data for is a fact
// worth showing, not a row to hide.
export async function resolveTerms(termKind, terms) {
  const list = (terms || []).map((t) => String(t || "").trim()).filter(Boolean);
  if (list.length === 0) return { resolved: [], unresolved: [] };

  const normalised = list.map(normaliseTerm);
  const wanted = new Set(normalised);
  const rows = table("kg_vocabulary_map").filter((r) => r.term_kind === termKind && wanted.has(r.normalised_term));

  const byNorm = new Map(rows.map((r) => [r.normalised_term, r]));
  const resolved = [];
  const unresolved = [];
  list.forEach((term, i) => {
    const row = byNorm.get(normalised[i]);
    if (row && row.match_method !== "NO_COUNTERPART" && row.global_entity_id) {
      resolved.push({ term, ...row });
    } else {
      unresolved.push({
        term,
        reason: row
          ? "We know this one — information about it is being gathered now."
          : "This one is not in our research yet. It is on the list.",
      });
    }
  });
  return { resolved, unresolved };
}

// ─── Search ─────────────────────────────────────────────────────────────────
const INDEX_COLUMNS = ["global_entity_id", "entity_type", "canonical_name", "source_package", "confidence_score"];
let searchRows = null;
function searchIndex() {
  if (!searchRows) {
    searchRows = table("kg_entities").slice(0, 2000).map((e) => Object.fromEntries(INDEX_COLUMNS.map((c) => [c, e[c]])));
  }
  return searchRows;
}

/** Ids whose facts are not yet human-reviewed (verification_status NEEDS_REVIEW). */
export async function needsReviewIds() {
  return table("kg_entities").filter((e) => String(e.verification_status || "").includes("NEEDS_REVIEW")).map((e) => e.global_entity_id);
}

/** The ranking corpus, for callers that rank it themselves (lib/search/universal.js). */
export async function knowledgeIndex() {
  return searchIndex();
}

export async function searchKnowledge(query, { entityType, limit = 20 } = {}) {
  const q = String(query || "").trim();
  if (q.length < 2) return [];
  const index = searchIndex();
  if (!index.length) return [];
  return rankEntities(index, q, { limit, entityType });
}

export async function suggestRelatedSearches(query, { limit = 6 } = {}) {
  const q = String(query || "").trim();
  if (q.length < 2) return [];
  return relatedSearches(searchIndex(), q, { limit });
}

// ─── Availability ───────────────────────────────────────────────────────────
export async function knowledgeAvailable() {
  if (table("kg_entities").length === 0) return { available: false, reason: "EMPTY" };
  return { available: true, reason: "OK" };
}

// ─── Detail pages, explorer ─────────────────────────────────────────────────
//: entity_type -> the projected detail table and the column its rows are keyed by.
//: kg_businesses holds both kinds, keyed differently, because Package008 keys on
//: `business_id` and Package004 on `id` (see knowledge_sync/config.py).
const DETAIL_TABLE = {
  District: ["kg_districts", "dist_id"],
  Skill: ["kg_skills", "skill_id"],
  GovernmentScheme: ["kg_schemes", "scheme_id"],
  BusinessOpportunity: ["kg_businesses", "id"],
  MSME: ["kg_businesses", "business_id"],
  Industry: ["kg_industries", "category_id"],
  Crop: ["kg_agriculture", "crop_id"],
};

export async function getEntityBySlug(urlType, slug) {
  return getEntity(entityIdFor(urlType, slug));
}

/** The rich attribute row behind an entity, joined on `package_local_id`. */
export async function getEntityDetail(entity) {
  const spec = DETAIL_TABLE[entity?.entity_type];
  if (!spec || !entity?.package_local_id) return null;
  const [name, keyColumn] = spec;
  const hit = table(name).find((r) => r[keyColumn] === entity.package_local_id);
  return hit ? { ...hit } : null;
}

/** Everything the graph connects to an entity, in both directions, grouped by type. */
export async function getRelatedByType(globalEntityId, { limit = 120 } = {}) {
  const [out, incoming] = await Promise.all([
    getNeighbours(globalEntityId, { direction: "out", limit }),
    getNeighbours(globalEntityId, { direction: "in", limit }),
  ]);
  const grouped = {};
  for (const [pairs, direction] of [[out, "out"], [incoming, "in"]]) {
    for (const { entity, edge } of pairs) {
      const bucket = (grouped[entity.entity_type] ||= []);
      if (bucket.some((e) => e.global_entity_id === entity.global_entity_id)) continue;
      bucket.push({ ...entity, _via: edge.relationship_type, _edge: edge, _direction: direction });
    }
  }
  return grouped;
}

/**
 * The second hop: everything connected to an entity's neighbours. Results carry
 * `_hop: 2` and `_bridge`, the neighbour they came through.
 */
export async function getSecondHop(entityIds, { exclude = [], limit = 400 } = {}) {
  const ids = [...new Set((entityIds || []).filter(Boolean))].slice(0, 40);
  if (ids.length === 0) return {};
  const skip = new Set([...exclude, ...ids].filter(Boolean));
  const inSeed = new Set(ids);

  const edges = [...table("kg_relationships").filter((e) => inSeed.has(e.from_entity) || inSeed.has(e.to_entity))]
    .sort(desc("confidence"))
    .slice(0, limit);
  if (edges.length === 0) return {};

  const wanted = new Map(); // farId -> { bridge, edge }
  for (const e of edges) {
    const far = inSeed.has(e.from_entity) ? e.to_entity : e.from_entity;
    const bridge = inSeed.has(e.from_entity) ? e.from_entity : e.to_entity;
    if (!far || skip.has(far) || wanted.has(far)) continue;
    wanted.set(far, { bridge, edge: e });
  }
  if (wanted.size === 0) return {};

  const byId = entitiesById();
  const grouped = {};
  // Unordered `.in()` lookup: source order.
  for (const node of table("kg_entities")) {
    const hit = wanted.get(node.global_entity_id);
    if (!hit) continue;
    (grouped[node.entity_type] ||= []).push({
      ...node,
      _via: hit.edge.relationship_type,
      _edge: { ...hit.edge },
      _hop: 2,
      _bridge: byId.get(hit.bridge)?.canonical_name || null,
    });
  }
  return grouped;
}

/**
 * One hop, then the second hop for anything the first did not already reach.
 * Direct neighbours always win.
 */
export async function getConnectedKnowledge(globalEntityId, { limit = 120 } = {}) {
  const direct = await getRelatedByType(globalEntityId, { limit });
  const directIds = Object.values(direct).flat().map((e) => e.global_entity_id);
  if (directIds.length === 0) return direct;

  const second = await getSecondHop(directIds, { exclude: [globalEntityId, ...directIds] });
  const merged = { ...direct };
  for (const [type, rows] of Object.entries(second)) {
    if (merged[type]?.length) continue;
    merged[type] = rows;
  }
  return merged;
}

/** One page of entities of a type, with the total for the pager. Browsing only. */
export async function listEntities(entityType, { page = 1, pageSize = 24 } = {}) {
  const from = Math.max(0, (page - 1) * pageSize);
  const all = [...table("kg_entities").filter((e) => e.entity_type === entityType)]
    .sort((a, b) => desc("confidence_score")(a, b) || byName(a, b));
  return { rows: copy(all.slice(from, from + pageSize)), total: all.length };
}

/** Per-type counts for the explorer index. */
export async function typeCounts() {
  const counts = {};
  for (const r of table("kg_entities").slice(0, 5000)) counts[r.entity_type] = (counts[r.entity_type] || 0) + 1;
  return counts;
}

/** Highest-confidence entities per type, in the caller's type order. */
export async function featuredByType(entityTypes, { perType = 1 } = {}) {
  const types = (entityTypes || []).filter(Boolean);
  if (types.length === 0) return [];
  const wanted = new Set(types);
  const rows = [...table("kg_entities").filter((e) => wanted.has(e.entity_type))]
    .sort((a, b) => desc("confidence_score")(a, b) || byName(a, b))
    .slice(0, types.length * perType * 12);

  const picked = new Map();
  for (const row of rows) {
    const bucket = picked.get(row.entity_type) || [];
    if (bucket.length >= perType) continue;
    bucket.push({ ...row });
    picked.set(row.entity_type, bucket);
  }
  return types.flatMap((t) => picked.get(t) || []);
}

/** The live query ordered by a column the projection never had and returned []. */
export async function latestKnowledge() {
  return [];
}
