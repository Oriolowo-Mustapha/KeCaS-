import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, Libre_Franklin } from "next/font/google";
import { PageTransition } from "@/components/PageTransition";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import { RouteLoader } from "@/components/RouteLoader";
import { SiteNavBar } from "@/components/SiteNavBar";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const libreFranklin = Libre_Franklin({
  variable: "--font-libre-franklin",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-ibm-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const viewport: Viewport = {
  themeColor: "#173b2d",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "KeCaS: keke, cab & shuttle for FUNAAB",
  description:
    "Campus transport for FUNAAB: find your route, book a seat, and check any vehicle's plate before you board.",
  appleWebApp: {
    capable: true,
    title: "KeCaS",
    statusBarStyle: "black-translucent",
  },
};

export default function RootLayout({
  children,
}: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${libreFranklin.variable} ${ibmPlexMono.variable}`}
      data-scroll-behavior="smooth"
    >
      <body>
        <PwaRegistrar />
        <Suspense fallback={null}>
          <RouteLoader />
        </Suspense>
        <SiteNavBar />
        <PageTransition>{children}</PageTransition>
      </body>
    </html>
  );
}
