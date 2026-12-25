import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { SITE_DESCRIPTION, SITE_NAME, googleSiteVerification, siteUrl } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  // Makes relative URLs (canonical, Open Graph image) absolute on the public domain.
  metadataBase: siteUrl(),
  title: {
    default: SITE_NAME,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  category: "business",
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_US",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
  formatDetection: { telephone: false, email: false, address: false },
  // Only when GOOGLE_SITE_VERIFICATION is set (Search Console "HTML tag" method).
  ...(googleSiteVerification() ? { verification: { google: googleSiteVerification() } } : {}),
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f6f5" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0b" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="min-h-dvh">
        {children}
        <Toaster position="bottom-right" richColors closeButton />
      </body>
    </html>
  );
}
