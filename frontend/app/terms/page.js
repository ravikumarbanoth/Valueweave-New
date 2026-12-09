import Link from "next/link";
import { buildBaseMetadata, BASE_URL } from "@/lib/seo";
import LegalShell from "@/components/LegalShell";

// Approved 8 December 2026 (static Phase 7). Replaces the terms of the
// retired collaboration platform (accounts, "other users", posted
// opportunities). Section 3's statements are facts about the site: it is
// independent, processes no applications and charges no fees.
export const metadata = buildBaseMetadata({
  title: "Terms — ValueWeave",
  description:
    "Terms of use for ValueWeave: general information, not advice; how you may use our research; links to official websites; governed by the laws of India.",
  alternates: { canonical: `${BASE_URL}/terms` },
});

const H2 = ({ children }) => <h2 className="font-display font-bold text-xl text-ink mt-8 mb-3">{children}</h2>;

export default function TermsPage() {
  return (
    <LegalShell title="Terms of Use">
      <p className="text-sm text-muted" data-testid="terms-updated">Last updated: 8 December 2026</p>
      <p>
        ValueWeave is a free research website about business ideas, MSMEs, skills, government schemes and district
        opportunities in Telangana and Andhra Pradesh. By using this website you agree to these terms. Please also read
        our <Link href="/privacy" className="text-amber-600 font-semibold">Privacy Policy</Link>.
      </p>

      <H2>1. Information, not advice</H2>
      <p>
        Everything on ValueWeave is general information for learning and planning. It is not financial, investment,
        legal, tax or career advice. Scheme rules, eligibility, subsidies, interest rates, costs and earnings change and
        vary by person and place. Before you apply for a scheme, take a loan, invest money or make a career decision,
        confirm the details with the official authority, your bank or a qualified adviser. The assessment&rsquo;s results
        are suggestions to explore, not guarantees.
      </p>

      <H2>2. Accuracy</H2>
      <p>
        We research from official and public sources and mark information that has not yet been checked against an
        official source. Even so, content can contain mistakes or go out of date. We provide it as it is, without any
        promise that it is complete, accurate or current. If you spot an error, write to us and we will look into it.
      </p>

      <H2>3. Other websites and official contacts</H2>
      <p>
        We link to government, institution and other websites, and publish the official contact details those bodies make
        public. We do not control those websites and are not responsible for their content or services. ValueWeave is
        independent: it is not a government body, does not process applications, and never charges a fee to apply for
        any scheme. Be careful of anyone who asks you for money in ValueWeave&rsquo;s name.
      </p>

      <H2>4. Using our content</H2>
      <p>
        You are welcome to read, share links to, and quote short parts of our content with a credit to ValueWeave and a
        link to the page. Please do not copy or republish whole articles or large parts of the website, present our
        content as your own, or collect it automatically in a way that slows the website down for others.
      </p>

      <H2>5. Using the website fairly</H2>
      <p>
        Do not try to disrupt, overload or break into the website, or to reach parts of it that are not public, such as
        our editors&rsquo; tools.
      </p>

      <H2>6. Responsibility</H2>
      <p>
        To the fullest extent the law allows, ValueWeave is not responsible for any loss or damage that comes from using,
        or relying on, the information on this website. Decisions you make are your own.
      </p>

      <H2>7. Changes</H2>
      <p>
        We may update these terms. The date above shows the latest version, and continuing to use the website means you
        accept it.
      </p>

      <H2>8. Law</H2>
      <p>These terms are governed by the laws of India.</p>

      <H2>9. Contact</H2>
      <p>
        Questions about these terms: <a href="mailto:valueweave.team@gmail.com" className="text-amber-600 font-semibold">valueweave.team@gmail.com</a>.
      </p>
    </LegalShell>
  );
}
