// Search groups, type labels and the planned sources. Pure data, no imports,
// so both the server search (lib/search/universal.js) and the browser search
// (lib/search/browser.js) use exactly the same definitions.

export const GROUPS = [
  { id: "places", label: "Places" },
  { id: "business", label: "Business opportunities" },
  { id: "skills", label: "Skills & training" },
  { id: "schemes", label: "Government support" },
  { id: "agriculture", label: "Agriculture" },
  { id: "industry", label: "Industries & companies" },
  { id: "education", label: "Education" },
  { id: "inputs", label: "Machinery & materials" },
  { id: "research", label: "Research & guides" },
];

export const GROUP_LABEL = Object.fromEntries(GROUPS.map((g) => [g.id, g.label]));

//: Which group each knowledge entity type belongs to, and what one row of it
//: is called in a sentence. The type name is an implementation detail;
//: "Government scheme" is what a person calls the thing.
export const TYPE_GROUP = {
  District: ["places", "District"],
  State: ["places", "State"],
  Country: ["places", "Country"],
  ExportCountry: ["places", "Export destination"],

  BusinessOpportunity: ["business", "Business opportunity"],
  MSME: ["business", "Small business"],

  Skill: ["skills", "Skill"],
  Certification: ["skills", "Certification"],
  TrainingProvider: ["skills", "Training provider"],

  GovernmentScheme: ["schemes", "Government scheme"],
  FinancialInstitution: ["schemes", "Bank or lender"],

  Crop: ["agriculture", "Crop"],
  Soil: ["agriculture", "Soil type"],
  ClimateZone: ["agriculture", "Climate zone"],

  Industry: ["industry", "Industry"],
  Market: ["industry", "Market channel"],

  Institution: ["education", "Institution"],

  Machinery: ["inputs", "Machinery"],
  RawMaterial: ["inputs", "Raw material"],

  ResearchArticle: ["research", "Research article"],
};

/** The group a document belongs to, with a sane fallback for a new type. */
export function groupOf(entityType) {
  return (TYPE_GROUP[entityType] || ["industry", entityType])[0];
}

/** What one row of this type is called, in words a reader uses. */
export function kindLabel(entityType) {
  return (TYPE_GROUP[entityType] || [null, entityType])[1];
}

// ─── Sources ────────────────────────────────────────────────────────────────

//: Articles have no confidence_score — the concept does not apply to an essay.
//: 70 places them among the better-sourced knowledge rows without letting them
//: win a tie against a verified fact, and confidence only ever breaks ties.

// Declared, not yet written: no loaders, and deliberately so (see registry.js).
export const PLANNED = [
  { id: "blogs", label: "Blog posts", status: "planned" },
  { id: "news", label: "News & updates", status: "planned" },
  { id: "mentors", label: "Mentors", status: "planned" },
  { id: "courses", label: "Courses", status: "planned" },
  { id: "stories", label: "Success stories", status: "planned" },
  { id: "reports", label: "Opportunity reports", status: "planned" },
];

