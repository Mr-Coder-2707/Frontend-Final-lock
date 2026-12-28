import type { Metadata, Viewport } from "next";
import { Inter, Geist_Mono, Cairo } from "next/font/google";
import "../globals.css";
import { Toaster } from "@/components/ui/toaster";
import { BootSplash } from "@/components/shared/boot-splash";
import { Providers } from "@/components/providers";
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  getLocaleDirection,
  isSupportedLocale,
} from "@/lib/i18n/locales";
import { SITE_NAME } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const cairo = Cairo({
  variable: "--font-cairo",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
});

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }));
}

export const metadata: Metadata = {
  metadataBase: SITE_URL ? new URL(SITE_URL) : undefined,
  applicationName: SITE_NAME,
  keywords: [
    "CARBONA",
    "كربونة",
    "carbon accounting",
    "Egypt",
    "sustainability",
    "GHG emissions",
    "Scope 1 2 3",
    "ESG reporting",
  ],
  authors: [{ name: SITE_NAME }],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b4e24",
};

export default async function LocaleRootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  const validLocale = isSupportedLocale(locale) ? locale : DEFAULT_LOCALE;
  const dir = getLocaleDirection(validLocale);

  return (
    <html lang={validLocale} dir={dir} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${geistMono.variable} ${cairo.variable} antialiased bg-background text-foreground`}
      >
        {/* Branded splash painted with the initial HTML; React takes over seamlessly. */}
        <BootSplash />
        <Providers initialLocale={validLocale}>{children}</Providers>
        <Toaster />
      </body>
    </html>
  );
}
