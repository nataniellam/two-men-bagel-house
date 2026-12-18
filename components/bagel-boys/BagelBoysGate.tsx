"use client";

import { usePathname } from "next/navigation";
import BagelBoys from "./BagelBoys";

// The walking bagel boys stay off the outlet pages (/outlets/…), where the 3D kiosk and
// the menu board are the focus.
export default function BagelBoysGate() {
  const path = usePathname() ?? "";
  if (path.startsWith("/outlets/")) return null;
  return <BagelBoys />;
}
