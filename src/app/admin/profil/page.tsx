"use client";

import { useState } from "react";
import AdminShell, { useAdmin } from "@/components/admin/AdminShell";
import Field from "@/components/Field";
import { updateMyProfile } from "../actions";
import { PERMISSIONS } from "@/lib/permissions";

export default function Page() {
  return (
    <AdminShell title="Mon profil">
      <Profile />
    </AdminShell>
  );
}

function Profile() {
  const { data, reload } = useAdmin();
  const [name, setName] = useState(data?.me.name ?? "");
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!data) return null;
  const { me } = data;

  if (me.kind === "owner")
    return (
      <div className="max-w-xl space-y-3 rounded-2xl border border-line bg-white p-6 text-sm">
        <p className="font-display text-2xl">Compte propriétaire</p>
        <p>
          E-mail : <strong>{me.email}</strong>
        </p>
        <p className="text-muted">
          Ce compte a tous les droits. Son e-mail et son mot de passe se changent dans Vercel (Settings → Environment Variables :
          ADMIN_EMAIL / ADMIN_PASSWORD), puis en redéployant le site.
        </p>
      </div>
    );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await updateMyProfile({ name, currentPassword, newPassword });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setCurrent("");
    setNew("");
    setMsg({ ok: true, text: newPassword ? "Profil et mot de passe mis à jour." : "Profil mis à jour." });
    await reload();
  };

  return (
    <div className="grid max-w-4xl gap-6 md:grid-cols-[1fr_280px]">
      <form onSubmit={submit} noValidate className="space-y-4 rounded-2xl border border-line bg-white p-6">
        <Field label="Nom" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        <Field label="E-mail de connexion" value={me.email} disabled readOnly />
        <fieldset className="space-y-4 border-t border-line pt-4">
          <legend className="text-sm font-medium">Changer de mot de passe (facultatif)</legend>
          <Field label="Mot de passe actuel" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} />
          <Field label="Nouveau mot de passe (8 caractères min.)" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNew(e.target.value)} />
        </fieldset>
        {msg && <p className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-green-50 text-green-800" : "bg-clay/10 text-clay"}`}>{msg.text}</p>}
        <button disabled={busy} className="h-11 rounded-full bg-ink px-6 text-sm font-medium text-paper disabled:opacity-50">
          {busy ? "Enregistrement…" : "Enregistrer"}
        </button>
      </form>
      <aside className="h-fit rounded-2xl border border-line bg-white p-5 text-sm">
        <p className="font-medium">Mes accès</p>
        <ul className="mt-2 space-y-1 text-muted">
          {me.permissions.map((p) => (
            <li key={p}>✓ {PERMISSIONS[p]}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">Seul le propriétaire peut modifier vos droits.</p>
      </aside>
    </div>
  );
}
