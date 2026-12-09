"""Shared facts about the static public site (Phases 2-4), for the tests.

Phase 4 retired the account and community features and consolidated duplicate
routes. Tests that used to pin a property of a retired page now pin the
retirement itself: the route file is gone, and its URL is either a permanent
redirect in the approved table or a retired pattern served by the static
not-found page (HTTP 404). See content/redirects/redirects.json.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FE = ROOT / "frontend"
APP = FE / "app"
TABLE = json.loads((FE / "content" / "redirects" / "redirects.json").read_text(encoding="utf-8"))
REDIRECTS = {r["from"]: r["to"] for r in TABLE["redirects"]}
RETIRED = {r["pattern"] for r in TABLE["retired"]}


def assert_retired(test, route_dir, url):
    """The route's page file is gone and its URL redirects or is retired."""
    test.assertFalse((APP / route_dir).exists(), f"app/{route_dir} should have been retired")
    test.assertTrue(url in REDIRECTS or url in RETIRED,
                    f"{url} is neither a redirect nor a retired pattern")


def assert_removed(test, *paths):
    """A component or file retired with the features that used it."""
    for p in paths:
        test.assertFalse((FE / p).exists(), f"{p} should have been removed with its feature")
