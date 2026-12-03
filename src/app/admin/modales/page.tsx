"use client";

import { useState } from "react";
import AdminShell, { useAdmin } from "@/components/admin/AdminShell";
import Field from "@/components/Field";
import ImageUpload from "@/components/admin/ImageUpload";
import { deletePopup, loadDemoPopups, savePopup, togglePopup } from "../actions";
import { FREQUENCIES, PAGE_PRESETS, popupLive, type Popup } from "@/lib/popups";
import { parisToday } from "@/lib/promos";

const blank = (): Popup => ({
  id: "",
  name: "",
  title: "",
  text: "",
  pages: ["/"],
  delay: 3,
  frequency: "session",
  active: true,
  updatedAt: "",
});

const fr = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });

export default function Page() {
  return (
    <AdminShell title="Modales (popups)">
      <Popups />
    </AdminShell>
  );
}

function Popups() {
  const { data, reload } = useAdmin();
  const [editing, setEditing] = useState<Popup | null>(null);
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  if (!data) return null;
  const today = parisToday();
  const { categories } = data.catalog;
  const pageLabel = (r: string) =>
    r.startsWith("cat:")
      ? `Catégorie ${categories.find((c) => c.slug === r.slice(4))?.name ?? r.slice(4)}`
      : PAGE_PRESETS.find(([v]) => v === r)?.[1] ?? r;
  const isCustom = (r: string) => !r.startsWith("cat:") && !PAGE_PRESETS.some(([v]) => v === r);

  const set = <K extends keyof Popup>(k: K, v: Popup[K]) => editing && setEditing({ ...editing, [k]: v });
  const togglePage = (r: string) =>
    editing && set("pages", editing.pages.includes(r) ? editing.pages.filter((x) => x !== r) : [...editing.pages, r]);
  const addCustom = () => {
    const r = custom.trim();
    if (!editing || !r) return;
    if (r !== "*" && !r.startsWith("/")) return setError("Une adresse de page commence par / (ex : /produit/essentiel-col-rond).");
    setError("");
    if (!editing.pages.includes(r)) set("pages", [...editing.pages, r]);
    setCustom("");
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    const r = await savePopup(editing);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setEditing(null);
    await reload();
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_460px]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted">Une fenêtre qui s&apos;ouvre sur les pages choisies : annonce, soldes, newsletter, livraison offerte…</p>
          <button
            onClick={() => {
              setError("");
              setEditing(blank());
            }}
            className="ml-auto rounded-full bg-ink px-4 py-2 text-sm text-paper hover:bg-black"
          >
            + Nouvelle modale
          </button>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await loadDemoPopups();
              setBusy(false);
              await reload();
            }}
            className="rounded-full border border-line bg-white px-4 py-2 text-sm hover:border-ink disabled:opacity-50"
          >
            Générer 3 modales d&apos;exemple
          </button>
        </div>

        <ul className="space-y-3">
          {data.popups.map((p) => {
            const live = popupLive(p, today);
            return (
              <li key={p.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-white p-4">
                {p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element -- image envoyée par l'admin
                  <img src={p.image} alt="" className="h-16 w-16 rounded-lg object-cover" />
                ) : (
                  <span className="grid h-16 w-16 place-items-center rounded-lg bg-mist text-xl" aria-hidden>
                    ▢
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {p.name}{" "}
                    <span className={`ml-1 rounded-full px-2 py-0.5 text-[10px] uppercase ${live ? "bg-green-100 text-green-800" : "bg-neutral-200 text-neutral-600"}`}>
                      {live ? "affichée" : p.active ? "hors dates" : "désactivée"}
                    </span>
                  </p>
                  <p className="truncate text-xs text-muted">
                    {p.pages.map(pageLabel).join(", ")} · après {p.delay} s · {FREQUENCIES[p.frequency].toLowerCase()}
                    {p.startsAt || p.endsAt ? ` · ${p.startsAt ? `du ${fr(p.startsAt)}` : ""}${p.endsAt ? ` au ${fr(p.endsAt)}` : ""}` : ""}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={p.active}
                    onChange={async () => {
                      await togglePopup(p.id);
                      await reload();
                    }}
                  />
                  Active
                </label>
                <button
                  onClick={() => {
                    setError("");
                    setEditing(structuredClone(p));
                  }}
                  className="rounded-full border border-line px-3 py-1.5 text-xs hover:border-ink"
                >
                  Modifier
                </button>
                <button
                  onClick={async () => {
                    if (!confirm(`Supprimer la modale « ${p.name} » ?`)) return;
                    await deletePopup(p.id);
                    if (editing?.id === p.id) setEditing(null);
                    await reload();
                  }}
                  className="rounded-full px-3 py-1.5 text-xs text-clay hover:bg-clay/10"
                >
                  Supprimer
                </button>
              </li>
            );
          })}
          {data.popups.length === 0 && (
            <li className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">
              Aucune modale. Créez-en une pour annoncer une offre sur l&apos;accueil ou les fiches produit.
            </li>
          )}
        </ul>
      </div>

      <div>
        {editing ? (
          <form onSubmit={save} noValidate className="sticky top-24 max-h-[calc(100vh-7rem)] space-y-4 overflow-y-auto rounded-2xl border border-line bg-white p-5">
            <h2 className="font-medium">{editing.id ? "Modifier la modale" : "Nouvelle modale"}</h2>
            <Field label="Nom interne (visible seulement ici)" value={editing.name} onChange={(e) => set("name", e.target.value)} placeholder="Soldes d'hiver" />
            <Field label="Titre" value={editing.title} onChange={(e) => set("title", e.target.value)} placeholder="-20 % sur les cols roulés" />
            <Field label="Texte" textarea rows={3} value={editing.text} onChange={(e) => set("text", e.target.value)} />
            <ImageUpload label="Image (facultative)" aspect="aspect-[16/9]" value={editing.image} onChange={(u) => set("image", u)} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Texte du bouton" value={editing.ctaLabel ?? ""} onChange={(e) => set("ctaLabel", e.target.value)} placeholder="J'en profite" />
              <Field label="Lien du bouton" value={editing.ctaHref ?? ""} onChange={(e) => set("ctaHref", e.target.value)} placeholder="/categorie/col-roule" />
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">Afficher sur</legend>
              <div className="grid grid-cols-2 gap-1">
                {PAGE_PRESETS.map(([v, l]) => (
                  <label key={v} className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-mist">
                    <input type="checkbox" checked={editing.pages.includes(v)} onChange={() => togglePage(v)} />
                    {l}
                  </label>
                ))}
              </div>
              <p className="mb-1 mt-3 text-sm font-medium">Catégories</p>
              <p className="mb-1.5 text-xs text-muted">La page de la catégorie et les fiches de ses produits.</p>
              <div className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto">
                {categories.map((c) => (
                  <label key={c.slug} className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-mist">
                    <input type="checkbox" checked={editing.pages.includes(`cat:${c.slug}`)} onChange={() => togglePage(`cat:${c.slug}`)} />
                    {c.name}
                  </label>
                ))}
              </div>
              {editing.pages.filter(isCustom).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {editing.pages
                    .filter(isCustom)
                    .map((r) => (
                      <span key={r} className="flex items-center gap-1 rounded-full bg-mist px-2.5 py-1 text-xs">
                        {r}
                        <button type="button" onClick={() => togglePage(r)} aria-label={`Retirer ${r}`} className="text-muted hover:text-ink">
                          ×
                        </button>
                      </span>
                    ))}
                </div>
              )}
              <div className="mt-2 flex gap-2">
                <input
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addCustom();
                    }
                  }}
                  placeholder="/produit/essentiel-col-rond"
                  aria-label="Autre page"
                  className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-ink"
                />
                <button type="button" onClick={addCustom} className="rounded-full border border-line px-3 text-xs hover:border-ink">
                  Ajouter
                </button>
              </div>
              <p className="mt-1 text-xs text-muted">Une page précise, ou un début d&apos;adresse terminé par * (ex : /categorie/femme*).</p>
            </fieldset>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Délai (secondes)" type="number" min={0} max={60} value={editing.delay} onChange={(e) => set("delay", Number(e.target.value))} />
              <label className="text-sm">
                <span className="mb-1.5 block">Fréquence</span>
                <select
                  value={editing.frequency}
                  onChange={(e) => set("frequency", e.target.value as Popup["frequency"])}
                  className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm"
                >
                  {Object.entries(FREQUENCIES).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <Field label="Début (facultatif)" type="date" value={editing.startsAt ?? ""} onChange={(e) => set("startsAt", e.target.value || undefined)} />
              <Field label="Fin (facultative)" type="date" value={editing.endsAt ?? ""} onChange={(e) => set("endsAt", e.target.value || undefined)} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editing.active} onChange={(e) => set("active", e.target.checked)} />
              Active
            </label>

            {error && <p className="rounded-lg bg-clay/10 px-3 py-2 text-sm text-clay">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <button disabled={busy} className="h-11 flex-1 rounded-full bg-ink text-sm font-medium text-paper disabled:opacity-50">
                {busy ? "Enregistrement…" : "Enregistrer"}
              </button>
              <button type="button" onClick={() => setPreview(true)} className="h-11 rounded-full border border-line px-4 text-sm hover:border-ink">
                Aperçu
              </button>
              <button type="button" onClick={() => setEditing(null)} className="h-11 rounded-full px-4 text-sm text-muted hover:text-ink">
                Annuler
              </button>
            </div>
          </form>
        ) : (
          <div className="rounded-2xl border border-dashed border-line p-6 text-sm text-muted">
            <p className="font-medium text-ink">Conseils</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>« Une fois par visite » évite de gêner le client à chaque page.</li>
              <li>Ajoutez des dates pour qu&apos;une offre disparaisse toute seule.</li>
              <li>Le client ferme la fenêtre avec la croix, Échap ou un clic à côté.</li>
            </ul>
          </div>
        )}
      </div>

      {preview && editing && <PopupView popup={editing} onClose={() => setPreview(false)} />}
    </div>
  );
}

/** même rendu que sur la boutique (voir components/PopupHost) */
function PopupView({ popup, onClose }: { popup: Popup; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="relative w-full max-w-md overflow-hidden rounded-2xl bg-paper shadow-xl" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} aria-label="Fermer" className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-lg">
          ×
        </button>
        {popup.image && (
          // eslint-disable-next-line @next/next/no-img-element -- aperçu
          <img src={popup.image} alt="" className="aspect-[16/9] w-full object-cover" />
        )}
        <div className="space-y-3 p-6 text-center">
          {popup.title && <p className="font-display text-2xl">{popup.title}</p>}
          {popup.text && <p className="whitespace-pre-line text-sm text-muted">{popup.text}</p>}
          {popup.ctaLabel && <span className="inline-block rounded-full bg-ink px-6 py-3 text-sm text-paper">{popup.ctaLabel}</span>}
        </div>
      </div>
    </div>
  );
}
