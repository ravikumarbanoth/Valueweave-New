// /search-index.json — the browser-side search index, written once at build.
//
// The same documents the server ranks (lib/search/universal.js builds its index
// from exactly these three parts), so a search run in the browser over this
// file ranks identically:
//   knowledge  — every entity, the five columns the ranker reads
//   aliases    — extra names per entity id (lib/search/vocabulary/entity_aliases.js)
//   documents  — research articles, projected into the same shape
//   needs_review — ids whose facts are not yet human-reviewed (the explorer
//                  shows its trust note when a listed one is on screen)
// Generated from the static content files only; nothing private, no keys.
// `force-static` makes Next write it as a file, which also works with
// output: "export".

import { knowledgeIndex, needsReviewIds } from "@/lib/knowledge";
import { loadRegisteredDocuments } from "@/lib/search/registry";
import ENTITY_ALIASES from "@/lib/search/vocabulary/entity_aliases.js";

export const dynamic = "force-static";

export async function GET() {
  const knowledge = await knowledgeIndex();
  const ids = new Set(knowledge.map((e) => e.global_entity_id));
  const aliases = Object.fromEntries(
    Object.entries(ENTITY_ALIASES).filter(([id]) => ids.has(id)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  );
  const documents = await loadRegisteredDocuments();
  const needs_review = await needsReviewIds();
  return Response.json({ version: 1, knowledge, aliases, documents, needs_review });
}
