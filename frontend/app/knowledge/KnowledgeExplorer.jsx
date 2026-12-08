"use client";
// The knowledge explorer in the browser (Phase 3, static site).
//
// The page used to render on the server for every ?type, ?q and ?page. It is
// now one prerendered page: the category index is in the HTML, and this
// component reads the query string and renders the same three views the
// server did, over /search-index.json:
//   ?q=…            grouped search with guidance  (lib/search/core.js, the code
//                    the server ran: searchGroupedIn, guidanceIn)
//   ?type=…&page=…  one type, 24 per page, highest confidence first, then name
//                    (the order lib/knowledge.js listEntities used, which
//                    matches Postgres for every type)
//   nothing          the category index (also the prerendered fallback)

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { hrefFor, TYPE_BY_URL } from "@/lib/knowledge-shared";
import { buildIndex, searchGroupedIn, guidanceIn } from "@/lib/search/core";
import { loadRawIndex } from "@/lib/search/browser";
import { resolveQuery, describeResolution } from "@/lib/search-vocabulary";
import { analyzeSearchQuery } from "@/lib/search/intelligence";
import SourceBadge from "@/components/knowledge/SourceBadge";
import ConfidenceBadge from "@/components/knowledge/ConfidenceBadge";
import KnowledgePagination from "@/components/knowledge/KnowledgePagination";
import KnowledgeEmptyState from "@/components/knowledge/KnowledgeEmptyState";
import TrustPanel from "@/components/knowledge/TrustPanel";
import GroupedResults from "@/components/search/GroupedResults";
import NoResultsGuide from "@/components/search/NoResultsGuide";
import { PAGE_SIZE, THIN_RESULTS, BROWSE_LABEL, ExplorerHeader, SearchBar, TypeIndex } from "./explorer-shared";

// DESC NULLS FIRST, as Postgres and lib/knowledge.js order it; ties by name.
const desc = (a, b) => {
  const x = a.confidence_score, y = b.confidence_score;
  if (x == null && y == null) return 0;
  if (x == null) return -1;
  if (y == null) return 1;
  return y - x;
};
const byName = (a, b) => String(a.canonical_name || "").localeCompare(String(b.canonical_name || ""), "en");

export default function KnowledgeExplorer({ counts }) {
  const params = useSearchParams();
  const urlType = params.get("type") || "";
  const entityType = TYPE_BY_URL[urlType] || "";
  const q = (params.get("q") || "").slice(0, 80);
  const searching = q.trim().length >= 2;
  const page = Math.max(1, parseInt(params.get("page") || "1", 10) || 1);
  const needsData = searching || !!entityType;

  const [raw, setRaw] = useState(null);
  useEffect(() => {
    if (!needsData || raw) return;
    let live = true;
    loadRawIndex().then((d) => { if (live) setRaw(d); });
    return () => { live = false; };
  }, [needsData, raw]);

  return (
    <>
      <ExplorerHeader q={q} entityType={entityType} searching={searching} />
      <SearchBar q={q} urlType={urlType} searching={searching} />
      {searching ? (
        raw?.knowledge?.length ? <SearchResults raw={raw} q={q} entityType={entityType} /> : <Pending raw={raw} />
      ) : entityType ? (
        raw?.knowledge?.length ? <BrowseType raw={raw} entityType={entityType} urlType={urlType} page={page} /> : <Pending raw={raw} />
      ) : (
        <TypeIndex counts={counts} />
      )}
    </>
  );
}

// While the index loads, or if it could not load.
function Pending({ raw }) {
  if (raw && !raw.knowledge?.length) return <KnowledgeEmptyState reason="SCHEMA_UNREACHABLE" entityLabel="knowledge" />;
  return <p className="text-sm text-muted" data-testid="explorer-loading">Loading…</p>;
}

