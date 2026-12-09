import Link from "next/link";
import SiteNavbar from "@/components/SiteNavbar";
import RetiredNotice from "@/components/RetiredNotice";
import redirectTable from "@/content/redirects/redirects.json";

// The static 404 page, and the "Feature retired" page: the retired account and
// community features have no route, so their URLs land here with HTTP 404 on
// any host (Vercel, or a static export's 404.html). No middleware.

export const metadata = {
  title: "Page not found | ValueWeave",
  robots: { index: false, follow: true },
};

const NEXT = [
  { href: "/research", label: "Read the research" },
  { href: "/ideas", label: "Browse business ideas" },
  { href: "/discover", label: "Take the assessment" },
  { href: "/knowledge", label: "Search the knowledge base" },
];

export default function NotFound() {
  return (
    <div className="min-h-screen bg-cream font-body">
      <SiteNavbar />
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-16" data-testid="not-found">
        <RetiredNotice patterns={redirectTable.retired.map((r) => r.pattern)} />
        <p className="text-muted leading-relaxed mb-4">
          The link may be old, or the page may have moved. Older links to districts, schemes, skills and
          the knowledge base now take you to their new pages.
        </p>
        <p className="text-muted leading-relaxed mb-8">
          ValueWeave is now a free research site with nothing to sign up for. Sign-in, profiles,
          dashboards, connections, notifications, the collaborator marketplace, posted opportunities and
          questions &amp; answers have been retired.
        </p>
        <ul className="grid sm:grid-cols-2 gap-3">
          {NEXT.map((n) => (
            <li key={n.href}>
              <Link href={n.href} className="block rounded-xl border border-ink/10 bg-white px-4 py-3 font-semibold text-ink hover:border-amber-500">
                {n.label} →
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
