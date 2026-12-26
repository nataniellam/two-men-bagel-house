import type { Metadata } from "next";
import OutletWithModel from "@/components/OutletWithModel";

export const metadata: Metadata = {
  title: "Two Men Bagel House Joo Chiat",
  description: "Two Men Bagel House Joo Chiat: step inside the shop in 3D, then find the menu, hours and directions.",
};

export default function JooChiatPage() {
  return <OutletWithModel slug="joo-chiat" place="shop" />;
}
