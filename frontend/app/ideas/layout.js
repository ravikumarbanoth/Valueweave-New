import { buildBaseMetadata, BASE_URL } from "@/lib/seo";

export const metadata = buildBaseMetadata({
  title: "Idea Library — ValueWeave",
  description:
    "122 practical, Bharat-grounded business ideas with investment ranges, skills needed and district fit — find what to build in your district.",
  alternates: { canonical: `${BASE_URL}/ideas` },
});

export default function IdeasLayout({ children }) {
  return children;
}
