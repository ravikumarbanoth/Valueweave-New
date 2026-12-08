import { notFound } from "next/navigation";
import SiteNavbar from "@/components/SiteNavbar";
import PublicEntityDetail from "@/components/kg/PublicEntityDetail";
import { getKgEntityBySlug, kgStructuredData } from "@/lib/cms-static";

// Static: this page reads only the static content files (content/knowledge,
// content/cms, content/site), which change by commit and redeploy, so it is
// built once and not regenerated on request.

export async function generateMetadata({ params }) {
  const roadmap = await getKgEntityBySlug("roadmaps", params.slug);
  if (!roadmap) return {};
  return { title: roadmap.meta_title || `${roadmap.title} Roadmap | ValueWeave`, description: roadmap.meta_description || roadmap.summary || roadmap.description };
}

export default async function RoadmapDetailPage({ params }) {
  const roadmap = await getKgEntityBySlug("roadmaps", params.slug);
  if (!roadmap) notFound();
  return <><SiteNavbar /><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(kgStructuredData("roadmaps", roadmap)) }} /><PublicEntityDetail entity={roadmap} typeLabel="Roadmap" backHref="/roadmaps" backLabel="Back to roadmaps" titleField="title" fields={[{ key: "description", label: "Description" }, { key: "estimated_cost", label: "Estimated Cost" }]} /></>;
}
