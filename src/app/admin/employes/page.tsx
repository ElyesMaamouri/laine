"use client";

import { useState } from "react";
import AdminShell, { useAdmin } from "@/components/admin/AdminShell";
import Field from "@/components/Field";
import { deleteStaff, saveStaff, type StaffInput } from "../actions";
import { ALL_PERMISSIONS, PERMISSIONS, type Permission } from "@/lib/permissions";

const empty: StaffInput = { name: "", email: "", password: "", permissions: ["commandes"], active: true };
const fr = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "jamais";

export default function Page() {
  return (
    <AdminShell title="Employés et accès">
      <Staff />
    </AdminShell>
  );
}

function Staff() {
  const { data, reload } = useAdmin();
  const [editing, setEditing] = useState<{ id: string | null; f: StaffInput } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!data) return null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    const r = await saveStaff(editing.f, editing.id);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setEditing(null);
    await reload();
  };
  const toggle = (p: Permission) =>
    editing &&
    setEditing({
      ...editing,
      f: { ...editing.f, permissions: editing.f.permissions.includes(p) ? editing.f.permissions.filter((x) => x !== p) : [...editing.f.permissions, p] },
    });

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted">
            Chaque employé se connecte sur <strong>/admin</strong> avec son e-mail et ne voit que les sections cochées.
          </p>
          <button
            onClick={() => {
              setError("");
              setEditing({ id: null, f: structuredClone(empty) });
            }}
            className="ml-auto rounded-full bg-ink px-4 py-2 text-sm text-paper hover:bg-black"
          >
            + Ajouter un employé
          </button>
        </div>

        <ul className="space-y-3">
          <li className="rounded-2xl border border-line bg-white p-5">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-ink font-medium text-paper">P</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">Propriétaire</p>
                <p className="text-xs text-muted">Tous les droits · identifiants dans les variables ADMIN_EMAIL / ADMIN_PASSWORD</p>
              </div>
            </div>
          </li>
          {data.staff.map((s) => (
            <li key={s.id} className={`rounded-2xl border border-line bg-white p-5 ${s.active ? "" : "opacity-60"}`}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-mist font-medium">{s.name.charAt(0).toUpperCase()}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {s.name} {!s.active && <span className="ml-1 rounded-full bg-neutral-200 px-2 py-0.5 text-[10px] uppercase">désactivé</span>}
                  </p>
                  <p className="text-xs text-muted">
                    {s.email} · dernière connexion : {fr(s.lastLoginAt)}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setError("");
                    setEditing({ id: s.id, f: { name: s.name, email: s.email, password: "", permissions: [...s.permissions], active: s.active } });
                  }}
                  className="rounded-full border border-line px-3 py-1.5 text-xs hover:border-ink"
                >
                  Modifier
                </button>
                <button
                  onClick={async () => {
                    if (!confirm(`Supprimer le compte de ${s.name} ? Il ne pourra plus se connecter.`)) return;
                    await deleteStaff(s.id);
                    await reload();
                  }}
                  className="rounded-full px-3 py-1.5 text-xs text-clay hover:bg-clay/10"
                >
                  Supprimer
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {s.permissions.map((p) => (
                  <span key={p} className="rounded-full bg-mist px-2.5 py-1 text-[11px]">
                    {PERMISSIONS[p]}
                  </span>
                ))}
              </div>
            </li>
          ))}
          {data.staff.length === 0 && (
            <li className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">
              Aucun employé pour l&apos;instant. Ajoutez par exemple un préparateur de commandes avec le seul droit « Commandes ».
            </li>
          )}
        </ul>
      </div>

      <div>
        {editing ? (
          <form onSubmit={save} noValidate className="sticky top-24 space-y-4 rounded-2xl border border-line bg-white p-5">
            <h2 className="font-medium">{editing.id ? "Modifier l'employé" : "Nouvel employé"}</h2>
            <Field label="Nom" value={editing.f.name} onChange={(e) => setEditing({ ...editing, f: { ...editing.f, name: e.target.value } })} />
            <Field
              label="E-mail de connexion"
              type="email"
              autoComplete="off"
              value={editing.f.email}
              onChange={(e) => setEditing({ ...editing, f: { ...editing.f, email: e.target.value } })}
            />
            <Field
              label={editing.id ? "Nouveau mot de passe (laisser vide pour ne pas changer)" : "Mot de passe provisoire (8 caractères min.)"}
              type="password"
              autoComplete="new-password"
              value={editing.f.password ?? ""}
              onChange={(e) => setEditing({ ...editing, f: { ...editing.f, password: e.target.value } })}
            />
            <fieldset>
              <div className="mb-2 flex items-center justify-between">
                <legend className="text-sm font-medium">Droits d&apos;accès</legend>
                <button
                  type="button"
                  onClick={() =>
                    setEditing({ ...editing, f: { ...editing.f, permissions: editing.f.permissions.length === ALL_PERMISSIONS.length ? [] : [...ALL_PERMISSIONS] } })
                  }
                  className="text-xs underline underline-offset-2"
                >
                  {editing.f.permissions.length === ALL_PERMISSIONS.length ? "Tout décocher" : "Tout cocher"}
                </button>
              </div>
              <div className="space-y-1.5">
                {ALL_PERMISSIONS.map((p) => (
                  <label key={p} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-mist">
                    <input type="checkbox" checked={editing.f.permissions.includes(p)} onChange={() => toggle(p)} />
                    {PERMISSIONS[p]}
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">La gestion des employés reste réservée au propriétaire.</p>
            </fieldset>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editing.f.active} onChange={(e) => setEditing({ ...editing, f: { ...editing.f, active: e.target.checked } })} />
              Compte actif (décocher pour bloquer l&apos;accès sans supprimer)
            </label>
            {error && <p className="rounded-lg bg-clay/10 px-3 py-2 text-sm text-clay">{error}</p>}
            <div className="flex gap-2">
              <button disabled={busy} className="h-11 flex-1 rounded-full bg-ink text-sm font-medium text-paper disabled:opacity-50">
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
              <li>Créez le compte avec un mot de passe provisoire et transmettez-le à l&apos;employé.</li>
              <li>Il peut ensuite le changer dans « Mon profil ».</li>
              <li>Un compte désactivé ou supprimé perd l&apos;accès immédiatement.</li>
              <li>Un employé ne reçoit que les données de ses sections (pas les clients s&apos;il n&apos;a que « Produits », par exemple).</li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
