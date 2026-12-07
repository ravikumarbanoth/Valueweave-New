"use client";
import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase-browser";
import AppNavbar from "@/components/AppNavbar";
import OpportunityCard from "@/components/OpportunityCard";
import { FeedSkeleton } from "@/components/Skeleton";
import { Search } from "lucide-react";
import RecommendationRail from "@/components/knowledge/RecommendationRail";
import IntelligenceSummaryCard from "@/components/knowledge/IntelligenceSummaryCard";
import LatestKnowledgeCard from "@/components/knowledge/LatestKnowledgeCard";
import TrustPanel from "@/components/knowledge/TrustPanel";
import {
  getRecommendationsByCategory,
  intelligenceState,
} from "@/lib/intelligence";

// Phase 2 — the four personalised rails. Ordered by how reliably they resolve:
// district-driven rails join at 100% (Step 0), skill-driven rails at 22.8%, so the
// ones most likely to have content come first.
const RAILS = [
  {
    category: "business_ideas",
    title: "Recommended business ideas",
    subtitle: "Matched to your skills, district and declared interests",
  },
  {
    category: "government_schemes",
    title: "Government schemes you may qualify for",
    subtitle: "Reached through the businesses and skills you match",
  },
  {
    category: "courses",
    title: "Skills to learn",
    subtitle: "Ordered by how many matched businesses each one unlocks",
  },
  {
    category: "msmes",
    title: "District opportunities",
    subtitle: "Researched MSMEs operating where you are",
  },
  {
    category: "industries",
    title: "Recommended industries",
    subtitle: "Sectors your skills and interests point towards",
  },
  {
    category: "markets",
    title: "Where you could sell",
    subtitle: "Market channels the matched businesses already use",
  },
];

const CATEGORIES = [
  { id: "", emoji: "🌐", label: "All" },
  { id: "ai-tech", emoji: "🤖", label: "AI & Tech" },
  { id: "local-business", emoji: "🏪", label: "Local Business" },
  { id: "ev-electronics", emoji: "⚡", label: "EV & Electronics" },
  { id: "drone", emoji: "🚁", label: "Drone" },
  { id: "agri", emoji: "🌾", label: "Agriculture" },
  { id: "student", emoji: "🎓", label: "Student" },
  { id: "trades", emoji: "🔧", label: "Trades" },
  { id: "digital", emoji: "📱", label: "Digital" },
];

