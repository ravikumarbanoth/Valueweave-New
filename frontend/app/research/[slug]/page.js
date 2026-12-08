import { districtHref } from "@/lib/districts-data";
import { notFound } from "next/navigation";
import { compileMDX } from "next-mdx-remote/rsc";
import remarkGfm from "remark-gfm";
import { marked } from "marked";
import { getCombinedArticles, getCombinedArticleBySlug } from "@/lib/research";
import { buildArticleMetadata, articleJsonLd, faqJsonLd, breadcrumbJsonLd, BASE_URL } from "@/lib/seo";
import { getArticleRelatedLinks } from "@/lib/internal-links";
import { ArticleTemplate } from "@/components/research/ArticleTemplate";
import { mdxComponents } from "@/components/research/MDXContent";
import SiteNavbar from "@/components/SiteNavbar";

// Every published article is a file in content/research, so every article page
// is built ahead of time. A slug that is not a published file is a 404, never
// a render on request.
export const dynamicParams = false;

export async function generateStaticParams() {
  return (await getCombinedArticles()).map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }) {
  const article = await getCombinedArticleBySlug(params.slug);
  if (!article) return {};
  return buildArticleMetadata(article);
}

// Each article declares how it renders. Articles migrated from the database
// whose text is not valid MDX (e.g. "<₹" or a stray "{") were shown as plain
// Markdown by the old try/catch; the migration recorded that per article as
// render: "markdown", so they look exactly as before. Everything else is MDX,
// and an MDX error now fails the build instead of silently degrading a page.
async function renderBody(article) {
  if (article.render === "markdown") {
    const html = marked.parse(article.content || "");
    return <div className="md-preview" dangerouslySetInnerHTML={{ __html: html }} />;
  }
  const { content } = await compileMDX({
    source: article.content,
    components: mdxComponents,
    options: { mdxOptions: { remarkPlugins: [remarkGfm] } },
  });
  return content;
}

export default async function ResearchArticlePage({ params }) {
  const article = await getCombinedArticleBySlug(params.slug);
  if (!article) notFound();

  const allArticles = await getCombinedArticles();
  const relatedLinks = getArticleRelatedLinks(article);
  const relatedArticles = allArticles
    .filter((a) => a.category === article.category || article.relatedIdeas.includes(a.slug))
    .filter((a) => a.slug !== article.slug)
    .slice(0, 3);

  const breadcrumbs = [
    { name: "Home", url: BASE_URL },
    { name: "Research", url: `${BASE_URL}/research` },
    { name: article.title, url: `${BASE_URL}/research/${article.slug}` },
  ];

  const mdx = await renderBody(article);
  const { content, ...meta } = article;
  // Mostly Telugu text (by letters) is marked lang="te"; English-with-a-few-
  // Telugu-words stays English.
  const telugu = (content.match(/[\u0C00-\u0C7F]/g) || []).length;
  const latin = (content.match(/[A-Za-z]/g) || []).length;
  // District chips link only to district pages that exist ("general" or a
  // state name stays plain text).
  const districtLinks = (meta.districtTags || []).map((d) => ({ label: d, href: districtHref(d) }));
  const articleMeta = { ...meta, districtLinks, bodyLanguage: telugu > 0.3 * (telugu + latin) ? "te" : "en" };

  const jsonLd = [articleJsonLd(article), breadcrumbJsonLd(breadcrumbs)];
  if (article.faq.length > 0) jsonLd.push(faqJsonLd(article.faq));

  return (
    <div className="min-h-screen bg-cream font-body">
      <SiteNavbar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ArticleTemplate
        article={articleMeta}
        relatedLinks={relatedLinks}
        relatedArticles={relatedArticles}
        mdx={mdx}
      />
    </div>
  );
}
