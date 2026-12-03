"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AdminShell, { useAdmin } from "@/components/admin/AdminShell";
import Field from "@/components/Field";
import PageContent from "@/components/PageContent";
import { deletePage, movePage, restoreDefaultPages, savePage } from "../actions";
import type { InfoPage } from "@/lib/pages";

type Draft = Omit<InfoPage, "updatedAt">;

const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

const HELP = [
  ["## Titre", "titre de section"],
  ["### Sous-titre", "petit titre"],
  ["- élément", "liste à puces"],
  ["**texte**", "gras"],
  ["*texte*", "italique"],
  ["[texte](/suivi)", "lien"],
  ["{frais_livraison}", "frais de livraison actuels"],
  ["{livraison_offerte}", "seuil de livraison offerte"],
  ["{whatsapp}", "numéro WhatsApp"],
  ["{date_maj}", "date de dernière modification"],
] as const;

export default function Page() {
  return (
    <AdminShell title="Pages d'information">
      <Pages />
    </AdminShell>
  );
}

function Pages() {
  const { data, reload } = useAdmin();
  const [editing, setEditing] = useState<{ original: string | null; d: Draft } | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const router = useRouter();
  // ouverture directe depuis le sous-menu : /admin/pages?page=conditions-generales-de-vente
  const wanted = useSearchParams().get("page");
  const [handled, setHandled] = useState<string | null>(null);
  if (data && wanted !== handled) {
    setHandled(wanted);
    const p = wanted ? data.pages.find((x) => x.slug === wanted) : null;
    if (p) {
      setEditing({ original: p.slug, d: { slug: p.slug, title: p.title, content: p.content, inFooter: p.inFooter } });
      setSlugTouched(true);
      setTab("edit");
      setError("");
      setMsg("");
    } else if (!wanted) setEditing(null);
  }
  if (!data) return null;

  const open = (p: InfoPage | null) => {
    setError("");
    setMsg("");
    setTab("edit");
    setSlugTouched(!!p);
    setEditing(p ? { original: p.slug, d: { slug: p.slug, title: p.title, content: p.content, inFooter: p.inFooter } } : { original: null, d: { slug: "", title: "", content: "## Titre de section\nVotre texte…", inFooter: true } });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    const r = await savePage(editing.d, editing.original);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setEditing(null);
    setMsg("Page enregistrée, elle est à jour sur la boutique.");
    await reload();
    if (wanted) router.replace("/admin/pages");
  };

  const act = async (fn: () => Promise<unknown>) => {
    await fn();
    await reload();
  };

  return (
    <div className="space-y-6">
      {!editing && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-muted">Conditions de vente, mentions légales, livraison… Les pages cochées apparaissent dans le pied de page.</p>
            <button onClick={() => open(null)} className="ml-auto rounded-full bg-ink px-4 py-2 text-sm text-paper hover:bg-black">
              + Nouvelle page
            </button>
          </div>
          {msg && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{msg}</p>}
          <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
            {data.pages.map((p, i) => (
              <li key={p.slug} className="flex flex-wrap items-center gap-3 p-4">
                <div className="flex flex-col">
                  <button disabled={i === 0} onClick={() => act(() => movePage(p.slug, -1))} className="text-xs text-muted hover:text-ink disabled:opacity-20" aria-label={`Monter ${p.title}`}>▲</button>
                  <button disabled={i === data.pages.length - 1} onClick={() => act(() => movePage(p.slug, 1))} className="text-xs text-muted hover:text-ink disabled:opacity-20" aria-label={`Descendre ${p.title}`}>▼</button>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{p.title}</p>
                  <p className="text-xs text-muted">
                    /pages/{p.slug} · modifiée le {new Date(p.updatedAt).toLocaleDateString("fr-FR")} · {p.inFooter ? "dans le pied de page" : "hors pied de page"}
                  </p>
                </div>
                <a href={`/pages/${p.slug}`} target="_blank" rel="noreferrer" className="rounded-full border border-line px-3 py-1.5 text-xs hover:border-ink">
                  Voir ↗
                </a>
                <button onClick={() => open(p)} className="rounded-full border border-line px-3 py-1.5 text-xs hover:border-ink">
                  Modifier
                </button>
                <button
                  onClick={() => confirm(`Supprimer la page « ${p.title} » ?`) && act(() => deletePage(p.slug))}
                  className="rounded-full px-3 py-1.5 text-xs text-clay hover:bg-clay/10"
                >
                  Supprimer
                </button>
              </li>
            ))}
            {data.pages.length === 0 && <li className="p-8 text-center text-sm text-muted">Aucune page.</li>}
          </ul>
          <button
            onClick={async () => {
              const r = await restoreDefaultPages();
              setMsg(r.added ? `${r.added} modèle(s) ajouté(s).` : "Tous les modèles sont déjà présents.");
              await reload();
            }}
            className="text-xs text-muted underline underline-offset-2 hover:text-ink"
          >
            Ajouter les modèles manquants (CGV, mentions légales, livraison, confidentialité)
          </button>
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Les modèles fournis sont des bases à compléter (champs entre crochets) et à faire relire : ce ne sont pas des textes juridiques validés.
          </p>
        </>
      )}

      {editing && (
        <form onSubmit={save} className="grid gap-6 lg:grid-cols-[1fr_280px]" noValidate>
          <div className="space-y-3 rounded-2xl border border-line bg-white p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Titre"
                value={editing.d.title}
                onChange={(e) => {
                  const title = e.target.value;
                  setEditing({ ...editing, d: { ...editing.d, title, slug: slugTouched ? editing.d.slug : slugify(title) } });
                }}
                required
              />
              <Field
                label="Adresse de la page (/pages/…)"
                value={editing.d.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setEditing({ ...editing, d: { ...editing.d, slug: e.target.value.toLowerCase() } });
                }}
                required
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editing.d.inFooter} onChange={(e) => setEditing({ ...editing, d: { ...editing.d, inFooter: e.target.checked } })} />
              Afficher le lien dans le pied de page
            </label>

            <div className="flex gap-1 border-b border-line">
              {(["edit", "preview"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === t ? "border-ink font-medium" : "border-transparent text-muted"}`}
                >
                  {t === "edit" ? "Texte" : "Aperçu"}
                </button>
              ))}
            </div>
            {tab === "edit" ? (
              <textarea
                value={editing.d.content}
                onChange={(e) => setEditing({ ...editing, d: { ...editing.d, content: e.target.value } })}
                rows={22}
                aria-label="Contenu de la page"
                className="w-full rounded-lg border border-line bg-white p-3.5 font-mono text-[13px] leading-relaxed outline-none focus:border-ink"
              />
            ) : (
              <div className="min-h-[300px] rounded-lg border border-line p-5">
                <h1 className="mb-4 font-display text-3xl">{editing.d.title || "Sans titre"}</h1>
                <PageContent content={editing.d.content} updatedAt={new Date().toISOString()} />
              </div>
            )}
            {error && <p className="rounded-lg bg-clay/10 px-3 py-2 text-sm text-clay">{error}</p>}
            <div className="flex gap-2">
              <button disabled={busy} className="h-11 flex-1 rounded-full bg-ink text-sm font-medium text-paper disabled:opacity-50">
                {busy ? "Enregistrement…" : "Enregistrer et publier"}
              </button>
              <button
                type="button"
                onClick={() => (wanted ? router.replace("/admin/pages") : setEditing(null))}
                className="h-11 rounded-full border border-line px-5 text-sm"
              >
                Annuler
              </button>
            </div>
          </div>

          <aside className="h-fit space-y-2 rounded-2xl border border-line bg-white p-5 text-xs lg:sticky lg:top-24">
            <p className="text-sm font-medium">Mise en forme</p>
            {HELP.map(([code, what]) => (
              <p key={code} className="flex justify-between gap-2">
                <code className="rounded bg-mist px-1.5 py-0.5">{code}</code>
                <span className="text-right text-muted">{what}</span>
              </p>
            ))}
            <p className="pt-2 text-muted">Les variables entre accolades se mettent à jour seules quand vous changez les Paramètres.</p>
          </aside>
        </form>
      )}
    </div>
  );
}
