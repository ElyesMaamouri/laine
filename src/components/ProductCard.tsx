"use client";

import Link from "next/link";
import { useState } from "react";
import ProductImage from "./ProductImage";
import { CameraIcon } from "./Icons";
import { FavButton } from "./Favorites";
import { CardRating } from "./CatalogProvider";
import { formatPrice, type Product, type Variant } from "@/lib/products";

/** pastilles visibles avant « +N » */
const MAX_SWATCHES = 7;

/**
 * Carte produit : une carte par modèle, avec TOUS ses coloris en pastilles.
 * Survoler ou toucher une pastille change la photo, le lien et le favori de la carte.
 */
export default function ProductCard({ p, v }: { p: Product; v: Variant }) {
  const [current, setCurrent] = useState(v.id);
  const cv = p.variants.find((x) => x.id === current) ?? v;
  const href = `/produit/${p.id}?couleur=${cv.id}`;
  const extra = p.variants.length - MAX_SWATCHES;

  return (
    <div className="group">
      <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-mist">
        <Link href={href} className="block h-full w-full" aria-label={`${p.name} ${cv.name}`}>
          <div className="h-full w-full transition-transform duration-500 group-hover:scale-[1.03]">
            <ProductImage p={p} v={cv} width={600} height={750} />
          </div>
          {p.badge && <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium">{p.badge}</span>}
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-ink/85 px-3 py-1.5 text-[11px] text-paper opacity-0 transition-opacity group-hover:opacity-100 max-md:opacity-100">
            <CameraIcon className="h-3.5 w-3.5" /> Essayer
          </span>
        </Link>
        <FavButton productId={p.id} variantId={cv.id} name={p.name} overlay className="absolute right-3 top-3" />
      </div>

      <div className="mt-3 flex items-start justify-between gap-2">
        <Link href={href} className="min-w-0">
          <p className="text-sm font-medium hover:underline">{p.name}</p>
          <p className="text-xs text-muted">
            {cv.name} · {p.variants.length} coloris
          </p>
          <CardRating productId={p.id} />
        </Link>
        <div className="shrink-0 text-right text-sm">
          <p>{formatPrice(p.price)}</p>
          {p.oldPrice && <p className="text-xs text-muted line-through">{formatPrice(p.oldPrice)}</p>}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1" role="group" aria-label={`Coloris de ${p.name}`}>
        {p.variants.slice(0, MAX_SWATCHES).map((x) => (
          <button
            key={x.id}
            type="button"
            title={x.name}
            aria-label={x.name}
            aria-pressed={x.id === cv.id}
            onMouseEnter={() => setCurrent(x.id)}
            onFocus={() => setCurrent(x.id)}
            onClick={() => setCurrent(x.id)}
            className={`grid h-7 w-7 place-items-center rounded-full border transition ${x.id === cv.id ? "border-ink" : "border-transparent hover:border-line"}`}
          >
            <span className="h-4 w-4 rounded-full border border-black/10" style={{ background: x.swatch }} />
          </button>
        ))}
        {extra > 0 && (
          <Link href={href} className="pl-1 text-xs text-muted hover:text-ink">
            +{extra}
          </Link>
        )}
      </div>
    </div>
  );
}
