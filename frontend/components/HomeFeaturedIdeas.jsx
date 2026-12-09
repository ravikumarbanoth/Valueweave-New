import Link from "next/link";
import { ArrowRight, IndianRupee } from "lucide-react";
import HOMEPAGE from "@/content/site/homepage.json";
import { getIdea, getSector, formatINR } from "@/lib/idea-library";

// Curated, static (Phase 3): replaces the live "Featured Opportunities" feed,
// which read user-posted opportunities from Supabase on every render. The six
// ideas are chosen in content/site/homepage.json and change by pull request.
export default function HomeFeaturedIdeas() {
  const ideas = (HOMEPAGE.featured_ideas || []).map(getIdea).filter(Boolean);
  if (ideas.length === 0) return null;
  return (
    <section className="py-20 sm:py-24 px-4 sm:px-6" data-testid="home-featured-ideas">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-12">
          <span className="chip bg-amber-100 text-amber-700 mb-4">BUSINESS IDEAS</span>
          <h2 className="font-display font-extrabold text-3xl sm:text-4xl md:text-5xl tracking-tight leading-tight text-ink">
            Business ideas worth starting
          </h2>
          <p className="mt-4 text-muted max-w-lg mx-auto text-base sm:text-lg">
            Practical ideas for Telangana and Andhra Pradesh, with what they cost and the skills they need.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ideas.map((idea) => {
            const sector = getSector(idea.sector);
            return (
              <Link
                key={idea.slug}
                href={`/ideas/${idea.slug}`}
                className="card-base p-5 flex flex-col gap-3 hover:-translate-y-1 hover:shadow-lg transition-all group min-h-[44px]"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display font-bold text-sm text-ink leading-snug group-hover:text-amber-700 transition-colors flex-1">
                    <span aria-hidden="true">{idea.emoji} </span>{idea.title}
                  </h3>
                  <ArrowRight size={14} className="text-stone-300 group-hover:text-amber-500 transition-colors shrink-0 mt-0.5" />
                </div>
                <p className="text-[13px] text-muted leading-relaxed">{idea.short_description}</p>
                <div className="flex flex-wrap gap-1.5 mt-auto">
                  {sector && (
                    <span className="inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full border bg-stone-50 text-stone-600 border-stone-200">
                      {sector.label}
                    </span>
                  )}
                  {idea.investment_min ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border bg-amber-50 text-amber-700 border-amber-200">
                      <IndianRupee size={10} /> from {formatINR(idea.investment_min)}
                    </span>
                  ) : null}
                </div>
              </Link>
            );
          })}
        </div>
        <div className="text-center mt-10">
          <Link href="/ideas" className="btn-primary">See all 122 business ideas →</Link>
        </div>
      </div>
    </section>
  );
}
