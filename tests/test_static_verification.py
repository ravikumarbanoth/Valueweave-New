"""Static Phase 6: the verified public site keeps what the verification found.

Pins the approved privacy text (date, host-agnostic hosting wording), the SEO
fixes the end-to-end checks turned up (a logo that exists, a site-search target
that exists, unique titles), the slim research hub, and the guarantees of the
browser verification itself (Supabase blocked; a protection-bypass header only
ever sent to the site under test).
"""

import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FE = ROOT / "frontend"


def read(rel):
    return (FE / rel).read_text(encoding="utf-8")


class PrivacyPolicyTest(unittest.TestCase):
    def test_the_approved_text_is_live(self):
        page = read("app/privacy/page.js")
        self.assertIn("Last updated: 8 December 2026", page)
        self.assertIn("our cloud hosting provider", page)
        self.assertNotIn("[hosting provider", page)
        for retired in ("Google OAuth", "profile picture", "onboarding"):
            self.assertNotIn(retired, page)


class SeoFixesTest(unittest.TestCase):
    def test_the_organisation_logo_exists(self):
        self.assertIn("logo: `${BASE_URL}/logo.png`", read("lib/seo.js"))
        self.assertTrue((FE / "public" / "logo.png").exists())

    def test_site_search_points_at_the_knowledge_explorer(self):
        seo = read("lib/seo.js")
        self.assertIn("/knowledge?q={search_term_string}", seo)
        self.assertNotIn("/search?q=", seo)

    def test_entities_that_share_a_name_get_distinct_titles(self):
        self.assertIn("sameName > 1", read("app/knowledge/[type]/[slug]/page.js"))

    def test_the_build_checks_json_ld_and_titles(self):
        check = read("scripts/static/check-build.mjs")
        self.assertIn("JSON-LD links", check)
        self.assertIn("same title as", check)


class ResearchHubPayloadTest(unittest.TestCase):
    def test_the_hub_sends_cards_not_articles(self):
        page = read("app/research/page.js")
        self.assertIn(".map(toCard)", page)
        card = page[page.index("const toCard"):page.index("export default")]
        for heavy in ("content", "body", "faq", "mdx"):
            self.assertNotIn(f"{heavy}:", card)


class VerificationToolsTest(unittest.TestCase):
    def test_supabase_is_blocked_in_the_browser_checks(self):
        e2e = read("scripts/static/e2e.mjs")
        self.assertIn('route.abort("blockedbyclient")', e2e)
        self.assertIn("supabase", e2e)

    def test_a_bypass_header_never_leaves_the_site(self):
        e2e = read("scripts/static/e2e.mjs")
        self.assertNotIn("extraHTTPHeaders", e2e)
        self.assertIn("new URL(u).origin === ORIGIN) return route.continue({ headers", e2e)


if __name__ == "__main__":
    unittest.main(verbosity=2)
