"""Static Phase 5: the admin is private and publishing goes through Git.

These pin the contracts the CI workflows rely on: the public site cannot reach
Supabase or admin code, the static export leaves the admin out, the admin has
its own sign-in that cannot be spoofed past the is_admin check, the content
sync is read-only with the anon key, and any unreviewed contact detail or
secret in content fails before it can reach main.
"""

import json
import os
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FE = ROOT / "frontend"
NODE = shutil.which("node")


def read(rel):
    return (FE / rel).read_text(encoding="utf-8")


def node(*args, env=None):
    return subprocess.run([NODE, "--no-warnings", *args], cwd=FE, capture_output=True, text=True,
                          env={**os.environ, **(env or {})}, timeout=120)


@unittest.skipUnless(NODE, "node is not installed")
class SeparationTest(unittest.TestCase):
    def test_no_public_route_reaches_supabase_or_admin_code(self):
        r = node("scripts/static/check-separation.mjs")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_the_check_runs_before_every_build(self):
        build = json.loads(read("package.json"))["scripts"]["build"]
        self.assertLess(build.index("check-separation.mjs"), build.index("next build"))
        self.assertLess(build.index("contacts.mjs"), build.index("next build"))

    def test_public_pages_use_the_pure_modules(self):
        self.assertIn('from "@/lib/marketplace-data"', read("app/business-ideas/[district]/page.js"))
        self.assertIn('from "@/lib/marketplace-data"', read("app/sitemap.js"))
        self.assertIn('from "@/lib/research-normalize"', read("lib/research.js"))
        for rel in ("lib/marketplace-data.js", "lib/research-normalize.js"):
            self.assertNotIn("@supabase", read(rel), rel)

    def test_the_export_leaves_out_the_admin_and_its_middleware(self):
        src = read("scripts/static/export-build.mjs")
        self.assertIn('"middleware.js"', src)
        self.assertIn('path.join("app", "admin")', src)
        check = read("scripts/static/check-export.mjs")
        self.assertIn("GoTrueClient", check)
        self.assertIn("--sentinel", check)


class AdminSignInTest(unittest.TestCase):
    def test_the_admin_has_its_own_sign_in_and_callback(self):
        self.assertTrue((FE / "app/admin/sign-in/page.js").exists())
        self.assertTrue((FE / "app/admin/auth/callback/route.js").exists())
        mw = read("middleware.js")
        self.assertIn('url.pathname = "/admin/sign-in"', mw)
        self.assertIn('matcher: ["/admin/:path*"]', mw)

    def test_the_open_path_header_is_always_overwritten(self):
        """A visitor sending x-admin-path must not skip the is_admin check."""
        mw = read("middleware.js")
        self.assertIn('headers.set("x-admin-path", request.nextUrl.pathname)', mw)
        self.assertNotIn("NextResponse.next({ request })", mw, "every response must carry the overwritten header")
        layout = read("app/admin/layout.js")
        self.assertIn('headers().get("x-admin-path")', layout)
        self.assertIn('redirect("/admin/sign-in")', layout)
        self.assertIn("isAdmin", layout)

    def test_sign_in_only_returns_to_admin_pages(self):
        for rel in ("app/admin/sign-in/page.js", "app/admin/auth/callback/route.js"):
            self.assertIn(r"/^\/admin(\/[\w\-/]*)?$/", read(rel), rel)


@unittest.skipUnless(NODE, "node is not installed")
class PublishingTest(unittest.TestCase):
    def test_the_sync_refuses_a_service_role_key(self):
        r = node("scripts/content/sync.mjs", "--check", env={
            "NEXT_PUBLIC_SUPABASE_URL": "https://abcdefghijklmnopqrst.supabase.co",
            "NEXT_PUBLIC_SUPABASE_ANON_KEY": "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.x",
        })
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('role "service_role", expected "anon"', r.stdout + r.stderr)

    def test_the_sync_needs_credentials(self):
        env = {k: v for k, v in os.environ.items() if "SUPABASE" not in k}
        r = subprocess.run([NODE, "scripts/content/sync.mjs", "--check"], cwd=FE, capture_output=True, text=True, env=env, timeout=60)
        self.assertEqual(r.returncode, 2)

    def test_every_contact_detail_in_content_is_reviewed(self):
        r = node("scripts/static/contacts.mjs")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_unpublished_articles_are_removed_but_native_files_never(self):
        src = read("scripts/content/sync.mjs")
        self.assertIn('startsWith("---json\\n")', src)
        self.assertIn("report.research.removed", src)

    def test_the_workflows_validate_pull_requests_and_open_one_for_syncs(self):
        validate = (ROOT / ".github/workflows/content-validate.yml").read_text(encoding="utf-8")
        self.assertIn("pull_request:", validate)
        self.assertIn("npm run build", validate)
        self.assertIn("--sentinel", validate)
        sync = (ROOT / ".github/workflows/content-sync.yml").read_text(encoding="utf-8")
        self.assertIn("workflow_dispatch:", sync)
        self.assertIn("/pulls", sync)
        self.assertIn("env -u NEXT_PUBLIC_SUPABASE_URL -u NEXT_PUBLIC_SUPABASE_ANON_KEY npm run build", sync)


if __name__ == "__main__":
    unittest.main(verbosity=2)
