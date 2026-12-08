import { BASE_URL } from "@/lib/seo";

// Static robots.txt. Everything public is crawlable; /admin is not, and is not
// in the sitemap. Retired feature URLs answer 404, so they need no rule.
export const dynamic = "force-static";

export default function robots() {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin"] }],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
