// One index, one ranker, one set of rules — for every kind of content.
//
// WHAT THIS ADDS TO WHAT ALREADY WORKED
// -------------------------------------
// searchKnowledge() ranks the 647 researched entities and does it well. It
// could not see a research article, because articles are not in kg_entities;
// they are MDX files and rows in a different table. So the one thing
// ValueWeave has that a general search engine does not — original research —
// was the one thing its search box could not find. A student searching the
// exact subject of an article we had written got a page of database rows.
//
// This unions the sources declared in registry.js into one list of documents,
// attaches the aliases the packages already carry, and hands the whole thing
// to the SAME rankEntities. There is no second ranking, no merge of two
// separately-ordered lists, and no rule that applies to articles and not to
// districts.
//
// GROUPING IS A VIEW, NOT A SEARCH
// --------------------------------
// Results are ranked flat and grouped afterwards. Grouping first — running one
// search per category — would mean nine searches, nine rankings and a page
// whose sections cannot be compared with each other, because a score of 700 in
// one would not mean what 700 means in another.
//
// COST
// ----
// The knowledge index is fetched once per server process (lib/knowledge.js)
// and the article list once per process here. Ranking ~660 documents in memory
// is under a millisecond. Nothing about this adds a query per keystroke — that
// was the point of the in-memory ranker in the first place.

import { knowledgeIndex } from "@/lib/knowledge.js";
import { loadRegisteredDocuments, PLANNED_SOURCES } from "./registry.js";
import ENTITY_ALIASES from "./vocabulary/entity_aliases.js";
import {
  MIN_QUERY, buildIndex, rankIndex, groupResults, searchGroupedIn, suggestIn, didYouMean, guidanceIn,
  GROUPS, GROUP_LABEL, groupOf, kindLabel,
} from "./core.js";

// Phase 3 (static site): the ranking, grouping, suggestion and guidance logic
// moved to ./core.js unchanged, as pure functions over an index, so the browser
// runs the same code over /search-index.json. This module keeps the server API:
// the same exports, building the index from the static knowledge files and the
// research articles.

export { MIN_QUERY, groupResults, didYouMean, GROUPS, GROUP_LABEL, groupOf, kindLabel, PLANNED_SOURCES };

let indexPromise = null;

/** Every searchable document, from every live source. Not cached when empty. */
export async function universalIndex() {
  if (!indexPromise) {
    indexPromise = (async () => buildIndex({
      knowledge: await knowledgeIndex(),
      aliases: ENTITY_ALIASES,
      documents: await loadRegisteredDocuments(),
    }))().then((docs) => {
      if (!docs.length) indexPromise = null;
      return docs;
    });
  }
  return indexPromise;
}

/** Drop the cache. Only for tests — a process should build this once. */
export function resetUniversalIndex() {
  indexPromise = null;
}

export async function universalSearch(query, { limit = 40, entityType, boost } = {}) {
  return rankIndex(await universalIndex(), query, { limit, entityType, boost });
}

export async function searchGrouped(query, { limit = 60, perGroup = 6, boost } = {}) {
  return searchGroupedIn(await universalIndex(), query, { limit, perGroup, boost });
}

export async function suggest(query, { limit, boost } = {}) {
  const index = await universalIndex();
  return suggestIn(index, query, limit ? { limit, boost } : { boost });
}

export async function guidance(query, options = {}) {
  return guidanceIn(await universalIndex(), query, options);
}
