"use client";

import { useEffect, useRef } from "react";
import type { Specimen } from "@/lib/content";

// Full-screen sheet holding a bagel's 3D model: a standalone Three.js scene served from
// public/bagel/<name> (source: ../bagel-breakdown). It loads when opened and unloads when closed.
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export default function ModelSheet({ item, onClose }: { item: Specimen | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = Boolean(item?.model);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!open) {
      if (d.open) d.close();
      return;
    }
    if (!d.open) d.showModal();
    // Escape pressed inside the frame never reaches this page, so the scene passes it on
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.data === "bagel:close") onClose();
    };
    // The page behind stays put
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";
    window.addEventListener("message", onMessage);
    return () => {
      document.documentElement.style.overflow = overflow;
      window.removeEventListener("message", onMessage);
    };
  }, [open, onClose]);

  return (
    <dialog ref={ref} aria-labelledby="model-title" onClose={onClose} className="sheet h-dvh w-screen bg-paper text-ink">
      {item?.model && (
        <div className="sheet-panel flex h-full flex-col">
          <div className="flex h-16 shrink-0 items-center justify-between gap-4 px-5 md:h-24 md:px-8">
            <h2 id="model-title" className="display text-[2rem] md:text-[3.5rem]">
              {item.name}
            </h2>
            <button type="button" onClick={onClose} className="press -mr-2 flex min-h-11 min-w-11 items-center px-2 text-b font-bold uppercase">
              Close
            </button>
          </div>
          <iframe src={`${base}${item.model}`} title={`Interactive 3D model of the ${item.name} bagel`} className="block min-h-0 w-full flex-1 border-0" />
        </div>
      )}
    </dialog>
  );
}
