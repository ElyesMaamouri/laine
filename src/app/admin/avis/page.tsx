"use client";

import { useState } from "react";
import Link from "next/link";
import AdminShell, { useAdmin } from "@/components/admin/AdminShell";
import Pagination, { usePaged } from "@/components/Pagination";
import { Stars } from "@/components/ProductReviews";
import { addDemoReviews, deleteReview, moderateReview, removeDemoReviews } from "../actions";
import type { Review } from "@/lib/server/db";

const STYLE: Record<Review["status"], string> = {
  "en attente": "bg-amber-100 text-amber-800",
  "publié": "bg-green-100 text-green-800",
  "refusé": "bg-neutral-200 text-neutral-600",
};

export default function Page() {
  return (
    <AdminShell title="Avis clients">
      <Reviews />
    </AdminShell>
  );
}

function Reviews() {
  const { data, reload } = useAdmin();
  const [filter, setFilter] = useState<Review["status"] | "tous">("en attente");
  const [msg, setMsg] = useState("");
  const reviews = data?.reviews ?? [];
  const list = reviews.filter((r) => filter === "tous" || r.status === filter);
  const paged = usePaged(list, 10, filter);
  if (!data) return null;
  const productName = (id: string) => data.catalog.products.find((p) => p.id === id)?.name ?? "Produit supprimé";

  const act = async (fn: () => Promise<unknown>) => {
    await fn();
    await reload();
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Seuls les clients connectés dont la commande contenant le pull est « livrée » peuvent laisser un avis. Rien n&apos;est publié sans votre
        validation.
      </p>
      <div className="flex flex-wrap gap-2">
        {(["en attente", "publié", "refusé", "tous"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`rounded-full border px-3 py-1.5 text-sm capitalize ${filter === s ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-ink"}`}
          >
            {s} ({s === "tous" ? reviews.length : reviews.filter((r) => r.status === s).length})
          </button>
        ))}
      </div>

      <ul className="space-y-3">
        {paged.items.map((r) => (
          <li key={r.id} className="rounded-2xl border border-line bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Stars value={r.rating} />
                {data.catalog.products.some((p) => p.id === r.productId) ? (
                  <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <a
                      href={`/produit/${r.productId}#avis`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-medium underline-offset-2 hover:underline"
                      title="Voir le produit et ses avis sur la boutique"
                    >
                      {productName(r.productId)} ↗
                    </a>
                    <Link href={`/admin/produits/${r.productId}`} className="text-xs text-muted underline underline-offset-2 hover:text-ink">
                      Modifier le produit
                    </Link>
                  </span>
                ) : (
                  <span className="text-sm font-medium">{productName(r.productId)}</span>
                )}
              </div>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STYLE[r.status]}`}>{r.status}</span>
            </div>
            <p className="mt-3 text-sm leading-relaxed">{r.text}</p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-muted">
                {r.author} · {new Date(r.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })} ·{" "}
                {r.demo ? "avis de démo (client fictif)" : "achat vérifié"}
              </span>
              <div className="flex gap-2 text-sm">
                {r.status !== "publié" && (
                  <button onClick={() => act(() => moderateReview(r.id, "publié"))} className="rounded-lg bg-ink px-3 py-1.5 text-paper">
                    Publier
                  </button>
                )}
                {r.status !== "refusé" && (
                  <button onClick={() => act(() => moderateReview(r.id, "refusé"))} className="rounded-lg border border-line px-3 py-1.5 hover:border-ink">
                    Refuser
                  </button>
                )}
                <button
                  onClick={() => confirm("Supprimer définitivement cet avis ?") && act(() => deleteReview(r.id))}
                  className="rounded-lg px-3 py-1.5 text-clay hover:bg-clay/10"
                >
                  Supprimer
                </button>
              </div>
            </div>
          </li>
        ))}
        {list.length === 0 && <li className="rounded-2xl border border-line bg-white p-8 text-center text-sm text-muted">Aucun avis {filter !== "tous" ? filter : ""}.</li>}
      </ul>
      <Pagination page={paged.page} pages={paged.pages} onChange={paged.setPage} total={paged.total} perPage={10} />

      <div className="rounded-2xl border border-dashed border-line p-5 text-sm">
        <p className="font-medium">Avis de démonstration</p>
        <p className="mt-1 text-xs text-muted">
          Avis écrits au nom des clients fictifs (@example.com), seulement sur des pulls de leurs commandes livrées. À retirer avant d&apos;ouvrir la
          boutique à de vrais clients.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={async () => {
              const r = await addDemoReviews();
              setMsg(r.ok ? `${r.added} avis de démo ajoutés et publiés.` : r.error);
              setFilter("publié");
              await reload();
            }}
            className="rounded-full bg-ink px-4 py-2 text-xs text-paper hover:bg-black"
          >
            Ajouter des avis de démo
          </button>
          {reviews.some((r) => r.demo) && (
            <button
              onClick={async () => {
                if (!confirm("Supprimer tous les avis de démo ?")) return;
                const r = await removeDemoReviews();
                setMsg(`${r.removed ?? 0} avis de démo supprimés.`);
                await reload();
              }}
              className="rounded-full border border-line px-4 py-2 text-xs hover:border-ink"
            >
              Retirer tous les avis de démo ({reviews.filter((r) => r.demo).length})
            </button>
          )}
        </div>
        {msg && <p className="mt-2 text-xs text-muted">{msg}</p>}
      </div>
    </div>
  );
}
