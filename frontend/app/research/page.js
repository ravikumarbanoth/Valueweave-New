import { getCombinedArticles } from "@/lib/research";
import { buildBaseMetadata, BASE_URL } from "@/lib/seo";
import SiteNavbar from "@/components/SiteNavbar";
import { ResearchHubClient } from "./ResearchHubClient";

// Every research article is a file in content/research, so the hub is built
// with the site; a new or changed article appears with the next deployment.

export const metadata = buildBaseMetadata({
  title: "Research Hub — Business Opportunity Research for Bharat | ValueWeave",
  description:
    "In-depth research on local business opportunities, market analysis, investment guides, and district-level insights across Telangana and Andhra Pradesh.",
  alternates: { canonical: `${BASE_URL}/research` },
});

export default async function ResearchPage() {
  const articles = await getCombinedArticles();
  return (
    <div className="min-h-screen bg-cream font-body">
      <SiteNavbar />
      <ResearchHubClient articles={articles} />
    </div>
  );
}
