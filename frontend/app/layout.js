import "./globals.css";
import { Plus_Jakarta_Sans, Inter } from "next/font/google";
import Footer from "@/components/Footer";
import AnnouncementBanner from "@/components/AnnouncementBanner";
import ThemeStyle from "@/components/ThemeStyle";
import { organizationJsonLd } from "@/lib/seo";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});
const inter = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

export const metadata = {
  metadataBase: new URL("https://valueweave.in"),
  title: "ValueWeave — Research. Learn. Build. Grow.",
  description:
    "Research intelligence, district opportunities, MSME guidance, skills and emerging industries for every district in Telangana and Andhra Pradesh.",
  openGraph: {
    title: "ValueWeave — Research. Learn. Build. Grow.",
    description: "Research intelligence, district opportunities, MSMEs, skills and emerging industries across Telangana and Andhra Pradesh.",
    url: "https://valueweave.in",
    siteName: "ValueWeave",
    locale: "en_IN",
    type: "website",
    images: [{ url: "https://valueweave.in/og-image.png", width: 1200, height: 630, alt: "ValueWeave — Research. Learn. Build. Grow." }],
  },
  twitter: { card: "summary_large_image", title: "ValueWeave", description: "Research. Learn. Build. Grow.", images: ["https://valueweave.in/og-image.png"] },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${inter.variable}`}>
      <body className="font-body antialiased">
        <ThemeStyle />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd()) }}
        />
        <AnnouncementBanner />
        {children}
        <Footer />
      </body>
    </html>
  );
}
