import { buildBaseMetadata, BASE_URL } from "@/lib/seo";
import { notFound } from "next/navigation";
import { getKgEntityBySlug, getKgEntities } from "@/lib/cms-static";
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
    return buildBaseMetadata({
      title: `${imported.name} | ValueWeave`,
      description: imported.description || `${imported.name} from the ValueWeave schemes and support resources directory.`,
      alternates: { canonical: `${BASE_URL}/schemes/${params.slug}` },
    });
  }
  const row = await getKgEntityBySlug("schemes", params.slug);
  if (!row) return {};
  return buildBaseMetadata({
    title: row.meta_title || `${row.name} | ValueWeave`,
    description: row.meta_description || row.summary || undefined,
    alternates: { canonical: `${BASE_URL}/schemes/${params.slug}` },
  });
}

// Prerendered: the support resources and the published hand-written CMS pages
// (content/cms). Every other researched scheme slug is a permanent redirect to
// its knowledge page (content/redirects/redirects.json); anything else is 404.
export const dynamicParams = false;

export async function generateStaticParams() {
  const cms = (await getKgEntities("schemes")).map((row) => ({ slug: row.slug }));
  return [...schemeSupportResources.map((record) => ({ slug: record.slug })), ...cms];
}

// A support resource, or a published CMS page. Nothing else is rendered here.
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

  const row = await getKgEntityBySlug("schemes", params.slug);
  if (!row) notFound();

  return (
    <>
      <SiteNavbar />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(kgStructuredData("schemes", row)) }} />
      <PublicEntityDetail entity={row} typeLabel="Government Scheme" backHref="/schemes" backLabel="Back to schemes" fields={FIELDS} />
    </>
  );
}
