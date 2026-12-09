"""Static tests for the interface text layer.

Phase 3 (static site), decision 4: the public site is English-only. The runtime
English/Telugu switch, the stored preference and the Telugu interface dictionary
were removed; these tests pin that contract. Article bodies keep their own
language (Telugu articles are marked lang="te")."""

import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"


def source(path):
    return path.read_text(encoding="utf-8")


class LanguageModuleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.language = source(FRONTEND / "lib" / "language.js")

    def test_the_interface_is_english_only(self):
        self.assertIn('export const DEFAULT_LANGUAGE = "en"', self.language)
        self.assertIn('export const SUPPORTED_LANGUAGES = ["en"]', self.language)
        self.assertNotIn("te: {", self.language, "the Telugu interface dictionary is gone")

    def test_no_stored_language_preference(self):
        self.assertNotIn("localStorage", self.language)
        self.assertIn("export function setLanguage() {}", self.language)

    def test_fallback_hierarchy_never_returns_raw_namespace_key(self):
        self.assertIn("TRANSLATION_DICTIONARY.en", self.language)
        self.assertIn("humanizeKey", self.language)
        self.assertNotIn("return english?.[key] || key", self.language,
                         "t() must never return a raw key with namespace prefix")

    def test_industrial_readiness_key_present(self):
        self.assertIn("'nav.industrial-readiness': 'Industrial Readiness'", self.language)

    def test_founder_identity_present_in_english(self):
        self.assertIn("'footer.founded_by': 'Founded by Ravi Kumar Banoth'", self.language)
        self.assertIn("'about.founder_name': 'Ravi Kumar Banoth'", self.language)
        self.assertIn("'about.founder_title': 'Founder, ValueWeave'", self.language)

    def test_no_telugu_interface_strings_remain(self):
        import re
        self.assertEqual(re.findall("[\u0C00-\u0C7F]+", self.language), [])

    def test_welcome_back_and_journey_keys_present_in_both_languages(self):
        for key in [
            'home.welcome_back',
            'home.welcome_context_prefix',
            'home.welcome_context_suffix',
            'home.change',
            'home.forget_me',
        ]:
            self.assertIn(f"'{key}':", self.language)

    def test_audience_and_goal_keys_present_in_both_languages(self):
        for key in [
            'audience.student',
            'audience.job-seeker',
            'audience.entrepreneur',
            'audience.farmer',
            'audience.skilled-worker',
            'audience.business-owner',
            'goal.looking_for_a_job',
            'goal.start_a_business',
            'goal.learn_a_skill',
            'goal.government_schemes',
            'goal.agriculture',
            'goal.ai_careers',
            'goal.manufacturing',
            'goal.my_district',
            'goal.explore_everything',
        ]:
            self.assertIn(f"'{key}':", self.language)

    def test_why_and_discover_sections_keys_present_in_both_languages(self):
        for key in [
            'home.why_chip',
            'home.why_title_1',
            'home.gap_1_title',
            'home.gap_2_title',
            'home.gap_3_title',
            'home.discover_chip',
            'home.discover_heading_1',
            'archetype.innovator',
            'archetype.leader',
            'archetype.builder',
            'archetype.influencer',
        ]:
            self.assertIn(f"'{key}':", self.language)

    def test_stats_and_steps_and_cta_keys_present_in_both_languages(self):
        for key in [
            'stats.who_is_here',
            'stats.visitors',
            'stats.assessments',
            'stats.opportunities',
            'stats.collaborators',
            'stats.districts',
            'step.step1_title',
            'step.step2_title',
            'step.step3_title',
            'step.step4_title',
            'step.step5_title',
            'milestone.day1_title',
            'milestone.week1_title',
            'milestone.week2_title',
            'milestone.month1_title',
            'milestone.month3_title',
            'home.ready_chip',
            'home.step_heading_1',
            'home.join_sparkle',
        ]:
            self.assertIn(f"'{key}':", self.language)

    def test_expanded_public_page_keys_present_in_both_languages(self):
        for key in [
            'explore.title',
            'explore.search_placeholder',
            'ideas.title',
            'ideas.badge',
            'collab.title',
            'collab.badge',
            'signin.welcome_back',
            'getstarted.chip',
            'onboarding.step_chip',
            'audience_start.start_with',
            'audience_start.not_quite_you',
            'search.could_not_find',
            'search.understood_as',
            'districts.intel_badge',
            'districts.hero_title',
        ]:
            self.assertIn(f"'{key}':", self.language)


