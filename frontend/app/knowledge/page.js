import { Suspense } from "react";
import SiteNavbar from "@/components/SiteNavbar";
import { typeCounts } from "@/lib/knowledge";
import { buildBaseMetadata, BASE_URL } from "@/lib/seo";
import KnowledgeExplorer from "./KnowledgeExplorer";
import { ExplorerHeader, SearchBar, TypeIndex } from "./explorer-shared";

// Static (Phase 3): one prerendered page. The HTML holds the category index —
// what a visitor with no query, a crawler, or a browser without JavaScript
// sees. Searching (?q), browsing a type (?type) and paging (?page) are handled
// in the browser by KnowledgeExplorer over /search-index.json, with the same
// search code and ordering the server used. Nothing renders on request.

export const metadata = buildBaseMetadata({
  title: "Knowledge Explorer | ValueWeave",
  description:
    "Find districts, industries, business ideas, skills, government schemes and " +
    "farming information across Telangana and Andhra Pradesh — all checked against " +
    "official public sources.",
  alternates: { canonical: `${BASE_URL}/knowledge` },
});

export default async function KnowledgeExplorerPage() {
  const counts = await typeCounts();
  return (
    <>
      <SiteNavbar />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
        <Suspense
          fallback={
            <>
              <ExplorerHeader q="" entityType="" searching={false} />
              <SearchBar q="" urlType="" searching={false} />
              <TypeIndex counts={counts} />
            </>
          }
        >
          <KnowledgeExplorer counts={counts} />
        </Suspense>
      </main>
    </>
  );
}
