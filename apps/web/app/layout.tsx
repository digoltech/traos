import type { Metadata } from "next";
import {
  Inter,
  Manrope,
  Space_Grotesk,
  Fraunces,
  IBM_Plex_Mono,
  Noto_Sans_Devanagari,
  Noto_Sans_Gujarati,
} from "next/font/google";
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});
const manrope = Manrope({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-manrope",
});
const displayFont = Space_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
});
const fraunces = Fraunces({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-fraunces",
});
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  preload: false,
  variable: "--font-mono",
});
const hindi = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  display: "swap",
  preload: false,
  variable: "--font-hindi",
});
const gujarati = Noto_Sans_Gujarati({
  subsets: ["gujarati"],
  display: "swap",
  preload: false,
  variable: "--font-gujarati",
});
import "../src/index.css";
import { LocaleProvider } from "../src/i18n/LocaleProvider";
import { AppearanceSettings } from "../src/ui/AppearanceSettings";
import { PublicSiteFrame } from "../src/ui/PublicSiteFrame";
import { getLocale } from "../src/i18n/server";
import { indexingEnabled, siteDescription, siteOrigin } from "../src/lib/seo";
import { LaunchAnalytics } from "../src/lib/launch-analytics";

export const metadata: Metadata = {
  metadataBase: siteOrigin,
  title: {
    default: "Bus Booking & Travel Agency Software | Traos by DigolTech",
    template: "%s | Traos by DigolTech",
  },
  description: siteDescription,
  robots: { index: indexingEnabled, follow: true },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION,
    other: process.env.BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION }
      : undefined,
  },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      className={`${inter.variable} ${manrope.variable} ${displayFont.variable} ${fraunces.variable} ${mono.variable} ${hindi.variable} ${gujarati.variable}`}
    >
      <body>
        <LaunchAnalytics />
        <LocaleProvider locale={locale}>
          <AppearanceSettings />
          <PublicSiteFrame>{children}</PublicSiteFrame>
        </LocaleProvider>
      </body>
    </html>
  );
}
