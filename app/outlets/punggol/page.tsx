import type { Metadata } from "next";
import OutletWithModel from "@/components/OutletWithModel";

export const metadata: Metadata = {
  title: "Two Men Bagel House Punggol",
  description: "Two Men Bagel House Punggol: step inside the kiosk in 3D, then find the menu, hours and directions.",
};

export default function PunggolPage() {
  return <OutletWithModel slug="punggol" place="kiosk" />;
}