function completionPct(p) {
  if (!p) return 0;
  const checks = [
    !!p.name, !!p.city, (p.skills?.length || 0) >= 1, (p.interests?.length || 0) >= 1,
    !!p.bio, !!p.looking_for,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

export default function DashboardPage() {
  const supabase = createClient();
  const [profile, setProfile] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  // Personalised intelligence, read from the user_intelligence schema. Loaded
  // separately from the feed so a slow or absent projection never delays the
  // opportunities the dashboard already shows.
  const [intel, setIntel] = useState(null);
  const [rails, setRails] = useState({});
  // Step 3: the newest rows in the knowledge projection.
  const [latest, setLatest] = useState([]);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
      if (data && !data.profile_complete) {
        window.location.replace("/onboarding");
        return;
      }
      setProfile(data);

      // Read-only. Nothing here computes a recommendation in the browser — the
      // Python engine wrote these rows, RLS scopes them to this user, and this
      // page renders them.
      const [state, latest] = await Promise.all([
        intelligenceState(user.id),
        // The projection query this replaced ordered by a column that never
        // existed (sync_updated_at) and always returned []; the knowledge layer
        // is now server-only static files, so the card keeps its empty result.
        Promise.resolve([]),
      ]);
      setLatest(latest);
      setIntel(state);
      if (state.available) {
        setRails(
          await getRecommendationsByCategory(
            user.id,
            RAILS.map((r) => r.category),
            { perCategory: 6 }
          )
        );
      }
    })();
  }, [supabase]);

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from("opportunities")
      .select("*, owner:profiles!opportunities_owner_id_fkey(id,name,picture)")
      .order("created_at", { ascending: false })
      .limit(50);

    if (category) q = q.eq("category", category);
    if (search.trim()) {
      const s = search.trim().replace(/[%,]/g, "");
      q = q.or(`title.ilike.%${s}%,description.ilike.%${s}%`);
    }
    const { data, error } = await q;
    if (error) { setItems([]); setLoading(false); return; }

    // Lightweight feed ranking: newest first, but boost matches in user's city to the top.
    let ranked = data || [];
    const myCity = (profile?.city || "").trim().toLowerCase();
    if (myCity) {
      const cityKey = myCity.split(",")[0].trim();
      const nearby = [], rest = [];
      ranked.forEach((o) => {
        const loc = (o.location || "").toLowerCase();
        if (cityKey && loc.includes(cityKey)) nearby.push({ ...o, _nearby: true });
        else rest.push(o);
      });
      ranked = [...nearby, ...rest];
    }
    setItems(ranked);
    setLoading(false);
  }, [supabase, category, search, profile?.city]);

  useEffect(() => { load(); }, [load]);

  const pct = completionPct(profile);

  return (
    <div className="min-h-screen bg-cream pb-24 md:pb-12">
      <AppNavbar initialProfile={profile} />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex items-end justify-between flex-wrap gap-4 mb-6">
          <div>
            <h1 data-testid="dashboard-greeting" className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight mb-1">
              Hey {profile?.name?.split(" ")[0] || "builder"} 👋
            </h1>
            <p className="text-muted text-sm">Browse open opportunities, or post your own.</p>
          </div>
          <Link href="/opportunities/new" data-testid="cta-post-opportunity" className="btn-primary">
            + Post Opportunity
          </Link>
        </div>

        {profile && pct < 100 && (
          <Link
            href="/onboarding"
            data-testid="profile-completion-banner"
            className="block bg-gradient-to-r from-amber-50 to-teal-50 border border-amber-200 rounded-2xl p-4 mb-5 hover:border-amber-400 transition-colors"
          >
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex-1 min-w-[180px]">
                <div className="font-display font-bold text-sm">Complete your profile · {pct}%</div>
                <div className="text-xs text-muted mt-0.5">A complete profile helps you stand out and get better connections.</div>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-32 sm:w-40 h-2 bg-white rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-amber-500 to-teal-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                </div>
                <span className="text-xs font-bold text-amber-700">Complete →</span>
              </div>
            </div>
          </Link>
        )}

        <div className="card-base p-3 sm:p-4 mb-5">
          <div className="relative mb-3">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              data-testid="dashboard-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search opportunities by title or description…"
              className="input-field !pl-10"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {CATEGORIES.map((c) => (
              <button
                key={c.id || "all"}
                data-testid={`filter-${c.id || "all"}`}
                onClick={() => setCategory(c.id)}
                className={`shrink-0 px-3.5 py-2 rounded-full text-xs font-display font-semibold whitespace-nowrap transition-colors min-h-[44px] ${
                  category === c.id ? "bg-ink text-white" : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                }`}
              >
                {c.emoji} {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── Phase 2: personalised intelligence ─────────────────────────
            Additive. The opportunity feed below is untouched: same query, same
            ranking, same OpportunityCard. */}
        {/* Personalised suggestions.
            Two unavailable states, handled differently on purpose.

            NOT_DEPLOYED is our problem: our matching service is not connected in
            this environment. The user did nothing, can do nothing, and does not
            benefit from being told. The whole block is HIDDEN — an empty panel
            explaining our infrastructure is worse than no panel at all.

            NOT_COMPUTED is theirs to fix: we have not worked out their matches
            because we do not know their skills or district yet. That gets a
            friendly card with the one button that changes it. */}
        {intel && (intel.available || intel.reason === "NOT_COMPUTED") && (
          <div data-testid="dashboard-intelligence" className="mb-8">
            {!intel.available ? (
              <div
                data-testid="intelligence-unavailable"
                data-reason={intel.reason}
                className="rounded-2xl border border-dashed border-amber-200 bg-amber-50 p-5 mb-6"
              >
                <p className="font-display font-bold text-sm text-ink">
                  Tell us a little more and we&apos;ll suggest what fits you
                </p>
                <p className="text-xs text-muted mt-1.5 leading-relaxed max-w-xl">
                  Add the skills you have and the district you are in. We will use
                  them to suggest businesses you could start, courses worth taking
                  and government schemes you may qualify for.
                </p>
                <Link href="/onboarding" className="btn-primary text-sm mt-4 inline-flex">
                  Complete your profile →
                </Link>
              </div>
            ) : (
              <>
                <TrustPanel
                  verified={0}
                  total={intel.summary?.total_recommendations || 0}
                  className="mb-5"
                />
                <IntelligenceSummaryCard summary={intel.summary} />
                {RAILS.map((rail) => (
                  <RecommendationRail
                    key={rail.category}
                    testId={`rail-${rail.category}`}
                    title={rail.title}
                    subtitle={rail.subtitle}
                    category={rail.category}
                    items={rails[rail.category] || []}
                    status={
                      (intel.summary?.recommendations_by_category?.[rail.category] || {})
                        .status
                    }
                    note={
                      (intel.summary?.recommendations_by_category?.[rail.category] || {})
                        .note
                    }
                  />
                ))}
              </>
            )}
          </div>
        )}

        <LatestKnowledgeCard items={latest} />

        <h2 className="font-display font-extrabold text-lg text-ink mb-3">
          Open opportunities
        </h2>

        {loading ? (
          <FeedSkeleton count={6} />
        ) : items.length === 0 ? (
          <div data-testid="feed-empty" className="card-base !border-dashed !border-2 p-12 text-center">
            <div className="text-5xl mb-3">🌱</div>
            <h3 className="font-display font-bold text-lg mb-2">No opportunities yet</h3>
            <p className="text-muted text-sm mb-4">Be the first to post one for your community.</p>
            <Link href="/opportunities/new" className="btn-primary">Post the first opportunity →</Link>
          </div>
        ) : (
          <div data-testid="feed-list" className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((opp) => <OpportunityCard key={opp.id} opp={opp} isNearby={!!opp._nearby} />)}
          </div>
        )}
      </main>
    </div>
  );
}
