import Link from "next/link";
import { getCatalog } from "@/lib/server/catalog";
import ProductCard from "@/components/ProductCard";

export const metadata = { title: "Page introuvable — Lainé" };

/** Pelote de laine dont le fil s'échappe : illustration de la page 404 */
function Yarn() {
  return (
    <svg viewBox="0 0 220 140" className="h-28 w-auto sm:h-36" aria-hidden>
      <path
        d="M120 95 C 150 120, 170 70, 195 90 S 210 130, 218 118"
        fill="none"
        stroke="var(--color-clay, #b5562f)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="6 7"
      />
      <circle cx="78" cy="72" r="52" fill="var(--color-clay, #b5562f)" />
      <g fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round">
        <path d="M34 50 C 60 70, 95 72, 124 52" />
        <path d="M30 72 C 60 95, 100 96, 130 74" />
        <path d="M40 98 C 65 112, 98 112, 120 100" />
        <path d="M60 24 C 50 60, 58 100, 80 124" />
        <path d="M90 21 C 108 55, 110 95, 98 123" />
      </g>
    </svg>
  );
}

export default async function NotFound() {
  const { products, categories } = await getCatalog();
  const picks = [...products.filter((p) => p.badge === "Best-seller"), ...products].filter((p, i, a) => a.indexOf(p) === i).slice(0, 4);

  return (
    <div className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
      <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
        <Yarn />
        <p className="mt-6 text-sm font-medium uppercase tracking-[0.2em] text-clay">Erreur 404</p>
        <h1 className="mt-3 font-display text-4xl sm:text-6xl">Cette maille a filé…</h1>
        <p className="mt-4 max-w-md text-muted">
          La page que vous cherchez n&apos;existe pas ou plus : le lien est peut-être erroné, ou le produit n&apos;est plus en vente.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className="rounded-full bg-ink px-6 py-3 text-sm font-medium text-paper hover:bg-black">
            Retour à l&apos;accueil
          </Link>
          <Link href="/#collection" className="rounded-full border border-line bg-white px-6 py-3 text-sm hover:border-ink">
            Voir la collection
          </Link>
          <Link href="/suivi" className="rounded-full border border-line bg-white px-6 py-3 text-sm hover:border-ink">
            Suivre ma commande
          </Link>
        </div>

        {categories.length > 0 && (
          <div className="mt-10">
            <p className="text-xs uppercase tracking-wide text-muted">Ou parcourez nos catégories</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {categories.slice(0, 8).map((c) => (
                <Link key={c.slug} href={`/categorie/${c.slug}`} className="rounded-full bg-mist px-4 py-2 text-sm hover:bg-ink hover:text-paper">
                  {c.name}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {picks.length > 0 && (
        <section className="mt-20">
          <h2 className="mb-6 font-display text-3xl">Vous aimerez peut-être</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
            {picks.map((p) => (
              <ProductCard key={p.id} p={p} v={p.variants[0]} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
