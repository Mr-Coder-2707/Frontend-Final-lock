import type { Metadata, Viewport } from "next";
import { Inter, Geist_Mono, Cairo } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { BootSplash } from "@/components/shared/boot-splash";
import { absoluteSiteUrl, SITE_URL } from "@/lib/site";

const socialImage = absoluteSiteUrl("/earth-hero.png");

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

export const metadata: Metadata = {
  metadataBase: SITE_URL ? new URL(SITE_URL) : undefined,
  title: "Carbon Footprint Management for Egyptian Industry | CARBONA",
  description:
    "Calculate, analyze, and reduce your carbon footprint with AI-powered insights, built for Egyptian businesses and a more sustainable future.",
  ...(SITE_URL ? { alternates: { canonical: SITE_URL } } : {}),
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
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
  authors: [{ name: "CARBONA" }],
  openGraph: {
    title: "Carbon Footprint Management for Egyptian Industry | CARBONA",
    description:
      "Calculate, analyze, and reduce your carbon footprint with AI-powered insights, built for Egyptian businesses.",
    siteName: "CARBONA",
    type: "website",
    ...(SITE_URL ? { url: SITE_URL } : {}),
    ...(socialImage ? { images: [{ url: socialImage, alt: "CARBONA carbon footprint management platform" }] } : {}),
  },
  twitter: {
    card: "summary_large_image",
    title: "Carbon Footprint Management for Egyptian Industry | CARBONA",
    description:
      "Calculate, analyze, and reduce your carbon footprint with AI-powered insights, built for Egyptian businesses.",
    ...(socialImage ? { images: [socialImage] } : {}),
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b4e24",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${geistMono.variable} ${cairo.variable} antialiased bg-background text-foreground`}
      >
        {/* Branded splash painted with the initial HTML; React takes over seamlessly. */}
        <BootSplash />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
