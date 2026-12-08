"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import MobileNavMenu from "@/components/MobileNavMenu";
import HeaderActions from "@/components/HeaderActions";
import { SITE_NAV, ASSESSMENT_CTA } from "@/lib/site-nav";

// The public site's header (Phase 3). Static: no sign-in, no account menu, no
// notifications, no database lookups. Brand, the seven sections, search (in
// HeaderActions, ranked in the browser) and the assessment button.
//
// `fixed` is the homepage's floating header; every other page uses `sticky`.
// The three-column grid below md (drawer · brand · actions) and the single row
// from md are the layout AppNavbar and HomeNavClient already used, so the brand
// does not move between pages. The admin keeps AppNavbar.
export default function SiteNavbar({ variant = "sticky" }) {
  const pathname = usePathname() || "/";
  const isActive = (href) => pathname === href || pathname.startsWith(`${href}/`);
  const position = variant === "fixed"
    ? "fixed top-0 inset-x-0 z-50 bg-cream/85 border-stone-200/60"
    : "sticky top-0 z-40 bg-cream/90 border-stone-200";

  return (
    <nav className={`${position} backdrop-blur-md border-b`} data-testid="site-navbar" aria-label="Main">
      <div className="max-w-6xl mx-auto h-16 px-3 sm:px-4 lg:px-6
                      grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2
                      md:flex md:gap-3">
        <div className="flex items-center shrink-0 min-[1152px]:hidden">
          <MobileNavMenu />
        </div>
        <Link
          href="/"
          data-testid="site-nav-logo"
          className="flex items-center gap-2.5 min-w-0 min-h-[44px] justify-self-center md:justify-self-start md:shrink-0"
        >
          <div className="w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br from-amber-500 to-yellow-400 flex items-center justify-center shadow-md shadow-amber-500/30">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3L4 7.5V16.5L12 21L20 16.5V7.5L12 3Z" stroke="#fff" strokeWidth="2" strokeLinejoin="round"/><path d="M4 7.5L12 12M12 12L20 7.5M12 12V21" stroke="#fff" strokeWidth="2" strokeLinecap="round"/></svg>
          </div>
          <span className="truncate font-display font-extrabold text-lg tracking-tight">Value<span className="text-amber-500">Weave</span></span>
        </Link>
        <div className="hidden min-[1152px]:flex items-center gap-0.5">
          {SITE_NAV.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isActive(l.href) ? "page" : undefined}
              className={`text-xs font-display font-semibold px-2 py-2 rounded-lg whitespace-nowrap transition-colors ${
                isActive(l.href) ? "bg-amber-100 text-amber-700" : "text-muted hover:text-ink hover:bg-stone-100"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 justify-self-end md:ml-auto">
          <HeaderActions />
          <Link href={ASSESSMENT_CTA.href} data-testid="site-nav-cta" className="btn-primary !py-2 !px-4 text-sm hidden min-[1152px]:inline-flex whitespace-nowrap">
            {ASSESSMENT_CTA.label}
          </Link>
        </div>
      </div>
    </nav>
  );
}
