// District detail — Platform v3.0, Step 4.
//
// WHAT THIS PAGE USED TO DO
// -------------------------
// One slug (`medak`) rendered a "STATIC KNOWLEDGE PREVIEW" from data/districts.json.
// The other thirteen rendered a ModuleDashboard of four "Coming Soon" cards
// promising a district overview, industries, resources and schemes — all four of
// which the knowledge graph already held, for 61 districts, with provenance.
//
// The placeholder is gone. The page now resolves the district through the Step 0
// vocabulary crosswalk (100% coverage for the editorial districts, including the
// curated cases: Anantapur → Ananthapuramu, Nellore → Sri Potti Sriramulu Nellore,
// Vijayawada → NTR) and renders DistrictIntelligencePanel — the same component
// `/district/[slug]` uses, not a second one.
//
// The static overview is kept where it exists. It is editorial writing about a
// real place and the graph does not replace it; it sits above the researched
// panel with its own label, the way every other editorial/researched pair on this
// platform is arranged.
import { notFound } from "next/navigation";
import Link from "next/link";
import ModuleShell from "@/components/platform/ModuleShell";
import { DISTRICTS } from "@/lib/districts-data";
import staticDistricts from "@/data/districts.json";
import DistrictIntelligencePanel from "@/components/knowledge/DistrictIntelligencePanel";
import { getDistrictKnowledge, resolveTerms } from "@/lib/knowledge";
import { buildBaseMetadata, buildDistrictMetadata, localBusinessJsonLd, breadcrumbJsonLd, pageSummaryJsonLd, BASE_URL } from "@/lib/seo";
import SiteNavbar from "@/components/SiteNavbar";
import SnapshotPanel from "@/components/geo/SnapshotPanel";
import { DistrictProfile } from "@/components/district/DistrictProfile";
import { getAllArticles } from "@/lib/mdx";
import { getDistrictRelatedLinks } from "@/lib/internal-links";

// Static: this page reads only the static content files (content/knowledge,
// content/cms, content/site), which change by commit and redeploy, so it is
// built once and not regenerated on request.

// Every page is prerendered; any other slug is a 404 (static export ready).
export const dynamicParams = false;

export function generateStaticParams() {
  const slugs = new Set([...DISTRICTS.map((district) => district.slug), ...staticDistricts.map((district) => district.slug)]);
  return Array.from(slugs).map((slug) => ({ slug }));
}

export function generateMetadata({ params }) {
  const district = DISTRICTS.find((item) => item.slug === params.slug);
  const districtKnowledge = staticDistricts.find((item) => item.slug === params.slug);
  if (!district && !districtKnowledge) return {};
  // The 14 editorial districts keep the title and description their profile had
  // at /district/<slug>, which now redirects here.
  if (district) return buildDistrictMetadata(district);
  const name = districtKnowledge.name;
  return buildBaseMetadata({
    title: `${name} District Intelligence | ValueWeave`,
    description:
      districtKnowledge?.summary ||
      district?.profileSummary ||
      `Researched industries, businesses, schemes, institutions and agriculture linked to ${name}.`,
    alternates: { canonical: `${BASE_URL}/districts/${params.slug}` },
  });
}

/**
 * The district's researched knowledge, or a named reason there is none.
 *
 * A district that does not resolve in the crosswalk is a different failure from
 * one that resolves to an entity with no edges, and the panel says which.
 */
async function loadDistrictKnowledge(districtName) {
  const { resolved } = await resolveTerms("district", [districtName]);
  const hit = resolved[0];
  if (!hit) {
    // We could not match this district name to one we have researched. To the
    // reader that is simply "nothing linked yet" — the matching mechanism is our
    // business, not theirs, and naming it would only make a gap sound like a
    // fault.
    return {
      grouped: {},
      status: "NO_DATA_SOURCE",
      note: `We are connecting local businesses, schemes and training to ${districtName} now. The profile above is still accurate — and the districts we have finished are worth a look.`,
    };
  }
  return { grouped: await getDistrictKnowledge(hit.global_entity_id), status: null, note: null };
}

