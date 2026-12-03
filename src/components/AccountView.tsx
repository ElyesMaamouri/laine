"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import StatusBadge from "./admin/StatusBadge";
import Pagination, { usePaged } from "./Pagination";
import { useAuth, type PublicUser } from "./AuthProvider";
import { formatPrice } from "@/lib/products";
import OrderTimeline from "./OrderTimeline";
import { OrderThumb, type OrderLine } from "./OrderItem";
import Field from "./Field";

type Status = "nouvelle" | "confirmée" | "expédiée" | "livrée" | "annulée";
type OrderRow = {
  id: string;
  number: string;
  total: number;
  createdAt: string;
  status: Status;
  history?: { status: Status; at: string }[];
  items: OrderLine[];
};

export default function AccountView() {
  const { user, loading, logout, setUser } = useAuth();
  const [editProfile, setEditProfile] = useState(false);
  const router = useRouter();
  const [orders, setOrders] = useState<OrderRow[] | null>(null);

  const load = useCallback(() => {
    fetch("/api/orders")
      .then((r) => r.json())
      .then((d) => setOrders(d.orders ?? []))
      .catch(() => setOrders([]));
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/connexion?suite=/compte");
      return;
    }
    load();
  }, [user, loading, router, load]);

  if (loading || !user) return <p className="px-4 py-20 text-center text-sm text-muted">Chargement…</p>;

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl">Bonjour {user.name.split(" ")[0]}</h1>
          <p className="mt-1 text-sm text-muted">{user.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setEditProfile(!editProfile)}
            aria-expanded={editProfile}
            className={`rounded-full border px-4 py-2 text-sm ${editProfile ? "border-ink bg-ink text-paper" : "border-line hover:border-ink"}`}
          >
            Mon profil
          </button>
          <Link href="/favoris" className="rounded-full border border-line px-4 py-2 text-sm hover:border-ink">
            Mes favoris
          </Link>
          <button
            onClick={async () => {
              await logout();
              router.push("/");
            }}
            className="rounded-full border border-line px-4 py-2 text-sm hover:border-ink"
          >
            Se déconnecter
          </button>
        </div>
      </div>

      {editProfile && <ProfileForm user={user} onSaved={(u) => setUser(u)} onClose={() => setEditProfile(false)} />}

      <h2 className="mt-12 mb-4 font-display text-2xl">Mes commandes</h2>
      {orders === null && <p className="text-sm text-muted">Chargement…</p>}
      {orders?.length === 0 && (
        <p className="text-sm text-muted">
          Aucune commande sur ce compte pour l&apos;instant.{" "}
          <Link href="/#collection" className="text-ink underline underline-offset-4">
            Voir la collection
          </Link>
        </p>
      )}
      {orders && orders.length > 0 && <Orders orders={orders} />}

      <ClaimOrder onDone={load} />
    </div>
  );
}

