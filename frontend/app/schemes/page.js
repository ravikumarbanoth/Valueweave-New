import { buildBaseMetadata, BASE_URL } from "@/lib/seo";
import SiteNavbar from "@/components/SiteNavbar";
import GraphSourceNote from "@/components/knowledge/GraphSourceNote";
import SchemeSupportDirectory from "@/components/schemes/SchemeSupportDirectory";
import { getKgEntities } from "@/lib/cms-static";
import { withGraphFallback } from "@/lib/kg-fallback";
import {
  getSchemeSupportCategories,
  schemeSupportMetadata,
  schemeSupportResources,
} from "@/lib/scheme-support-resources";

// Static: this page reads only the static content files (content/knowledge,
// content/cms, content/site), which change by commit and redeploy, so it is
// built once and not regenerated on request.
export const metadata = buildBaseMetadata({
  title: "Schemes and Support Resources | ValueWeave",
  description: "Explore government schemes, training centres, entrepreneurship support, awareness portals, and grievance resources.",
  alternates: { canonical: `${BASE_URL}/schemes` },
});

export default async function SchemesPage() {
  const cms = await getKgEntities("schemes");
  const { items, source } = await withGraphFallback("schemes", cms);
  const graphItems = items.map((item) => ({
    ...item,
    href: source === "GRAPH" ? `/knowledge/scheme/${item.slug}` : `/schemes/${item.slug}`,
  }));

  return (
    <>
      <SiteNavbar />
      <GraphSourceNote source={source} kind="schemes" browseHref="/knowledge?type=scheme" />
      <SchemeSupportDirectory
        records={schemeSupportResources}
        categories={getSchemeSupportCategories()}
        metadata={schemeSupportMetadata}
        graphItems={graphItems}
      />
    </>
  );
}
