import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CrmStateProvider } from "@/components/providers/CrmStateProvider";
import { CrmShell } from "@/components/CrmShell";

export const metadata: Metadata = {
  title: "AMIN Perfumes — Billing CRM PWA",
  description:
    "AMIN Perfumes — The Scent of Trust. Installable POS Counter Billing & Thermal Receipt CRM",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "AMIN CRM",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0A0A0B",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="crm-grid-bg min-h-full bg-[#F9F6F0] text-[#121212]">
        <CrmStateProvider>
          <CrmShell>{children}</CrmShell>
        </CrmStateProvider>
      </body>
    </html>
  );
}
