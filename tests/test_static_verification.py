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


class TermsTest(unittest.TestCase):
    def test_the_approved_terms_are_live(self):
        page = read("app/terms/page.js")
        self.assertIn("Last updated: 8 December 2026", page)
        self.assertIn("These terms are governed by the laws of India.", page)
        self.assertNotIn("[These terms", page)
        visible = page[page.index("export default function"):]  # the page, not the comment quoting the old terms
        for retired in ("other users", "suspend abusive accounts", "fraudulent opportunities"):
            self.assertNotIn(retired, visible)


class VercelProductionTest(unittest.TestCase):
    """Phase 7: main deploys on Vercel (valueweave-new-7f1t) as the public site."""

    def test_the_branch_guard_is_gone(self):
        self.assertFalse((FE / "vercel.json").exists())
        self.assertFalse((FE / "scripts" / "vercel-ignore-build.sh").exists())

    def test_vercel_builds_the_public_site_without_supabase(self):
        import json
        scripts = json.loads(read("package.json"))["scripts"]
        self.assertEqual(scripts["vercel-build"], "node scripts/static/vercel-build.mjs")
        src = read("scripts/static/vercel-build.mjs")
        self.assertIn('path.join(ROOT, "app", "admin")', src)
        self.assertIn('path.join(ROOT, "middleware.js")', src)
        self.assertIn('run("npm run build")', src)
        self.assertIn('process.env.VERCEL !== "1"', src, "must never delete admin outside Vercel's build container")

    def test_the_script_refuses_outside_vercel_and_leaves_admin_alone(self):
        import os
        import shutil
        import subprocess
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        env = {k: v for k, v in os.environ.items() if k not in ("VERCEL", "VW_DISPOSABLE_CHECKOUT") and "SUPABASE" not in k}
        r = subprocess.run([node, "scripts/static/vercel-build.mjs"], cwd=FE, capture_output=True, text=True, env=env, timeout=60)
        self.assertEqual(r.returncode, 1)
        self.assertIn("refusing", r.stderr)
        self.assertTrue((FE / "app" / "admin" / "layout.js").exists())
        self.assertTrue((FE / "middleware.js").exists())

    def test_workflows_after_the_merge(self):
        wf = ROOT / ".github" / "workflows"
        validate = (wf / "content-validate.yml").read_text(encoding="utf-8")
        self.assertIn("branches: [main]", validate)
        sync = (wf / "content-sync.yml").read_text(encoding="utf-8")
        self.assertNotIn("push:", sync, "the sync only ever runs by hand and opens a pull request")
        verify = (wf / "site-verify.yml").read_text(encoding="utf-8")
        self.assertIn("workflow_dispatch:", verify)
        self.assertIn("--admin 404", verify)
