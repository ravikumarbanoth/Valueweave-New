// Static sitemap: every retained public page, at its canonical URL, and nothing
// else — no redirected legacy URL, no retired feature, no /admin.
//
// Built from the same data each route's generateStaticParams reads, and
// checked after the build (scripts/static/check-build.mjs): the sitemap must
// equal the set of prerendered public pages, and every URL in it must carry a
// canonical link to itself.

import { getCombinedArticles } from "@/lib/research";
import { DISTRICTS } from "@/lib/districts-data";
import staticDistricts from "@/data/districts.json";
import { getAllSegments } from "@/lib/radar-data";
import { IDEAS } from "@/lib/idea-library";
import { MARKETPLACE_DISTRICTS } from "@/lib/marketplace-data";
import { AUDIENCES } from "@/lib/audiences";
import { knowledgeIndex, URL_BY_TYPE, slugOf } from "@/lib/knowledge";
import { schemeSupportResources } from "@/lib/scheme-support-resources";
import { getKgEntities } from "@/lib/cms-static";
import { BASE_URL } from "@/lib/seo";

export const dynamic = "force-static";

const CORE_PAGES = [
  "/", "/research", "/ideas", "/districts", "/knowledge", "/schemes", "/skills", "/resources",
  "/readiness", "/discover", "/opportunity-radar", "/manufacturing", "/ai", "/about", "/privacy", "/terms",
];

export default async function sitemap() {
  const articles = await getCombinedArticles();
  const districtSlugs = new Set([...DISTRICTS.map((d) => d.slug), ...staticDistricts.map((d) => d.slug)]);
  const entities = (await knowledgeIndex())
    .map((e) => (URL_BY_TYPE[e.entity_type] && slugOf(e) ? `/knowledge/${URL_BY_TYPE[e.entity_type]}/${slugOf(e)}` : null))
    .filter(Boolean);
  const schemePages = [
    ...schemeSupportResources.map((r) => r.slug),
    ...(await getKgEntities("schemes")).map((r) => r.slug),
  ];

  const entry = (path, lastModified) => ({ url: `${BASE_URL}${path === "/" ? "" : path}`, ...(lastModified ? { lastModified } : {}) });
  const articleDate = (a) => {
    const d = a.updated_at || a.updatedAt || a.date || a.published_at || a.publishedAt;
    const t = d ? new Date(d) : null;
    return t && !Number.isNaN(t.getTime()) ? t.toISOString().slice(0, 10) : undefined;
  };

  return [
    ...CORE_PAGES.map((p) => entry(p)),
    ...articles.map((a) => entry(`/research/${a.slug}`, articleDate(a))),
    ...IDEAS.map((i) => entry(`/ideas/${i.slug}`)),
    ...[...districtSlugs].map((s) => entry(`/districts/${s}`)),
    ...MARKETPLACE_DISTRICTS.map((d) => entry(`/business-ideas/${d.slug}`)),
    ...getAllSegments().map((s) => entry(`/opportunity-radar/${s}`)),
    ...AUDIENCES.map((a) => entry(`/start/${a.slug}`)),
    ...schemePages.map((s) => entry(`/schemes/${s}`)),
    ...entities.map((p) => entry(p)),
  ];
}
