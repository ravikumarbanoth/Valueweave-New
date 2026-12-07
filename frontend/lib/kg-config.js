// Configuration and pure helpers for the knowledge CMS sections (skills,
// schemes, resources, roadmaps, district profiles). Shared by the Supabase-backed
// admin module (lib/knowledge-graph.js) and the static public module
// (lib/cms-static.js), so both describe the same sections the same way.

export const KG_ENTITY_CONFIG = {
  districts: { table: "kg_district_profiles", label: "District", plural: "Districts", titleField: "name", publicPath: "/districts-cms" },
  skills: { table: "kg_skills", label: "Skill", plural: "Skills", titleField: "name", publicPath: "/skills" },
  resources: { table: "kg_resources", label: "Resource", plural: "Resources", titleField: "name", publicPath: "/resources" },
  schemes: { table: "kg_schemes", label: "Scheme", plural: "Schemes", titleField: "name", publicPath: "/schemes" },
  roadmaps: { table: "kg_roadmaps", label: "Roadmap", plural: "Roadmaps", titleField: "title", publicPath: "/roadmaps" },
};

export const KG_ENTITY_TYPES = Object.keys(KG_ENTITY_CONFIG);

export function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

export function kgStructuredData(type, entity) {
  const config = KG_ENTITY_CONFIG[type];
  // The last fallback used to be "ValueWeave Knowledge Graph Entity", which is
  // the `name` in the JSON-LD an answer engine may quote back to a user.
  const title = entity?.[config?.titleField] || entity?.name || entity?.title || "ValueWeave";
  return {
    "@context": "https://schema.org",
    "@type": type === "schemes" ? "GovernmentService" : type === "resources" ? "ItemList" : "CreativeWork",
    name: title,
    description: entity?.meta_description || entity?.summary || entity?.description || "",
    url: `${process.env.NEXT_PUBLIC_BASE_URL || "https://valueweave.in"}${config?.publicPath || ""}/${entity?.slug || ""}`,
    keywords: [type, entity?.category, entity?.state, entity?.type].filter(Boolean).join(", "),
  };
}
