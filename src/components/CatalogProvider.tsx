"use client";

import { createContext, useContext, useMemo } from "react";
import type { Catalog } from "@/lib/categories";
import type { Product } from "@/lib/products";
import { applySettings, type StoreSettings } from "@/lib/settings";
import type { ReviewStats } from "@/lib/review-stats";

type Ctx = Catalog & { settings: StoreSettings; ratings: ReviewStats["ratings"]; getProduct: (id: string) => Product | undefined };

/** Catalogue (produits + catégories) fourni par le serveur à tous les composants client */
const CatalogCtx = createContext<Ctx>({ products: [], categories: [], settings: { currency: "EUR", whatsapp: "", shippingFee: 20, freeShippingAbove: 200 }, ratings: {}, getProduct: () => undefined });

export function CatalogProvider({
  catalog,
  settings,
  ratings = {},
  children,
}: {
  catalog: Catalog;
  settings: StoreSettings;
  ratings?: ReviewStats["ratings"];
  children: React.ReactNode;
}) {
  // devise et livraison appliquées avant le rendu des prix côté navigateur
  applySettings(settings);
  const value = useMemo(
    () => ({ ...catalog, settings, ratings, getProduct: (id: string) => catalog.products.find((p) => p.id === id) }),
    [catalog, settings, ratings],
  );
  return <CatalogCtx.Provider value={value}>{children}</CatalogCtx.Provider>;
}

export function useCatalog() {
  return useContext(CatalogCtx);
}

/** Note moyenne d'un produit sur sa carte (rien tant qu'il n'a pas d'avis publié) */
export function CardRating({ productId }: { productId: string }) {
  const r = useContext(CatalogCtx).ratings[productId];
  if (!r) return null;
  const [avg, n] = r;
  return (
    <p className="mt-1 flex items-center gap-1 text-xs text-muted" aria-label={`Note ${avg} sur 5, ${n} avis`}>
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-clay" fill="currentColor" aria-hidden>
        <path d="M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L10 14.8l-5.2 2.8 1-5.8L1.5 7.7l5.9-.8z" />
      </svg>
      <span className="font-medium text-ink">{avg.toLocaleString("fr-FR")}</span> ({n})
    </p>
  );
}
