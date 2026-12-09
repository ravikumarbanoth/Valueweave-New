import ModuleShell from "@/components/platform/ModuleShell";
import AiSections from "./components/AiSections";
import { buildBaseMetadata, BASE_URL } from "@/lib/seo";

// Static: this page reads only the static content files (content/knowledge,
// content/cms, content/site), which change by commit and redeploy, so it is
// built once and not regenerated on request.

export const metadata = buildBaseMetadata({
  title: "AI Guidance | ValueWeave",
  description: "How ValueWeave suggests things to you today, and what AI guidance we plan to add for districts, manufacturing, readiness and growing a business.",
  alternates: { canonical: `${BASE_URL}/ai` },
});

export default function AiPage() {
  return (
    <ModuleShell
      badge="AI GUIDANCE"
      title="How ValueWeave guides you"
      // PX Phase 2: was "Reserved architecture for AI-first guidance". A student
      // does not know what reserved architecture is, and the sentence made a
      // page about honesty sound like a design document.
      description="We do not have an AI advisor yet. Today we match what we have researched against your skills and your district, and we always show you why."
    >
      <AiSections />
    </ModuleShell>
  );
}
