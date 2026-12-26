import type { Metadata } from "next";
import OutletWithModel from "@/components/OutletWithModel";

export const metadata: Metadata = {
  title: "Two Men Bagel House Tanjong Pagar",
  description: "Two Men Bagel House Tanjong Pagar: walk around the shop in 3D, then find the menu, hours and directions.",
};

export default function TanjongPagarPage() {
  return <OutletWithModel slug="tanjong-pagar" place="shop" />;
}
