// ValueWeave — knowledge constants and pure helpers, safe in the browser.
//
// Split out of lib/knowledge.js when that module started reading the static
// knowledge files with `fs`: a client component may import these, but must not
// import lib/knowledge.js, or the browser bundle would try to include the file
// system. lib/knowledge.js re-exports everything here, so server code keeps a
// single import.
//
// Relative imports only (no "@/"): tests import these modules in plain node.

// Entity ids are `vw:<entity_type_slug>:<canonical_name_slug>` and the builder
// generates them deterministically (knowledge_graph/build_graph.py:slug). A URL
// slug therefore reconstructs an id without a lookup.
export const TYPE_BY_URL = {
  district: "District",
  industry: "Industry",
  business: "BusinessOpportunity",
  msme: "MSME",
  skill: "Skill",
  scheme: "GovernmentScheme",
  crop: "Crop",
  certification: "Certification",
  institution: "Institution",
  provider: "TrainingProvider",
  machinery: "Machinery",
  market: "Market",
  bank: "FinancialInstitution",
  material: "RawMaterial",
  export: "ExportCountry",
  soil: "Soil",
  climate: "ClimateZone",
  state: "State",
  country: "Country",
};

export const URL_BY_TYPE = Object.fromEntries(
  Object.entries(TYPE_BY_URL).map(([url, type]) => [type, url])
);

/**
 * What a user reads when we name where a fact came from. The internal package
 * identifier stays on the row (`source_package`); the subject is what shows.
 */
export const PACKAGE_LABELS = {
  Package001_Geography: "Districts & geography",
  Package002_Education: "Education",
  Package003_Healthcare: "Healthcare",
  Package004_Industries: "Industries",
  Package005_Agriculture: "Agriculture",
  Package006_Skills_and_Training: "Skills & training",
  Package007_Government_Schemes: "Government schemes",
  Package008_MSME: "Small business",
};

/** `vw:skill:welding` -> `welding`. Returns "" for anything unexpected. */
export function slugOf(entityOrId) {
  const id = typeof entityOrId === "string" ? entityOrId : entityOrId?.global_entity_id;
  const parts = String(id || "").split(":");
  return parts.length === 3 ? parts[2] : "";
}

/** The canonical in-app link for an entity. Unknown types fall back to search. */
export function hrefFor(entity) {
  const url = URL_BY_TYPE[entity?.entity_type];
  const slug = slugOf(entity);
  if (!url || !slug) return `/knowledge?q=${encodeURIComponent(entity?.canonical_name || "")}`;
  return `/knowledge/${url}/${slug}`;
}

/** Rebuild the graph id from a URL pair. No query needed. */
export function entityIdFor(urlType, slug) {
  const type = TYPE_BY_URL[urlType];
  if (!type || !slug) return null;
  return `vw:${type.toLowerCase()}:${slug}`;
}

// Must match search/index.py and governance/vocabulary/build_crosswalk.py exactly,
// or a term resolved on the server will miss on the client.
export function normaliseTerm(text) {
  return String(text || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}
