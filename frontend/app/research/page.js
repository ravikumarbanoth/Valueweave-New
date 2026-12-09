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

// The hub shows cards, filters and searches by these fields only. Passing whole
// articles put every article's full text into this page's HTML and its
// navigation payload (~1.9 MB each). Only what the cards and the filters read
// goes to the browser.
const toCard = (a) => ({
  slug: a.slug, title: a.title, category: a.category ?? null, categoryLabel: a.categoryLabel ?? null,
  sector: a.sector ?? null, metaDescription: a.metaDescription ?? null, author: a.author ?? null,
  coverImage: a.coverImage ?? null, readingTime: a.readingTime ?? null, investmentRange: a.investmentRange ?? null,
  districtTags: a.districtTags ?? [], stateTags: a.stateTags ?? [], keywords: a.keywords ?? [],
  video: Boolean(a.video),
});

export default async function ResearchPage() {
  const articles = (await getCombinedArticles()).map(toCard);
  return (
    <div className="min-h-screen bg-cream font-body">
      <SiteNavbar />
      <ResearchHubClient articles={articles} />
    </div>
  );
}