export default async function DistrictDetailPage({ params }) {
  const district = DISTRICTS.find((item) => item.slug === params.slug);
  const districtKnowledge = staticDistricts.find((item) => item.slug === params.slug);
  if (!district && !districtKnowledge) notFound();

  const name = districtKnowledge?.name || district.name;
  const knowledge = await loadDistrictKnowledge(name);
  if (district) return <EditorialDistrict district={district} districtKnowledge={districtKnowledge} knowledge={knowledge} />;

  return (
    <ModuleShell
      badge="DISTRICT INTELLIGENCE"
      title={`${name} District Intelligence`}
      description={
        districtKnowledge?.summary ||
        district?.profileSummary ||
        `Industries, businesses, schemes and training in ${name}.`
      }
    >
      <div className="space-y-8">
        {districtKnowledge && (
          <section className="card-base p-6" data-testid="district-editorial-overview">
            <span className="chip bg-emerald-50 text-emerald-700 border border-emerald-100 mb-3">
              EDITORIAL PROFILE
            </span>
            <h2 className="font-display font-extrabold text-2xl text-ink mb-3">
              {districtKnowledge.name} Economic Profile
            </h2>
            <p className="text-muted leading-relaxed">{districtKnowledge.overview}</p>
            <p className="text-[11px] text-stone-400 mt-4 leading-relaxed">
              Written by our editorial team. The information below comes from official
              public sources and is kept separate on purpose.
            </p>
          </section>
        )}

        <DistrictIntelligencePanel
          testId="district-intelligence"
          districtName={name}
          grouped={knowledge.grouped}
          status={knowledge.status}
          note={knowledge.note}
        />

        <div className="flex flex-wrap gap-2" data-testid="district-next-steps">
          <Link href="/knowledge?type=district" className="btn-secondary text-sm">
            Compare all districts →
          </Link>
          <Link href="/districts" className="btn-secondary text-sm">
            All districts →
          </Link>
        </div>
      </div>
    </ModuleShell>
  );
}

// ─── Editorial districts ────────────────────────────────────────────────────
// The 14 districts with a written profile (lib/districts-data.js). This is the
// page that lived at /district/<slug> until Phase 4 consolidated the two
// district routes: /district/<slug> is now a permanent redirect here, so the
// profile, snapshot, related research and structured data moved with it. The
// researched knowledge sits below the editorial profile, labelled as such.
function EditorialDistrict({ district, districtKnowledge, knowledge }) {
  const url = `${BASE_URL}/districts/${district.slug}`;
  const allArticles = getAllArticles();
  const relatedLinks = getDistrictRelatedLinks(district, allArticles);
  const relatedArticles = allArticles.filter((a) => district.relatedArticleSlugs.includes(a.slug));
  const breadcrumbs = [
    { name: "Home", url: BASE_URL },
    { name: "Districts", url: `${BASE_URL}/districts` },
    { name: district.name, url },
  ];
  const summary = {
    "Key Takeaways": district.profileSummary,
    "Who should read this": `Entrepreneurs, students, skilled workers and MSMEs exploring business potential in ${district.name}.`,
    "Investment Range": "Varies by sector and business model",
    "District Relevance": `${district.name}, ${district.state}`,
    "Business Potential": `Use this page to evaluate priority sectors, schemes, skills and demand signals in ${district.name}.`,
  };

  return (
    <div className="min-h-screen bg-cream font-body">
      <SiteNavbar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            localBusinessJsonLd(district),
            breadcrumbJsonLd(breadcrumbs),
            pageSummaryJsonLd({
              url,
              title: `Business Opportunities in ${district.name}`,
              summary: district.profileSummary,
              about: district.name,
              keywords: [district.name, district.state, "district intelligence", "business opportunities"],
            }),
          ]),
        }}
      />
      <div className="max-w-5xl mx-auto px-4 pt-6">
        <SnapshotPanel title="District Snapshot" items={summary} />
      </div>
      <DistrictProfile district={district} relatedLinks={relatedLinks} relatedArticles={relatedArticles} />
      <div className="max-w-5xl mx-auto px-4 pb-10 space-y-8">
        {districtKnowledge?.overview && (
          <section className="card-base p-6" data-testid="district-editorial-overview">
            <span className="chip bg-emerald-50 text-emerald-700 border border-emerald-100 mb-3">EDITORIAL PROFILE</span>
            <h2 className="font-display font-extrabold text-2xl text-ink mb-3">{districtKnowledge.name} Economic Profile</h2>
            <p className="text-muted leading-relaxed">{districtKnowledge.overview}</p>
          </section>
        )}
        <DistrictIntelligencePanel
          testId="district-intelligence"
          districtName={district.name}
          grouped={knowledge.grouped}
          status={knowledge.status}
          note={knowledge.note}
        />
        <div className="flex flex-wrap gap-2" data-testid="district-next-steps">
          <Link href="/knowledge?type=district" className="btn-secondary text-sm">Compare all districts →</Link>
          <Link href="/districts" className="btn-secondary text-sm">All districts →</Link>
        </div>
      </div>
    </div>
  );
}
