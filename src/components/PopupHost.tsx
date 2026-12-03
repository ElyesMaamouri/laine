"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { matchesPage, type Popup } from "@/lib/popups";
import { useCatalog } from "./CatalogProvider";

/** Clé de mémorisation : change si la modale est modifiée (elle se réaffiche alors) */
const keyOf = (p: Popup) => `laine:popup:${p.id}:${p.updatedAt}`;

function seen(p: Popup) {
  try {
    if (p.frequency === "once") return localStorage.getItem(keyOf(p)) === "1";
    if (p.frequency === "session") return sessionStorage.getItem(keyOf(p)) === "1";
  } catch {
    /* stockage bloqué : on affiche quand même */
  }
  return false;
}

function remember(p: Popup) {
  try {
    if (p.frequency === "once") localStorage.setItem(keyOf(p), "1");
    if (p.frequency === "session") sessionStorage.setItem(keyOf(p), "1");
  } catch {
    /* ignoré */
  }
}

/** Affiche la première modale active qui cible la page courante (pas dans l'admin) */
export default function PopupHost({ popups }: { popups: Popup[] }) {
  const path = usePathname();
  const { getProduct } = useCatalog();
  const [open, setOpen] = useState<Popup | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (path.startsWith("/admin")) return;
    const p = popups.find((x) => matchesPage(x, path, (id) => getProduct(id)?.tags) && !seen(x));
    if (!p) return;
    const t = setTimeout(() => {
      remember(p);
      setOpen(p);
    }, p.delay * 1000);
    return () => {
      clearTimeout(t);
      setOpen(null);
    };
  }, [path, popups, getProduct]);

  useEffect(() => {
    if (!open) return;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  const external = open.ctaHref?.startsWith("http");

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/50 p-4" onClick={() => setOpen(null)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={open.title ? "popup-title" : undefined}
        className="relative w-full max-w-md overflow-hidden rounded-2xl bg-paper shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          ref={closeBtn}
          onClick={() => setOpen(null)}
          aria-label="Fermer"
          className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-lg hover:bg-white"
        >
          ×
        </button>
        {open.image && (
          // eslint-disable-next-line @next/next/no-img-element -- image envoyée depuis l'admin
          <img src={open.image} alt="" className="aspect-[16/9] w-full object-cover" />
        )}
        <div className="space-y-3 p-6 text-center">
          {open.title && (
            <p id="popup-title" className="font-display text-2xl">
              {open.title}
            </p>
          )}
          {open.text && <p className="whitespace-pre-line text-sm text-muted">{open.text}</p>}
          {open.ctaLabel && open.ctaHref && (
            external ? (
              <a
                href={open.ctaHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(null)}
                className="inline-block rounded-full bg-ink px-6 py-3 text-sm text-paper hover:bg-black"
              >
                {open.ctaLabel}
              </a>
            ) : (
              <Link href={open.ctaHref} onClick={() => setOpen(null)} className="inline-block rounded-full bg-ink px-6 py-3 text-sm text-paper hover:bg-black">
                {open.ctaLabel}
              </Link>
            )
          )}
        </div>
      </div>
    </div>
  );
}
