// The universal search, as pure functions over an index. No file system, no
// network: the server (lib/search/universal.js) and the browser
// (lib/search/browser.js) both run exactly this code, so a search typed into
// the static site ranks, groups and suggests exactly as the server did.
//
// Moved here unchanged from lib/search/universal.js (Phase 3, static site);
// each function now takes the index as its first argument.
//
// Relative imports only: tests and the browser bundle both load this.

import { rankEntities, relatedSearches, matchTerm, editDistance } from "../knowledge-search.js";
import { resolveQuery, describeResolution, phoneticKey, normalise } from "./multilingual.js";
import { hrefFor } from "../knowledge-shared.js";
import { GROUPS, GROUP_LABEL, groupOf, kindLabel, PLANNED } from "./groups.js";

export { GROUPS, GROUP_LABEL, groupOf, kindLabel, PLANNED };

export const MIN_QUERY = 2;

/**
 * Every searchable document: knowledge entities (with their aliases and link)
 * followed by the registered documents (research articles). The shape of
 * /search-index.json is exactly these three inputs.
 */
export function buildIndex({ knowledge = [], aliases = {}, documents = [] } = {}) {
  const docs = (knowledge || []).map((entity) => {
    const a = aliases[entity.global_entity_id];
    return a ? { ...entity, _aliases: a, _href: hrefFor(entity) }
             : { ...entity, _href: hrefFor(entity) };
  });
  return [...docs, ...(documents || [])];
}

/** Rank everything against a query. `boost` passes straight to rankEntities. */
export function rankIndex(index, query, { limit = 40, entityType, boost } = {}) {
  const q = String(query || "").trim();
  if (q.length < MIN_QUERY) return [];
  if (!index || !index.length) return [];
  return rankEntities(index, q, { limit, entityType, boost });
}

/**
 * The same results, arranged the way a reader reads them: grouped, groups
 * ordered by their best hit, the fixed order in groups.js breaking ties.
 */
export function groupResults(rows, { perGroup = 6 } = {}) {
  const buckets = new Map();
  for (const row of rows || []) {
    const id = groupOf(row.entity_type);
    if (!buckets.has(id)) buckets.set(id, []);
    buckets.get(id).push(row);
  }

  const rank = Object.fromEntries(GROUPS.map((g, i) => [g.id, i]));
  return [...buckets.entries()]
    .map(([id, items]) => ({
      id,
      label: GROUP_LABEL[id] || id,
      total: items.length,
      items: items.slice(0, perGroup),
      best: items[0]?._score || 0,
    }))
    .sort((a, b) => b.best - a.best || (rank[a.id] ?? 99) - (rank[b.id] ?? 99));
}

/** Search, then group. What the results page calls. */
export function searchGroupedIn(index, query, { limit = 60, perGroup = 6, boost } = {}) {
  const rows = rankIndex(index, query, { limit, boost });
  return { rows, groups: groupResults(rows, { perGroup }) };
}

//: A suggestion list is read at a glance while someone is still typing. Eight
//: rows is about a phone screen; more is a wall that hides the Search button.
const SUGGEST_LIMIT = 8;

/**
 * What to show under the box after two characters.
 *
 * Deliberately not the same as the results page. A results page answers the
 * question; a suggestion list helps the reader finish asking it, so it is
 * short, it is grouped only enough to be scannable, and it carries the
 * highlight offsets the UI needs rather than making the client re-derive them.
 */
export function suggestIn(index, query, { limit = SUGGEST_LIMIT, boost } = {}) {
  const q = String(query || "").trim();
  const resolution = resolveQuery(q);
  const ranked = rankIndex(index, q, { limit, boost });

  // Ordered by score WITHIN a group, and the groups themselves by their best
  // hit. Ranking flat and printing a heading whenever the group changes gave
  // "Business opportunities / Skills / Business opportunities" down one panel
  // — three headings for two categories, which reads as a rendering fault and
  // makes the list harder to scan than no headings at all.
  const rows = groupResults(ranked, { perGroup: limit }).flatMap((g) => g.items);

  return {
    query: q,
    // "Showing results for …" when we translated something the reader cannot
    // see us translating. Null for a plain English query.
    resolved: describeResolution(resolution),
    items: rows.map((row) => ({
      id: row.global_entity_id,
      name: row.canonical_name,
      href: row._href || hrefFor(row),
      group: groupOf(row.entity_type),
      groupLabel: GROUP_LABEL[groupOf(row.entity_type)] || "",
      kind: kindLabel(row.entity_type),
      via: row._via || null,
      match: row._match,
    })),
  };
}

