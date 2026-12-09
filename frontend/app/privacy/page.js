import { buildBaseMetadata, BASE_URL } from "@/lib/seo";
import LegalShell from "@/components/LegalShell";

// Approved 8 December 2026 (static Phase 6). Every statement here is checked
// against what the site does: no sign-in, profiles, analytics or tracking; one
// optional word in the browser (lib/journey.js, "Forget me" on the home page);
// a session-only announcement flag (components/AnnouncementBanner.jsx); search
// and the assessment run in the browser; YouTube embeds use youtube-nocookie
// with loading="lazy". Change the text and the facts together.
export const metadata = buildBaseMetadata({
  title: "Privacy — ValueWeave",
  description:
    "How ValueWeave handles information: no sign-in, no user profiles, no analytics or tracking. Search and the assessment run in your browser.",
  alternates: { canonical: `${BASE_URL}/privacy` },
});

const H2 = ({ children }) => <h2 className="font-display font-bold text-xl text-ink mt-8 mb-3">{children}</h2>;
const List = ({ children }) => <ul className="list-disc pl-6 text-ink leading-relaxed space-y-2 mb-5">{children}</ul>;

export default function PrivacyPage() {
  return (
    <LegalShell title="Privacy Policy">
      <p className="text-sm text-muted" data-testid="privacy-updated">Last updated: 8 December 2026</p>
      <p>
        ValueWeave is a free research website about business ideas, MSMEs, skills, government schemes and
        district opportunities in Telangana and Andhra Pradesh. You can read everything without creating an
        account.
      </p>

      <H2>What we do not collect</H2>
      <List>
        <li>There is no sign-in, registration or user account on this website, and we do not keep user profiles.</li>
        <li>We do not use analytics, advertising or tracking tools, and we do not set tracking cookies.</li>
        <li>We do not sell, rent or share personal information.</li>
      </List>

      <H2>Information kept on your own device</H2>
      <List>
        <li>
          <strong>&ldquo;Who are you?&rdquo;</strong> If you choose who you are on the home page (student, farmer,
          entrepreneur and so on), we keep that one word in your browser so we can put matching results nearer the
          top. It never leaves your browser, is not sent to us and is not linked to you. &ldquo;Forget me&rdquo; on
          the home page deletes it, as does clearing this site&rsquo;s data in your browser.
        </li>
        <li>
          <strong>Announcements.</strong> If you close an announcement, your browser remembers that until you close
          the tab.
        </li>
        <li>
          <strong>Search and the assessment.</strong> Search and the 24-question assessment run entirely in your
          browser. What you type and the answers you give are not sent to us or stored by us.
        </li>
      </List>

      <H2>Hosting and technical logs</H2>
      <p>
        Like every website, our cloud hosting provider may automatically record standard technical information when
        pages are delivered, such as your IP address, browser type, the page requested and the time. This is used to
        deliver the website and keep it secure, not to identify or profile visitors.
      </p>

      <H2>Content from other websites</H2>
      <p>
        Some pages show videos from YouTube, embedded in its privacy-enhanced mode (youtube-nocookie.com) and loaded
        when the player scrolls into view, or images hosted on other websites, and many link to official government
        and institution websites. When your browser loads that content or you follow a link, the other website
        receives standard technical information and its own privacy policy applies.
      </p>

      <H2>Contact details in our research</H2>
      <p>
        Our articles include official contact details of government offices, helplines and training centres, taken
        from public official sources. If you believe a contact detail should not appear, write to us and we will
        review it promptly.
      </p>

      <H2>When you email us</H2>
      <p>
        If you write to us, for example to request research on a topic, we receive your email address and message and
        use them only to reply. We do not add you to a mailing list or share your message.
      </p>

      <H2>Our editors&rsquo; tools</H2>
      <p>The only sign-in we operate is a private tool for our own editorial team. It is not part of this public website.</p>

      <H2>Changes</H2>
      <p>If this policy changes, we will update this page and the date above.</p>

      <H2>Contact</H2>
      <p>Questions about privacy: <a href="mailto:valueweave.team@gmail.com" className="text-amber-600 font-semibold">valueweave.team@gmail.com</a>.</p>
    </LegalShell>
  );
}
