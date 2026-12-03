"use client";

import { useState } from "react";
import AdminShell, { useAdmin } from "@/components/admin/AdminShell";
import Field from "@/components/Field";
import { deleteSale, saveSale, toggleSale } from "../actions";
import { checkSaleInput, salePrice, saleState, type Sale, type SaleState } from "@/lib/sales";
import { parisToday } from "@/lib/promos";
import { formatPrice } from "@/lib/products";

const STATE_STYLE: Record<SaleState, string> = {
  active: "bg-green-100 text-green-800",
  "programmée": "bg-blue-100 text-blue-800",
  "terminée": "bg-neutral-200 text-neutral-600",
  "désactivée": "bg-neutral-200 text-neutral-600",
};

const plusDays = (n: number) => {
  const d = new Date(`${parisToday()}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

const blank = (): Sale => ({
  id: "",
  name: "",
  categories: [],
  type: "percent",
  value: 20,
  startsAt: parisToday(),
  endsAt: plusDays(14),
  active: true,
  createdAt: "",
});

const fr = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
const label = (s: Sale) => (s.type === "percent" ? `-${s.value} %` : `-${formatPrice(s.value)}`);

export default function Page() {
  return (
    <AdminShell title="Soldes par catégorie">
      <Sales />
    </AdminShell>
  );
}

function Sales() {
  const { data, reload } = useAdmin();
  const [editing, setEditing] = useState<Sale | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!data) return null;
  const { categories, products } = data.catalog;
  const catName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug;
  const countIn = (cats: string[]) => products.filter((p) => cats.some((c) => p.tags.includes(c))).length;

  const set = <K extends keyof Sale>(k: K, v: Sale[K]) => editing && setEditing({ ...editing, [k]: v });
  const liveError = editing ? checkSaleInput(editing) : null;
  // exemple de prix pour visualiser la remise
  const sample = editing ? products.find((p) => editing.categories.some((c) => p.tags.includes(c))) : undefined;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    const r = await saveSale(editing);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setEditing(null);
    await reload();
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted">
            Remise automatique, sans code : le prix barré et le nouveau prix s&apos;affichent partout pendant les dates choisies.
          </p>
          <button
            onClick={() => {
              setError("");
              setEditing(blank());
            }}
            className="ml-auto rounded-full bg-ink px-4 py-2 text-sm text-paper hover:bg-black"
          >
            + Nouvelle promotion
          </button>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="p-4">Promotion</th>
                <th className="p-4">Remise</th>
                <th className="p-4">Catégories</th>
                <th className="p-4">Dates</th>
                <th className="p-4">État</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.sales.map((s) => {
                const st = saleState(s);
                return (
                  <tr key={s.id}>
                    <td className="p-4 font-medium">{s.name}</td>
                    <td className="p-4">{label(s)}</td>
                    <td className="p-4 text-xs">
                      {s.categories.map(catName).join(", ")}
                      <span className="block text-muted">{countIn(s.categories)} produits</span>
                    </td>
                    <td className="p-4 text-xs">
                      du {fr(s.startsAt)}
                      <br />
                      au {fr(s.endsAt)}
                    </td>
                    <td className="p-4">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATE_STYLE[st]}`}>{st}</span>
                    </td>
                    <td className="whitespace-nowrap p-4 text-right">
                      <button
                        onClick={async () => {
                          await toggleSale(s.id);
                          await reload();
                        }}
                        className="rounded-lg px-2 py-1.5 text-xs text-muted hover:text-ink"
                      >
                        {s.active ? "Désactiver" : "Activer"}
                      </button>{" "}
                      <button
                        onClick={() => {
                          setError("");
                          setEditing(structuredClone(s));
                        }}
                        className="rounded-lg border border-line px-3 py-1.5 hover:border-ink"
                      >
                        Modifier
                      </button>{" "}
                      <button
                        onClick={async () => {
                          if (!confirm(`Supprimer la promotion « ${s.name} » ? Les prix reviennent à la normale.`)) return;
                          await deleteSale(s.id);
                          if (editing?.id === s.id) setEditing(null);
                          await reload();
                        }}
                        className="rounded-lg px-3 py-1.5 text-clay hover:bg-clay/10"
                      >
                        Supprimer
                      </button>
                    </td>
                  </tr>
                );
              })}
              {data.sales.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted">
                    Aucune promotion. Exemple : -20 % sur « Col roulé » pendant deux semaines.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted">
          Si plusieurs promotions touchent le même produit, la plus avantageuse pour le client s&apos;applique. Les codes promo se cumulent avec les soldes.
        </p>
      </div>

      <div>
        {editing ? (
          <form onSubmit={save} noValidate className="sticky top-24 space-y-4 rounded-2xl border border-line bg-white p-5">
            <h2 className="font-medium">{editing.id ? "Modifier la promotion" : "Nouvelle promotion"}</h2>
            <Field label="Nom (affiché à côté du prix)" value={editing.name} onChange={(e) => set("name", e.target.value)} placeholder="Soldes d'hiver" />
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Catégories concernées</legend>
              <div className="grid grid-cols-2 gap-1">
                {categories.map((c) => (
                  <label key={c.slug} className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-mist">
                    <input
                      type="checkbox"
                      checked={editing.categories.includes(c.slug)}
                      onChange={() =>
                        set("categories", editing.categories.includes(c.slug) ? editing.categories.filter((x) => x !== c.slug) : [...editing.categories, c.slug])
                      }
                    />
                    {c.name}
                  </label>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted">{countIn(editing.categories)} produits concernés</p>
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">
                <span className="mb-1.5 block">Type de remise</span>
                <select
                  value={editing.type}
                  onChange={(e) => set("type", e.target.value as Sale["type"])}
                  className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm"
                >
                  <option value="percent">Pourcentage (%)</option>
                  <option value="fixed">Montant fixe (devise)</option>
                </select>
              </label>
              <Field
                label={editing.type === "percent" ? "Remise (%)" : "Remise (montant)"}
                type="number"
                min={0}
                step={editing.type === "percent" ? 1 : 0.5}
                value={editing.value}
                onChange={(e) => set("value", Number(e.target.value))}
              />
              <Field label="Début" type="date" value={editing.startsAt} onChange={(e) => set("startsAt", e.target.value)} />
              <Field label="Fin (incluse)" type="date" value={editing.endsAt} onChange={(e) => set("endsAt", e.target.value)} />
            </div>
            {sample && !liveError && (
              <p className="rounded-lg bg-mist px-3 py-2 text-sm">
                Exemple : {sample.name}{" "}
                <span className="text-muted line-through">{formatPrice(sample.price)}</span> →{" "}
                <strong className="text-clay">{formatPrice(salePrice(sample, editing))}</strong>
              </p>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editing.active} onChange={(e) => set("active", e.target.checked)} />
              Active
            </label>
            {(error || liveError) && <p className="rounded-lg bg-clay/10 px-3 py-2 text-sm text-clay">{error || liveError}</p>}
            <div className="flex gap-2">
              <button disabled={busy || !!liveError} className="h-11 flex-1 rounded-full bg-ink text-sm font-medium text-paper disabled:opacity-50">
                {busy ? "Enregistrement…" : "Enregistrer"}
              </button>
              <button type="button" onClick={() => setEditing(null)} className="h-11 rounded-full border border-line px-5 text-sm">
                Annuler
              </button>
            </div>
          </form>
        ) : (
          <div className="rounded-2xl border border-dashed border-line p-6 text-sm text-muted">
            <p className="font-medium text-ink">Comment ça marche</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Choisissez les catégories, la remise et les dates.</li>
              <li>Les prix baissent automatiquement le jour du début et reviennent après la fin.</li>
              <li>Le panier et la commande sont recalculés au prix soldé.</li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
