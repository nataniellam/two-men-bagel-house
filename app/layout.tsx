import type { Metadata, Viewport } from "next";
import { Anton, Courier_Prime } from "next/font/google";
import "./globals.css";
import SiteChrome from "@/components/SiteChrome";
import SiteFooter from "@/components/SiteFooter";
import BagelBoysGate from "@/components/bagel-boys/BagelBoysGate";

const anton = Anton({ weight: "400", subsets: ["latin"], variable: "--font-anton", display: "swap" });
const courierPrime = Courier_Prime({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-courier-prime",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.twomenbagels.com"),
  title: "Two Men Bagel House: Singapore bagels since 2014",
  description:
    "Two Men Bagel House has been baking bagels in Singapore since 2014. Order delivery or find us in Tanjong Pagar, Novena, Holland Village, Joo Chiat and Punggol.",
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-SG" className={`${anton.variable} ${courierPrime.variable}`} suppressHydrationWarning>
      <body className="pb-[calc(var(--bar-h)+env(safe-area-inset-bottom))] md:pb-0">
        {/* Shown inside a frame (the Punggol kiosk's menu panel): page content only, no site chrome */}
        <script dangerouslySetInnerHTML={{ __html: "if(self!==top)document.documentElement.classList.add('framed')" }} />
        <style>{"html.framed body>header,html.framed body>nav,html.framed body>footer{display:none!important}html.framed body{padding-bottom:0!important;overflow-x:hidden}html.framed{font-size:clamp(11px,3.4vw,16px)}html.framed main .grid>*,html.framed main .flex>*{min-width:0}html.framed main{overflow-wrap:anywhere}"}</style>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:bg-ink focus:px-4 focus:py-3 focus:text-paper"
        >
          Skip to content
        </a>
        <SiteChrome />
        <main id="main">{children}</main>
        <BagelBoysGate />
        <SiteFooter />
      </body>
    </html>
  );
}
