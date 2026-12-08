import { buildBaseMetadata, BASE_URL } from "@/lib/seo";
import SiteNavbar from "@/components/SiteNavbar";
import PublicEntityList from "@/components/kg/PublicEntityList";
import { getKgEntities } from "@/lib/cms-static";
import { withGraphFallback } from "@/lib/kg-fallback";
import GraphSourceNote from "@/components/knowledge/GraphSourceNote";

// Static: this page reads only the static content files (content/knowledge,
// content/cms, content/site), which change by commit and redeploy, so it is
// built once and not regenerated on request.
export const metadata = buildBaseMetadata({
  title: "Skills | ValueWeave",
  description: "Explore Bharat-first skills connected to opportunities, districts, schemes, resources, and roadmaps.",
  alternates: { canonical: `${BASE_URL}/skills` },
});

export default async function SkillsPage() {
  const cms = await getKgEntities("skills");
  const { items, source } = await withGraphFallback("skills", cms);
  return (
    <>
      <SiteNavbar />
      <GraphSourceNote source={source} kind="skills" browseHref="/knowledge?type=skill" />
      <PublicEntityList title="Skill Intelligence" eyebrow="SKILLS" description="Explore practical skills and how they connect to local entrepreneurship opportunities." items={items} basePath={source === "GRAPH" ? "/knowledge/skill" : "/skills"} emptyTitle="More skills coming soon"
        emptyText="We add new skills every few weeks. In the meantime, see which businesses people are starting near you — each one lists the skills it needs."
        emptyHref="/opportunity-radar" emptyLabel="Browse business ideas" />
    </>
  );
}
