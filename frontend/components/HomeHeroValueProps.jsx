"use client";

import Link from "next/link";
import { Shield, Smartphone, Sparkles } from "lucide-react";
import { useLanguage } from "@/lib/language";

export default function HomeHeroValueProps({ primaryCta, secondaryCta, tertiaryCta }) {
  const { t } = useLanguage();

  return (
    <>
      <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2 mt-10">
        <li className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-muted">
          <Shield size={14} className="text-teal-600" /> {t("home.google_auth", "Google-authenticated profiles")}
        </li>
        <li className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-muted">
          <Smartphone size={14} className="text-teal-600" /> {t("home.mobile_first", "Mobile-first")}
        </li>
        <li className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-muted">
          <Sparkles size={14} className="text-teal-600" /> {t("home.free_to_join", "Free to join")}
        </li>
      </ul>

      <div className="flex flex-wrap justify-center gap-3 mt-6" data-testid="hero-secondary-ctas">
        {/* Labels and destinations come from the static site settings
            (homepage.cta.*), and every destination is a static page. */}
        <Link href={primaryCta?.href || "/research"} data-testid="hero-cta-primary" className="btn-secondary text-sm">
          📚 {primaryCta?.label || "Explore Research"}
        </Link>
        <Link href={secondaryCta?.href || "/districts"} data-testid="hero-cta-secondary" className="btn-secondary text-sm">
          📍 {secondaryCta?.label || "Explore Districts"}
        </Link>
        <Link href={tertiaryCta?.href || "/discover"} data-testid="hero-cta-tertiary" className="btn-secondary text-sm">
          ⚡ {tertiaryCta?.label || "Take the Assessment"}
        </Link>
      </div>
    </>
  );
}
