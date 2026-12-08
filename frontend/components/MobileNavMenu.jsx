"use client";
import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { SITE_NAV, ASSESSMENT_CTA } from "@/lib/site-nav";

// The phone and tablet drawer: the same static navigation as the header, and
// the assessment call to action. No sign-in, no settings lookups.
export default function MobileNavMenu() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        data-testid="mobile-nav-toggle"
        className="min-[1152px]:hidden w-11 h-11 flex items-center justify-center rounded-2xl bg-amber-50 text-amber-600 hover:bg-amber-100 transition-colors min-h-[44px] min-w-[44px]"
      >
        {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
      </button>
      {open && (
        <div className="fixed inset-0 z-40 bg-ink/30 backdrop-blur-sm min-[1152px]:hidden" onClick={() => setOpen(false)} />
      )}
      <div className={`min-[1152px]:hidden fixed top-16 inset-x-0 z-50 bg-white border-b border-stone-200 shadow-xl transition-all duration-200 ${open ? "opacity-100 pointer-events-auto translate-y-0" : "opacity-0 pointer-events-none -translate-y-2"}`}>
        <nav className="px-4 py-3 flex flex-col gap-0.5 max-h-[calc(100vh-5rem)] overflow-y-auto" aria-label="Site">
          {SITE_NAV.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="flex items-center px-3 py-3 rounded-xl text-sm font-display font-semibold text-ink hover:bg-amber-50 hover:text-amber-700 transition-colors min-h-[44px]">
              {l.label}
            </Link>
          ))}
          <div className="border-t border-stone-100 my-2" />
          <Link href={ASSESSMENT_CTA.href} onClick={() => setOpen(false)} data-testid="mobile-nav-cta" className="btn-primary w-full justify-center text-sm">
            {ASSESSMENT_CTA.label} →
          </Link>
        </nav>
      </div>
    </>
  );
}
