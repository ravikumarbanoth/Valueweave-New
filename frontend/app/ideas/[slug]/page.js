import { buildBaseMetadata, BASE_URL } from "@/lib/seo";
import { IDEAS, getIdea, getSector } from "@/lib/idea-library";
import { computeBusinessKnowledge } from "@/lib/business-knowledge";
import IdeaDetailClient from "./IdeaDetailClient";

// Every idea is prerendered. The researched-knowledge section used to be
// fetched from Supabase in the browser after the page loaded; it is now computed
// here at build time from the static knowledge files, with the same logic
// (lib/business-knowledge.js), and passed down. The page UI is unchanged
// (IdeaDetailClient). A slug that is not an idea is a 404.
export const dynamicParams = false;

export function generateMetadata({ params }) {
  const idea = getIdea(params.slug);
  if (!idea) return {};
  return buildBaseMetadata({
    title: `${idea.title} — Business Idea | ValueWeave`,
    description: idea.short_description,
    alternates: { canonical: `${BASE_URL}/ideas/${idea.slug}` },
  });
}

export function generateStaticParams() {
  return IDEAS.map((idea) => ({ slug: idea.slug }));
}

const arr = (v) => (Array.isArray(v) ? v : []);

export default async function IdeaDetailPage({ params }) {
  const idea = getIdea(params.slug);
  const sector = idea ? getSector(idea.sector) : null;
  const knowledge = idea
    ? await computeBusinessKnowledge({
        sectorLabel: sector?.label,
        skills: arr(idea.skills_needed),
        districts: arr(idea.district_fit),
      })
    : null;
  return <IdeaDetailClient knowledge={knowledge} />;
}