class HomepageComponentLocalizationTests(unittest.TestCase):
    def test_no_component_offers_a_language_switch(self):
        """Decision 4: nothing on the public site switches the interface language."""
        import re
        offenders = []
        for path in [p for p in list((FRONTEND / "components").rglob("*.jsx")) + list((FRONTEND / "app").rglob("*.js*")) if p.is_file()]:
            rel = str(path.relative_to(FRONTEND))
            if rel.startswith("app/admin") or path.name in ("LanguageSelector.jsx", "FloatingLanguageSwitcher.jsx", "LanguageInitializer.jsx"):
                continue
            text = source(path)
            if re.search(r"<(LanguageSelector|FloatingLanguageSwitcher|LanguageInitializer)\b|setLanguage\(", text):
                offenders.append(rel)
        self.assertEqual(offenders, [])

    def test_public_pages_wire_use_language(self):
        # explore, get-started, signin and onboarding were retired in static
        # Phase 4 (redirects or the retired not-found page).
        pages = [
            "ideas/page.js",
        ]
        for p in pages:
            src = source(FRONTEND / "app" / p)
            self.assertIn("useLanguage", src, f"{p} must import or use useLanguage")

    def test_no_corrupted_double_question_marks_in_components(self):
        # Verify that emojis previously corrupted into "??" are intact and no JSX contains "??"
        import re
        for comp_file in (FRONTEND / "components").glob("*.jsx"):
            text = source(comp_file)
            # Find corrupted text like ">??", '"??', "'??", or "?? " inside JSX text
            corrupted = re.findall(r'>\s*\?\?|[\"\']\?\?[a-zA-Z0-9\s]', text)
            self.assertEqual(corrupted, [], f"{comp_file.name} contains corrupted ?? markers: {corrupted}")

    def test_landing_page_preserves_seo_and_test_contract(self):
        page_src = source(FRONTEND / "app" / "page.js")
        required_identifiers = [
            "heroHeading",
            "heroSubheading",
            "primaryCta",
            "secondaryCta",
            "tertiaryCta",
            "<HomeHeroSearch",
            "<HomeHowItWorks",
            "<HomeFeatureGrid",
            "<HomeFeaturedIdeas",
            "<HomeResearchArticles",
        ]
        for ident in required_identifiers:
            self.assertIn(ident, page_src, f"Landing page must retain identifier/component {ident}")
        # Removed from the homepage on purpose ("Who is here so far").
        self.assertNotIn("<HomepageStats", page_src)


class NavigationIntegrationTests(unittest.TestCase):
    def test_global_layout_has_no_language_switcher(self):
        layout_src = source(FRONTEND / "app" / "layout.js")
        self.assertNotIn("FloatingLanguageSwitcher", layout_src)
        self.assertNotIn("LanguageInitializer", layout_src)

    def test_navigation_menus_have_no_duplicate_selectors(self):
        navbar_src = source(FRONTEND / "components" / "AppNavbar.jsx")
        menu_src = source(FRONTEND / "components" / "MobileNavMenu.jsx")
        self.assertNotIn("<LanguageSelector", navbar_src)
        self.assertNotIn("<LanguageSelector", menu_src)

    def test_floating_switcher_has_toggles_and_testids(self):
        # Decision 4 (static Phase 3): no runtime language switch. Phase 4
        # removed the switcher components, which nothing rendered any more.
        for name in ("LanguageSelector.jsx", "FloatingLanguageSwitcher.jsx", "LanguageInitializer.jsx"):
            with self.subTest(component=name):
                self.assertFalse((FRONTEND / "components" / name).exists())

    def test_mobile_nav_uses_the_site_navigation(self):
        """Phase 3: one static English navigation list for every header."""
        menu_src = source(FRONTEND / "components" / "MobileNavMenu.jsx")
        self.assertIn('from "@/lib/site-nav"', menu_src)
        self.assertIn("{l.label}", menu_src)

    def test_search_keeps_query_navigation_unchanged(self):
        live_search = source(FRONTEND / "components" / "search" / "LiveSearch.jsx")
        self.assertIn("encodeURIComponent(q)", live_search)
        self.assertIn("const { t } = useLanguage()", live_search)
        self.assertNotIn("setQuery(t(", live_search)


class FounderAttributionIntegrationTests(unittest.TestCase):
    def test_footer_has_subtle_founder_attribution(self):
        footer_src = source(FRONTEND / "components" / "Footer.jsx")
        self.assertIn("Founded by Ravi Kumar Banoth", footer_src)
        self.assertIn('data-testid="footer-founder"', footer_src)

    def test_about_page_has_concise_founder_section(self):
        about_src = source(FRONTEND / "app" / "about" / "page.js")
        self.assertIn("Ravi Kumar Banoth", about_src)
        self.assertIn("Founder, ValueWeave", about_src)
        self.assertIn("ValueWeave was founded by Ravi Kumar Banoth", about_src)
        self.assertIn('data-testid="about-founder"', about_src)


if __name__ == "__main__":
    unittest.main()

