import type { Metadata } from "next";
import OutletWithModel from "@/components/OutletWithModel";

export const metadata: Metadata = {
  title: "Two Men Bagel House Novena",
  description: "Two Men Bagel House Novena: step inside the shop in 3D, then find the menu, hours and directions.",
};

export default function NovenaPage() {
  return <OutletWithModel slug="novena" place="shop" />;
}