function SearchResults({ raw, q, entityType }) {
  const index = useMemo(() => buildIndex(raw), [raw]);
  const scopeLabel = entityType ? BROWSE_LABEL(entityType).toLowerCase() : "";
  const { rows, groups } = searchGroupedIn(index, q, { limit: 60, perGroup: 8 });
  const visible = entityType ? rows.filter((r) => r.entity_type === entityType) : rows;
  const analysis = analyzeSearchQuery(q, groups);

  if (visible.length === 0) {
    const help = guidanceIn(index, q);
    return (
      <div className="flex flex-col gap-4">
        <NoResultsGuide guidance={help} query={q} scopeLabel={scopeLabel} />
        {entityType && rows.length > 0 && (
          <Link href={`/knowledge?q=${encodeURIComponent(q)}`}
                data-testid="search-drop-filter"
                className="text-sm font-display font-bold text-amber-700 hover:text-amber-600 w-fit">
            {rows.length} {rows.length === 1 ? "result" : "results"} outside {scopeLabel} — search everything →
          </Link>
        )}
      </div>
    );
  }

  const shown = entityType
    ? [{ id: entityType, label: BROWSE_LABEL(entityType), total: visible.length,
         items: visible.slice(0, 24), best: visible[0]._score }]
    : groups;
  const thin = visible.length < THIN_RESULTS;
  const help = thin ? guidanceIn(index, q, { exclude: visible.map((r) => r.global_entity_id) }) : null;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/knowledge" className="text-[12px] text-muted hover:text-ink w-fit">
        ← All knowledge
      </Link>
      <GroupedResults
        groups={shown}
        total={visible.length}
        query={q}
        resolved={describeResolution(resolveQuery(q))}
        analysis={analysis}
      />
      {help && (
        <div className="border-t border-stone-200 pt-6" data-testid="thin-results">
          <p className="text-sm text-muted mb-4">
            That is all we have researched on this so far. Here is what is nearby.
          </p>
          <NoResultsGuide guidance={help} query={q} scopeLabel={scopeLabel} mode="thin" />
        </div>
      )}
    </div>
  );
}

function BrowseType({ raw, entityType, urlType, page }) {
  const review = useMemo(() => new Set(raw.needs_review || []), [raw]);
  const all = useMemo(
    () => raw.knowledge.filter((e) => e.entity_type === entityType).slice().sort((a, b) => desc(a, b) || byName(a, b)),
    [raw, entityType]
  );
  const total = all.length;
  const from = (page - 1) * PAGE_SIZE;
  const rows = all.slice(from, from + PAGE_SIZE);

  if (rows.length === 0) {
    return (
      <>
        <Link href="/knowledge" className="text-[12px] text-muted hover:text-ink w-fit">
          ← All knowledge
        </Link>
        <KnowledgeEmptyState reason="NO_MATCH" entityLabel={BROWSE_LABEL(entityType).toLowerCase()} />
      </>
    );
  }
  const unverified = rows.filter((r) => review.has(r.global_entity_id)).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <Link href="/knowledge" className="text-[12px] text-muted hover:text-ink">← All knowledge</Link>
        <p className="text-[12px] text-muted" data-testid="browse-count">
          {total} {total === 1 ? "result" : "results"}
        </p>
      </div>
      <TrustPanel hasUnverified={unverified > 0} />
      <ul data-testid="browse-list" className="grid gap-3 sm:grid-cols-2">
        {rows.map((e) => (
          <li key={e.global_entity_id}>
            <Link href={hrefFor(e)} data-testid="browse-item"
                  className="card-base p-4 flex flex-col gap-2 h-full hover:border-stone-300 transition-colors">
              <div className="flex items-start justify-between gap-2">
                <span className="font-display font-bold text-ink text-[15px] leading-snug">
                  {e.canonical_name}
                </span>
                <ConfidenceBadge confidence={e.confidence_score} />
              </div>
              <SourceBadge sourcePackage={e.source_package} className="w-fit" />
            </Link>
          </li>
        ))}
      </ul>
      <KnowledgePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        hrefFor={(p) => `/knowledge?type=${urlType}&page=${p}`}
      />
    </div>
  );
}
