// Browser-side search over /search-index.json (written at build from the
// static content). One fetch per page view, on the first search, never on page
// load; a failed fetch is not cached. The ranking is lib/search/core.js, the
// same code the server ran, so results match the old /api/search/suggest.

import { buildIndex } from "./core.js";

let rawPromise = null;
let built = null;

/** The raw index file: { knowledge, aliases, documents }. */
export function loadRawIndex() {
  if (!rawPromise) {
    rawPromise = fetch("/search-index.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.knowledge?.length) { rawPromise = null; return { knowledge: [], aliases: {}, documents: [] }; }
        return d;
      })
      .catch(() => {
        rawPromise = null; // never cache a failure
        return { knowledge: [], aliases: {}, documents: [] };
      });
  }
  return rawPromise;
}

/** The universal index (entities with aliases and links, then articles). */
export async function loadSearchIndex() {
  if (built) return built;
  const raw = await loadRawIndex();
  const docs = buildIndex(raw);
  if (docs.length) built = docs;
  return docs;
}
