import { redirect, notFound } from "next/navigation";
import { getKgEntityBySlug, getKgEntities } from "@/lib/cms-static";
import { detailWithGraphFallback } from "@/lib/kg-fallback";
import SiteNavbar from "@/components/SiteNavbar";
import PublicEntityDetail from "@/components/kg/PublicEntityDetail";
import { kgStructuredData } from "@/lib/cms-static";
import SchemeSupportDetail from "@/components/schemes/SchemeSupportDetail";
import { getSchemeSupportResource, schemeSupportResources } from "@/lib/scheme-support-resources";

// Static: this page reads only the static content files (content/knowledge,
// content/cms, content/site), which change by commit and redeploy, so it is
// built once and not regenerated on request.

const FIELDS = [
  { key: "department", label: "Department" },
  { key: "eligibility", label: "Eligibility" },
  { key: "subsidy", label: "Subsidy" },
  { key: "loan_amount", label: "Loan Amount" },
  { key: "target_group", label: "Target Group" },
  { key: "application_link", label: "Application Link" },
];

export async function generateMetadata({ params }) {
  const imported = getSchemeSupportResource(params.slug);
  if (imported) {
    return {
      title: `${imported.name} | ValueWeave`,
      description: imported.description || `${imported.name} from the ValueWeave schemes and support resources directory.`,
    };
  }
  const row = await getKgEntityBySlug("schemes", params.slug);
  if (!row) return {};
  return { title: row.meta_title || `${row.name} | ValueWeave`, description: row.meta_description || row.summary || "" };
}

// Prerendered: the support resources and the published hand-written CMS pages
// (content/cms). Other slugs still resolve on request to the researched scheme
// (a redirect, which a later phase moves into static redirect rules).
export async function generateStaticParams() {
  const cms = (await getKgEntities("schemes")).map((row) => ({ slug: row.slug }));
  return [...schemeSupportResources.map((record) => ({ slug: record.slug })), ...cms];
}

// CMS first. When the CMS has no such record — which is the case until an admin
// publishes — hand off to the researched knowledge graph's detail page rather
// than 404ing on a record the platform demonstrably holds. One redirect, no
// duplicated detail view. See lib/kg-fallback.js.
export default async function DetailPage({ params }) {
  const imported = getSchemeSupportResource(params.slug);
  if (imported) {
    return (
      <>
        <SiteNavbar />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": imported.entity_type === "GovernmentScheme" ? "GovernmentService" : "Organization",
              name: imported.name,
              description: imported.description,
              url: imported.official_website || undefined,
              category: imported.display_category,
            }),
          }}
        />
        <SchemeSupportDetail record={imported} />
      </>
    );
  }

  const cms = await getKgEntityBySlug("schemes", params.slug);
  const { row, source } = await detailWithGraphFallback("schemes", params.slug, cms);
  if (!row) notFound();
  if (source === "GRAPH") redirect(`/knowledge/scheme/${params.slug}`);

  return (
    <>
      <SiteNavbar />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(kgStructuredData("schemes", row)) }} />
      <PublicEntityDetail entity={row} typeLabel="Government Scheme" backHref="/schemes" backLabel="Back to schemes" fields={FIELDS} />
    </>
  );
}
