import { buildBaseMetadata, BASE_URL } from "@/lib/seo";

// /discover is a client page (the assessment), so its metadata lives here.
export const metadata = buildBaseMetadata({
  title: "Opportunity Assessment — find what fits you | ValueWeave",
  description:
    "Answer 24 quick questions about your skills, money, time and district, and get business ideas, skills and support that fit you. Free, no sign-up.",
  alternates: { canonical: `${BASE_URL}/discover` },
});

export default function DiscoverLayout({ children }) {
  return children;
}
