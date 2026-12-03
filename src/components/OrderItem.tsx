"use client";

import Link from "next/link";
import ProductImage from "./ProductImage";
import { useCatalog } from "./CatalogProvider";
import { formatPrice } from "@/lib/products";

export type OrderLine = { productId: string; variantId: string; name: string; variant: string; size: string; qty: number; lineTotal?: number };

/** Petite photo du pull dans le coloris commandé (pastille de couleur si le produit n'existe plus) */
export function OrderThumb({ line, className = "h-16 w-14" }: { line: OrderLine; className?: string }) {
  const { getProduct } = useCatalog();
  const p = getProduct(line.productId);
  const v = p?.variants.find((x) => x.id === line.variantId);
  return (
    <span className={`relative block shrink-0 overflow-hidden rounded-lg bg-mist ${className}`}>
      {p && v ? <ProductImage p={p} v={v} width={160} height={200} pad={0.06} label={`${line.name} ${line.variant}`} /> : null}
      {line.qty > 1 && <span className="absolute right-0.5 top-0.5 rounded-full bg-ink px-1.5 text-[10px] text-paper">×{line.qty}</span>}
    </span>
  );
}

/** Ligne d'article : photo du coloris, nom, pastille + coloris, taille, quantité et prix */
export default function OrderItem({ line }: { line: OrderLine }) {
  const { getProduct } = useCatalog();
  const p = getProduct(line.productId);
  const v = p?.variants.find((x) => x.id === line.variantId);
  return (
    <li className="flex items-center gap-4 py-3">
      <OrderThumb line={line} />
      <div className="min-w-0 flex-1 text-sm">
        {p ? (
          <Link href={`/produit/${p.id}?couleur=${line.variantId}`} className="font-medium hover:underline">
            {line.name}
          </Link>
        ) : (
          <p className="font-medium">{line.name}</p>
        )}
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            {v && <span className="h-3 w-3 rounded-full border border-black/10" style={{ background: v.swatch }} aria-hidden />}
            Couleur : <span className="text-ink">{line.variant}</span>
          </span>
          <span>
            Taille : <span className="text-ink">{line.size}</span>
          </span>
          <span>
            Quantité : <span className="text-ink">{line.qty}</span>
          </span>
        </p>
      </div>
      {line.lineTotal !== undefined && <span className="text-sm font-medium">{formatPrice(line.lineTotal)}</span>}
    </li>
  );
}
