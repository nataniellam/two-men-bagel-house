import type { Metadata } from "next";
import OutletWithModel from "@/components/OutletWithModel";

export const metadata: Metadata = {
  title: "Two Men Bagel House Holland Village",
  description: "Two Men Bagel House Holland Village: walk around the shop in 3D, then find the menu, hours and directions.",
};

export default function HollandVillagePage() {
  return <OutletWithModel slug="holland-village" place="shop" />;
}
