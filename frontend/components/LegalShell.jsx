"use client";
import SiteNavbar from "@/components/SiteNavbar";

export default function LegalShell({ title, children }) {
  return (
    <div className="min-h-screen bg-cream">
      <SiteNavbar />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight mb-6">{title}</h1>
        <div className="prose prose-stone max-w-none [&>p]:text-ink [&>p]:leading-relaxed [&>p]:mb-5 [&>p]:text-base">
          {children}
        </div>
      </main>
    </div>
  );
}
