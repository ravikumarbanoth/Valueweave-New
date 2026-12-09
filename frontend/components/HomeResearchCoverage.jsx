import Link from "next/link";
import { typeCounts } from "@/lib/knowledge";
import { getCombinedArticles } from "@/lib/research";
import { IDEAS } from "@/lib/idea-library";

// Static (Phase 3): replaces the live activity feed, which read visitor
// sessions from Supabase. This shows what the site actually holds, counted
// from the static content at build time, each figure linking to it.
export default async function HomeResearchCoverage() {
  const counts = await typeCounts();
  const articles = (await getCombinedArticles()).length;
  const tiles = [
    { n: articles, label: "Research articles", href: "/research" },
    { n: IDEAS.length, label: "Business ideas", href: "/ideas" },
    { n: counts.District || 0, label: "Districts researched", href: "/knowledge?type=district" },
    { n: (counts.MSME || 0) + (counts.BusinessOpportunity || 0), label: "Businesses & MSMEs", href: "/knowledge?type=msme" },
    { n: counts.Skill || 0, label: "Skills", href: "/skills" },
    { n: counts.GovernmentScheme || 0, label: "Government schemes", href: "/schemes" },
  ];
  return (
    <section className="py-20 sm:py-24 px-4 sm:px-6" data-testid="home-research-coverage">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-10">
          <span className="chip bg-teal-100 text-teal-700 mb-4">WHAT WE HAVE RESEARCHED</span>
          <h2 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight leading-tight text-ink">
            Research you can act on
          </h2>
          <p className="mt-4 text-muted max-w-lg mx-auto text-base">
            Every figure below is a page you can open, checked against an official public source.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {tiles.map((t) => (
            <Link key={t.label} href={t.href} className="card-base p-5 text-center hover:-translate-y-0.5 hover:shadow-md transition-all min-h-[44px]">
              <span className="block font-display font-extrabold text-3xl text-ink tabular-nums">{t.n}</span>
              <span className="block text-[13px] text-muted mt-1">{t.label}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
