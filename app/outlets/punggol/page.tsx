import type { Metadata } from "next";
import Link from "next/link";
import ExternalLabel from "@/components/ExternalLabel";
import { orderLinks, outlets } from "@/lib/content";

// The Punggol outlet page leads with the 3D kiosk: a standalone Three.js scene served
// from public/kiosk/punggol and framed here, so its import map and canvas stay isolated.

const outlet = outlets.find((o) => o.slug === "punggol")!;
const order = orderLinks[0];
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const wrap = "mx-auto max-w-[1440px] px-4 md:px-8";
const btnInk = "press inline-flex min-h-12 items-center justify-center bg-ink px-4 text-b sm:px-6 font-bold uppercase text-paper hover:bg-ink-soft";
const btnTone = "press inline-flex min-h-12 items-center justify-center bg-tone px-4 text-b sm:px-6 font-bold uppercase text-ink hover:bg-ink hover:text-paper";

export const metadata: Metadata = {
  title: `Two Men Bagel House ${outlet.name}`,
  description: `Two Men Bagel House ${outlet.name}: step inside the kiosk in 3D, then find the menu, hours and directions.`,
};

export default function PunggolPage() {
  return (
    <>
      <section className={`${wrap} pt-16 md:pt-24`}>
        <h1 className="display text-xxl">{outlet.name}</h1>
        <p className="mt-4 text-l font-bold">Try: {outlet.signature}</p>
        <div className="mt-4 text-s">
          <address className="not-italic">{outlet.address}</address>
          <p>
            {outlet.hours} ({outlet.lastOrder.toLowerCase()})
          </p>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href={`/outlets/${outlet.slug}/menu`} className={btnInk}>
            Menu
          </Link>
          <a href={outlet.mapUrl} target="_blank" rel="noopener noreferrer" className={btnTone}>
            Directions
            <ExternalLabel platform="Google Maps" />
          </a>
          <a href={order.href} target="_blank" rel="noopener noreferrer" className={btnTone}>
            Order online
            <ExternalLabel platform={order.platform} />
          </a>
        </div>
      </section>

      <section className={`${wrap} py-12 md:py-16`} aria-labelledby="kiosk-title">
        <h2 id="kiosk-title" className="display text-[2.75rem] md:text-[4rem]">
          Step inside the kiosk
        </h2>
        <div className="mt-6">
          <iframe
            src={`${base}/kiosk/punggol/index.html`}
            title={`Interactive 3D model of the Two Men Bagel House ${outlet.name} kiosk`}
            className="block h-[78vh] max-h-[820px] min-h-[480px] w-full border-0"
            allow="fullscreen"
          />
        </div>
      </section>
    </>
  );
}
