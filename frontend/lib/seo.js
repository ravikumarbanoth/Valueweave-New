// ValueWeave — Reusable SEO and GEO utilities.

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://valueweave.in";

const ORG_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "ValueWeave",
  url: BASE_URL,
  logo: `${BASE_URL}/logo.png`,
  description:
    "ValueWeave is a Bharat-focused research platform for district intelligence, business ideas, MSMEs, skills, government schemes and local opportunities.",
  sameAs: [
    "https://www.youtube.com/@valueweave",
    "https://www.instagram.com/valueweave",
    "https://x.com/valueweave",
  ],
  address: { "@type": "PostalAddress", addressRegion: "Telangana", addressCountry: "IN" },
};

// ── Base metadata ──
// The default share image (public/og-image.png, 1200×630).
export const OG_IMAGE = { url: `${BASE_URL}/og-image.png`, width: 1200, height: 630, alt: "ValueWeave — Research. Learn. Build. Grow." };
const DEFAULT_DESCRIPTION =
  "Research local business ideas, MSMEs, skills and schemes, and explore district-level opportunities across Telangana and Andhra Pradesh.";

// Page metadata with the site defaults. A page's canonical URL is also its
// og:url, and its title and description are its Open Graph title and
// description unless the page gives its own (Next replaces, rather than merges,
// a parent's openGraph, so each page must carry the full set).
export function buildBaseMetadata(overrides = {}) {
  const { openGraph = {}, twitter = {}, ...rest } = overrides;
  const canonical = rest.alternates?.canonical;
  const title = typeof rest.title === "string" ? rest.title : undefined;
  const description = rest.description || DEFAULT_DESCRIPTION;
  return {
    metadataBase: new URL(BASE_URL),
    description,
    robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
    ...rest,
    openGraph: {
      siteName: "ValueWeave",
      type: "website",
      locale: "en_IN",
      ...(title ? { title } : {}),
      description,
      ...(canonical ? { url: canonical } : {}),
      images: [OG_IMAGE],
      ...openGraph,
    },
    twitter: {
      card: "summary_large_image",
      ...(title ? { title } : {}),
      description,
      images: [OG_IMAGE.url],
      ...twitter,
    },
  };
}

// ── Research article metadata ──
export function buildArticleMetadata(article) {
  const url = `${BASE_URL}/research/${article.slug}`;
  return buildBaseMetadata({
    title: article.metaTitle || article.title,
    description: article.metaDescription,
    alternates: { canonical: url },
    openGraph: {
      siteName: "ValueWeave",
      title: article.metaTitle || article.title,
      description: article.metaDescription,
      url,
      type: "article",
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
      tags: [article.sector, ...article.districtTags, ...article.stateTags],
    },
    twitter: {
      card: "summary_large_image",
      title: article.metaTitle || article.title,
      description: article.metaDescription,
    },
  });
}

// ── District page metadata ──
export function buildDistrictMetadata(district) {
  const title = `Business Opportunities in ${district.name}, ${district.state}`;
  const description = `Explore top business ideas, emerging sectors, government schemes, skills and research for ${district.name} district.`;
  const url = `${BASE_URL}/districts/${district.slug}`;
  return buildBaseMetadata({ title, description, alternates: { canonical: url } });
}

// ── JSON-LD generators ──
export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "ValueWeave",
    url: BASE_URL,
    description: ORG_JSON_LD.description,
    publisher: ORG_JSON_LD,
    potentialAction: {
      "@type": "SearchAction",
      // Site search is the knowledge explorer (/search never existed).
      target: `${BASE_URL}/knowledge?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

export function webApplicationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "ValueWeave",
    url: BASE_URL,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description: "Research, district intelligence, business ideas, MSMEs, skills and schemes on ValueWeave.",
    offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
    publisher: ORG_JSON_LD,
  };
}

export function speakableJsonLd({ url = BASE_URL, selectors = ["h1", "[data-speakable]"] } = {}) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    url,
    speakable: {
      "@type": "SpeakableSpecification",
      cssSelector: selectors,
    },
  };
}

export function articleJsonLd(article) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.metaDescription,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    author: { "@type": "Organization", name: article.author || "ValueWeave Research Team", url: BASE_URL },
    publisher: ORG_JSON_LD,
    url: `${BASE_URL}/research/${article.slug}`,
    keywords: [article.sector, ...article.districtTags, ...article.stateTags, ...(article.keywords || [])].join(", "),
    video: article.video?.youtubeUrl
      ? {
          "@type": "VideoObject",
          name: article.video.title || article.title,
          description: article.video.description || article.metaDescription,
          embedUrl: article.video.embedUrl,
          uploadDate: article.publishedAt,
        }
      : undefined,
  };
}

export function faqJsonLd(faqs) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: (faqs || []).map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
}

export function localBusinessJsonLd(district) {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: `ValueWeave — ${district.name}`,
    description: district.profileSummary,
    address: {
      "@type": "PostalAddress",
      addressLocality: district.name,
      addressRegion: district.state,
      addressCountry: "IN",
    },
    url: `${BASE_URL}/districts/${district.slug}`,
  };
}

export function businessIdeaJsonLd(idea, sector) {
  return {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: idea.title,
    description: idea.short_description,
    url: `${BASE_URL}/ideas/${idea.slug}`,
    about: sector?.label || idea.sector,
    keywords: (idea.tags || []).join(", "),
    audience: (idea.ideal_for || []).join(", "),
  };
}

export function breadcrumbJsonLd(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function organizationJsonLd() {
  return ORG_JSON_LD;
}

export function pageSummaryJsonLd({ url, title, summary, about, keywords = [] }) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    url,
    name: title,
    description: summary,
    about,
    keywords: Array.isArray(keywords) ? keywords.join(", ") : keywords,
  };
}

// ── Sitemap entry helper ──
export function sitemapEntry(path, opts = {}) {
  return {
    url: `${BASE_URL}${path}`,
    lastModified: opts.lastMod || new Date().toISOString(),
    changeFrequency: opts.changeFreq || "weekly",
    priority: opts.priority ?? 0.7,
  };
}

export { BASE_URL };