/** Profil du client : coordonnées de livraison par défaut et mot de passe */
function ProfileForm({ user, onSaved, onClose }: { user: PublicUser; onSaved: (u: PublicUser) => void; onClose: () => void }) {
  const [f, setF] = useState({
    name: user.name,
    phone: user.phone ?? "",
    address: user.address ?? "",
    city: user.city ?? "",
    zip: user.zip ?? "",
    currentPassword: "",
    newPassword: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setMsg("");
    const r = await fetch("/api/auth/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) {
      setErrors(d.errors ?? {});
      if (d.error) setMsg(d.error);
      return;
    }
    onSaved(d.user);
    setF((x) => ({ ...x, currentPassword: "", newPassword: "" }));
    setMsg(d.passwordChanged ? "Profil et mot de passe mis à jour." : "Profil mis à jour.");
  };

  return (
    <form onSubmit={submit} noValidate className="mt-8 space-y-4 rounded-2xl border border-line bg-white p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl">Mon profil</h2>
        <button type="button" onClick={onClose} className="text-sm text-muted hover:text-ink" aria-label="Fermer le profil">
          ✕
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom complet" value={f.name} onChange={set("name")} error={errors.name} autoComplete="name" />
        <Field label="E-mail (identifiant)" value={user.email} disabled readOnly />
        <Field label="Téléphone" type="tel" value={f.phone} onChange={set("phone")} error={errors.phone} autoComplete="tel" />
        <Field label="Adresse" value={f.address} onChange={set("address")} autoComplete="street-address" />
        <Field label="Ville" value={f.city} onChange={set("city")} autoComplete="address-level2" />
        <Field label="Code postal" value={f.zip} onChange={set("zip")} autoComplete="postal-code" />
      </div>
      <p className="text-xs text-muted">Ces coordonnées pré-remplissent vos prochaines commandes.</p>

      <fieldset className="space-y-4 border-t border-line pt-4">
        <legend className="text-sm font-medium">Changer de mot de passe (facultatif)</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mot de passe actuel" type="password" autoComplete="current-password" value={f.currentPassword} onChange={set("currentPassword")} error={errors.currentPassword} />
          <Field label="Nouveau mot de passe (8 caractères min.)" type="password" autoComplete="new-password" value={f.newPassword} onChange={set("newPassword")} error={errors.newPassword} />
        </div>
      </fieldset>

      {msg && <p className={`text-sm ${Object.keys(errors).length ? "text-clay" : "text-green-700"}`}>{msg}</p>}
      <button disabled={busy} className="h-11 rounded-full bg-ink px-6 text-sm font-medium text-paper disabled:opacity-50">
        {busy ? "Enregistrement…" : "Enregistrer"}
      </button>
    </form>
  );
}

const IN_PROGRESS: Status[] = ["nouvelle", "confirmée", "expédiée"];
const PER_PAGE = 10;
const day = (iso: string, month: "short" | "long" = "short") => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month, year: "numeric" });

/**
 * Commandes du client : résumé, commandes en cours mises en avant (avec le suivi),
 * puis historique compact filtrable et paginé (au lieu d'une longue liste de cartes).
 */
