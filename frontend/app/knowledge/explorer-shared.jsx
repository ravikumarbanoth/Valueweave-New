// The knowledge explorer's shared pieces: the section layout, the category
// index, the header and the search bar. Used by the static page (its prerendered
// category index) and by the browser explorer (KnowledgeExplorer.jsx).
import Link from "next/link";
import { URL_BY_TYPE } from "@/lib/knowledge-shared";
import SourceBadge from "@/components/knowledge/SourceBadge";
import KnowledgeEmptyState from "@/components/knowledge/KnowledgeEmptyState";
import TrustPanel from "@/components/knowledge/TrustPanel";
import LiveSearch from "@/components/search/LiveSearch";

export const PAGE_SIZE = 24;
export const THIN_RESULTS = 3;

export const SECTIONS = [
  {
    domain: "Places",
    packages: ["Package001_Geography"],
    types: [["District", "Districts"], ["State", "States"], ["Country", "Countries"]],
  },
  {
    domain: "Business and industry",
    packages: ["Package004_Industries", "Package008_MSME", "Package005_Agriculture"],
    types: [
      ["Industry", "Industries"],
      ["BusinessOpportunity", "Business opportunities"],
      ["MSME", "MSMEs"],
    ],
  },
  {
    domain: "Skills and training",
    packages: ["Package006_Skills_and_Training"],
    types: [
      ["Skill", "Skills"],
      ["Certification", "Certifications"],
      ["TrainingProvider", "Training providers"],
    ],
  },
  {
    domain: "Agriculture and land",
    packages: ["Package005_Agriculture"],
    types: [["Crop", "Crops"], ["Soil", "Soil types"], ["ClimateZone", "Climate zones"]],
  },
  {
    domain: "Support and capital",
    packages: ["Package007_Government_Schemes", "Package008_MSME"],
    types: [
      ["GovernmentScheme", "Government schemes"],
      ["FinancialInstitution", "Financial institutions"],
    ],
  },
  {
    domain: "Inputs and markets",
    packages: ["Package008_MSME", "Package005_Agriculture", "Package001_Geography"],
    types: [
      ["Machinery", "Machinery"],
      ["RawMaterial", "Raw materials"],
      ["Market", "Market channels"],
      ["ExportCountry", "Export destinations"],
    ],
  },
  {
    domain: "Education",
    packages: ["Package002_Education"],
    types: [["Institution", "Institutions"]],
  },
];

export function BROWSE_LABEL(entityType) {
  for (const s of SECTIONS) {
    const hit = s.types.find(([t]) => t === entityType);
    if (hit) return hit[1];
  }
  return entityType;
}

// The plain form became a live one. It is the same control — a box, a Search
// button, and a URL you can share — with a list under it after two characters,
// so trying a second word costs a keystroke instead of a page load.
//
// The type filter is dropped from the box on purpose. A live suggestion
// restricted to one category, on a page whose whole point is that you should
// not have to know the category, is the database asking the question again.
// The filter still applies to the RESULTS below; see SearchResults.

export function ExplorerHeader({ q, entityType, searching }) {
  return (
    <div>
          <p className="text-[11px] uppercase tracking-widest text-muted">
            {searching ? "Search results" : "Explore"}
          </p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-ink">
            {searching
              ? `“${q}”`
              : entityType
                ? BROWSE_LABEL(entityType)
                : "What would you like to explore?"}
          </h1>
          {!searching && (
            <p className="text-sm text-muted mt-1 max-w-2xl">
              Districts to build in, businesses you could start, skills worth learning,
              government schemes you may qualify for and crops that grow well here —
              across Telangana and Andhra Pradesh. Everything here was checked against
              an official public source.
            </p>
          )}
        </div>
  );
}

export function SearchBar({ q, urlType, searching }) {
  return (
    <div className="flex flex-col gap-2" data-testid="knowledge-explorer-search">
      <LiveSearch
        initialQuery={q}
        size="compact"
        testId="explorer-search"
        label="Search everything we have researched"
        hiddenLabel
        placeholder="A district, a skill, a scheme, a business idea…"
      />
      {(searching || urlType) && (
        <Link href="/knowledge" className="text-[12px] text-muted hover:text-ink w-fit">
          Clear
        </Link>
      )}
    </div>
  );
}

export function TypeIndex({ counts }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="flex flex-col gap-6">
      <TrustPanel hasUnverified={total > 0} />

      {SECTIONS.map((section) => {
        const live = section.types.filter(([t]) => (counts[t] || 0) > 0);
        if (live.length === 0) return null;
        return (
          <section key={section.domain} data-testid="explorer-section">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <h2 className="font-display font-bold text-ink text-[15px]">{section.domain}</h2>
              {section.packages.map((p) => (
                <SourceBadge key={p} sourcePackage={p} />
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {live.map(([type, label]) => (
                <Link
                  key={type}
                  href={`/knowledge?type=${URL_BY_TYPE[type]}`}
                  data-testid="explorer-type-link"
                  className="card-base p-4 hover:border-stone-300 transition-colors"
                >
                  <p className="font-display font-bold text-ink">{label}</p>
                  <p className="text-sm text-muted">{counts[type]} to explore</p>
                </Link>
              ))}
            </div>
          </section>
        );
      })}

      {total === 0 && <KnowledgeEmptyState reason="EMPTY" entityLabel="knowledge" />}
    </div>
  );
}