// ─── When there is nothing ──────────────────────────────────────────────────

//: Close enough to be worth offering as a correction. Three edits on a long
//: word is generous; on a short one it would suggest a different word
//: entirely, which is why the budget scales.
function correctionBudget(term) {
  if (term.length <= 4) return 0;
  if (term.length <= 7) return 1;
  return 2;
}

/**
 * "Did you mean …" — names from the corpus that are nearly what was typed.
 *
 * Two ways in, because they catch different mistakes. Edit distance catches a
 * slip of the finger; the phonetic key catches somebody spelling by ear, which
 * on this platform is the more common of the two and the one no typo budget
 * can reach.
 *
 * Only names we hold, so following a suggestion can never land on a second
 * empty page — the rule Phase 4 set for every empty state.
 */
export function didYouMean(index, query, { limit = 4 } = {}) {
  const q = normalise(query);
  if (q.length < 3) return [];
  const key = phoneticKey(q);
  const scored = [];

  for (const doc of index || []) {
    const name = doc.canonical_name;
    if (!name) continue;
    const words = normalise(name).split(" ");
    let best = null;

    for (const word of words) {
      if (word.length < 3) continue;
      const budget = Math.min(correctionBudget(q), correctionBudget(word));
      if (budget > 0) {
        const distance = editDistance(q, word, budget);
        if (distance <= budget) best = Math.min(best ?? 9, distance);
      }
      if (key && phoneticKey(word) === key) best = Math.min(best ?? 9, 0.5);
    }
    if (best !== null) scored.push({ doc, distance: best });
  }

  scored.sort((a, b) => a.distance - b.distance ||
                        a.doc.canonical_name.length - b.doc.canonical_name.length);

  const seen = new Set();
  const out = [];
  for (const { doc } of scored) {
    const name = doc.canonical_name;
    if (seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ id: doc.global_entity_id, name,
               href: doc._href || hrefFor(doc), kind: kindLabel(doc.entity_type) });
    if (out.length >= limit) break;
  }
  return out;
}

export function guidanceIn(index, query, { perGroup = 3, groups = 4, exclude = [] } = {}) {
  const q = String(query || "").trim();
  // Whatever the page is already showing. Offering "Cattle Dung and Farm
  // Waste" as a RELATED result directly under the one result, which was that
  // same row, is the page arguing with itself.
  const shown = new Set(exclude);

  // The terms the query expanded into that actually find something. This is
  // the existing relatedSearches, which was written for exactly this and had
  // one caller.
  const terms = relatedSearches(index, q, { limit: 8 });

  // Everything those terms reach, grouped. Not "related to the query" in the
  // abstract — related through a term we can name, so each section can say
  // which word it came from.
  const reached = new Map();
  for (const term of terms) {
    for (const doc of index) {
      if (reached.has(doc.global_entity_id) || shown.has(doc.global_entity_id)) continue;
      if (!matchTerm(normalise(term), doc.canonical_name)) continue;
      reached.set(doc.global_entity_id, { ...doc, _via: term, _score: 1 });
    }
  }

  const related = groupResults([...reached.values()], { perGroup })
    .slice(0, groups)
    .filter((group) => group.items.length > 0);

  return {
    query: q,
    resolved: describeResolution(resolveQuery(q)),
    didYouMean: didYouMean(index, q).filter((hit) => !shown.has(hit.id)),
    terms,
    related,
    // Named so the page can say "mentors are coming" rather than showing a
    // reader nothing and letting them conclude the platform is empty.
    planned: PLANNED.map((s) => s.label),
  };
}