function Orders({ orders }: { orders: OrderRow[] }) {
  const [tab, setTab] = useState<"toutes" | "livrée" | "annulée">("toutes");
  const [q, setQ] = useState("");
  const [year, setYear] = useState("toutes");

  const current = orders.filter((o) => IN_PROGRESS.includes(o.status));
  const past = orders.filter((o) => !IN_PROGRESS.includes(o.status));
  const spent = orders.filter((o) => o.status !== "annulée").reduce((s, o) => s + o.total, 0);
  const years = useMemo(() => [...new Set(past.map((o) => o.createdAt.slice(0, 4)))].sort().reverse(), [past]);

  const list = past.filter(
    (o) =>
      (tab === "toutes" || o.status === tab) &&
      (year === "toutes" || o.createdAt.startsWith(year)) &&
      `${o.number} ${o.items.map((i) => i.name).join(" ")}`.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const paged = usePaged(list, PER_PAGE, `${tab}|${q}|${year}`);
  const count = (s: Status) => past.filter((o) => o.status === s).length;

  return (
    <div className="space-y-10">
      {/* résumé */}
      <div className="grid grid-cols-3 gap-3">
        {[
          ["Commandes", String(orders.length)],
          ["En cours", String(current.length)],
          ["Total dépensé", formatPrice(spent)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-line bg-white px-4 py-4">
            <p className="text-lg font-medium sm:text-2xl">{value}</p>
            <p className="text-xs text-muted">{label}</p>
          </div>
        ))}
      </div>

      {/* en cours : suivi détaillé */}
      {current.length > 0 && (
        <section>
          <h3 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted">En cours ({current.length})</h3>
          <ul className="space-y-3">
            {current.map((o) => (
              <li key={o.id} className="rounded-2xl border border-line bg-white">
                <Link href={`/commande/confirmation?id=${o.id}`} className="block p-5 hover:bg-mist/50">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">Commande {o.number}</p>
                      <p className="text-xs text-muted">Passée le {day(o.createdAt, "long")}</p>
                    </div>
                    <p className="font-medium">{formatPrice(o.total)}</p>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {o.items.map((i) => (
                      <li key={`${i.productId}-${i.variantId}-${i.size}`} className="flex items-center gap-3 text-sm">
                        <OrderThumb line={i} className="h-12 w-10" />
                        <span className="min-w-0">
                          <span className="block truncate">{i.name}</span>
                          <span className="text-xs text-muted">
                            {i.variant} · Taille {i.size}
                            {i.qty > 1 ? ` · ×${i.qty}` : ""}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4">
                    <OrderTimeline status={o.status} createdAt={o.createdAt} history={o.history} compact />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* historique compact */}
      {past.length > 0 && (
        <section id="historique" className="scroll-mt-28">
          <h3 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted">Historique</h3>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {(
              [
                ["toutes", `Toutes (${past.length})`],
                ["livrée", `Livrées (${count("livrée")})`],
                ["annulée", `Annulées (${count("annulée")})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`rounded-full border px-3 py-1.5 text-sm ${tab === k ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-ink"}`}
              >
                {label}
              </button>
            ))}
            {years.length > 1 && (
              <select value={year} onChange={(e) => setYear(e.target.value)} aria-label="Année" className="h-9 rounded-full border border-line bg-white px-3 text-sm">
                <option value="toutes">Toutes les années</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="N° ou article…"
              aria-label="Rechercher une commande"
              className="h-9 min-w-0 flex-1 rounded-full border border-line bg-white px-4 text-sm outline-none focus:border-ink sm:max-w-56"
            />
          </div>

          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
            {paged.items.map((o) => {
              const n = o.items.reduce((s, i) => s + i.qty, 0);
              return (
                <li key={o.id}>
                  <Link href={`/commande/confirmation?id=${o.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-mist/50 sm:grid-cols-[110px_1fr_auto_90px_16px]">
                    <span className="text-xs text-muted sm:text-sm">{day(o.createdAt)}</span>
                    <span className="order-3 col-span-2 min-w-0 truncate text-sm sm:order-none sm:col-span-1">
                      <span className="font-medium">{o.number}</span>
                      <span className="text-muted">
                        {" "}· {n} article{n > 1 ? "s" : ""} · {o.items.map((i) => `${i.name} (${i.variant}, ${i.size})`).join(", ")}
                      </span>
                    </span>
                    <span className="hidden sm:block">
                      <StatusBadge status={o.status} />
                    </span>
                    <span className="text-right text-sm font-medium">
                      {formatPrice(o.total)}
                      <span className="ml-2 sm:hidden">
                        <StatusBadge status={o.status} />
                      </span>
                    </span>
                    <span aria-hidden className="hidden text-muted sm:block">›</span>
                  </Link>
                </li>
              );
            })}
            {list.length === 0 && <li className="p-6 text-center text-sm text-muted">Aucune commande ne correspond.</li>}
          </ul>
          <Pagination page={paged.page} pages={paged.pages} onChange={paged.setPage} total={paged.total} perPage={PER_PAGE} scrollTo="historique" />
        </section>
      )}
    </div>
  );
}

/** Rattacher une commande passée sans compte (numéro + téléphone) */
function ClaimOrder({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await fetch("/api/orders/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ number, phone }),
    });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: d.error ?? "Rattachement impossible." });
    setMsg({ ok: true, text: `Commande ${number} ajoutée à votre compte.` });
    setNumber("");
    setPhone("");
    onDone();
  };

  return (
    <div className="mt-10 rounded-2xl border border-dashed border-line p-5">
      {!open ? (
        <button onClick={() => setOpen(true)} className="text-sm underline underline-offset-4">
          Vous avez commandé sans être connecté ? Ajoutez la commande à votre compte
        </button>
      ) : (
        <form onSubmit={submit} className="space-y-3" noValidate>
          <p className="text-sm">
            Saisissez le numéro de commande et le téléphone indiqué lors de la commande. L&apos;e-mail de la commande doit être celui de ce
            compte.
          </p>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field label="N° de commande" placeholder="MA-1024" value={number} onChange={(e) => setNumber(e.target.value.toUpperCase())} />
            <Field label="Téléphone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <button disabled={busy || !number || !phone} className="h-11 rounded-full bg-ink px-5 text-sm font-medium text-paper disabled:opacity-40">
              {busy ? "…" : "Ajouter"}
            </button>
          </div>
        </form>
      )}
      {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-green-700" : "text-clay"}`}>{msg.text}</p>}
    </div>
  );
}
