"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { adminCheck, adminLogout, getAdminData } from "@/app/admin/actions";
import { applySettings } from "@/lib/settings";
import { allowed as can, permissionFor } from "@/lib/permissions";

type AdminData = Awaited<ReturnType<typeof getAdminData>>;
const Ctx = createContext<{ data: AdminData | null; reload: () => Promise<void> }>({ data: null, reload: async () => {} });
export const useAdmin = () => useContext(Ctx);

/**
 * Données gardées en mémoire entre les pages de l'admin : le menu et le contenu s'affichent
 * tout de suite en changeant de page, puis sont actualisés en arrière-plan.
 * (Vidé par le rechargement complet à la déconnexion.)
 */
let cached: AdminData | null = null;

const NAV = [
  ["/admin", "Tableau de bord", "▦"],
  ["/admin/produits", "Produits", "◫"],
  ["/admin/categories", "Catégories", "▤"],
  ["/admin/commandes", "Commandes", "☰"],
  ["/admin/clients", "Clients", "☺"],
  ["/admin/promos", "Codes promo", "%"],
  ["/admin/soldes", "Soldes par catégorie", "↘"],
  ["/admin/pages", "Pages", "§"],
  ["/admin/avis", "Avis clients", "★"],
  ["/admin/parametres", "Paramètres", "⚙"],
  ["/admin/employes", "Employés et accès", "⚇"],
] as const;

/** Cadre du tableau de bord : vérifie la session admin, charge les données, affiche le menu */
export default function AdminShell({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const search = useSearchParams();
  const [data, setData] = useState<AdminData | null>(cached);
  const [allowed, setAllowed] = useState<boolean | null>(cached ? true : null);
  const [menu, setMenu] = useState(false);

  const reload = useCallback(async () => {
    try {
      const d = await getAdminData();
      applySettings(d.settings); // devise à jour dans l'admin juste après un changement
      cached = d;
      setData(d);
    } catch {
      cached = null;
      router.replace("/admin/connexion");
    }
  }, [router]);

  useEffect(() => {
    adminCheck().then((ok) => {
      setAllowed(ok);
      if (!ok) cached = null;
      if (!ok) router.replace(`/admin/connexion?suite=${encodeURIComponent(path ?? "/admin")}`);
      else reload();
    });
  }, [router, path, reload]);

  // menu ouvert : Échap pour fermer, et la page derrière ne défile plus
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [menu]);

  if (!allowed)
    return (
      <p data-admin-root className="p-10 text-center text-sm text-muted">
        Vérification de l&apos;accès…
      </p>
    );

  const newOrders = data?.orders.filter((o) => o.status === "nouvelle").length ?? 0;
  const pendingReviews = data?.reviews.filter((r) => r.status === "en attente").length ?? 0;

  return (
    <Ctx.Provider value={{ data, reload }}>
      <div data-admin-root className="min-h-screen bg-[#f3f1ec] lg:grid lg:grid-cols-[240px_1fr]">
        {/* fond sombre derrière le menu (mobile / tablette) */}
        <div
          onClick={() => setMenu(false)}
          aria-hidden
          className={`fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] transition-opacity duration-300 lg:hidden ${
            menu ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        />

        {/* menu latéral : tiroir qui glisse depuis la gauche sur mobile, fixe sur grand écran */}
        <aside
          id="admin-menu"
          aria-label="Menu d'administration"
          className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-ink text-paper shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-auto lg:max-w-none lg:translate-x-0 lg:shadow-none ${
            menu ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-full flex-col overflow-y-auto p-5">
            <div className="flex items-center justify-between">
              <Link href="/admin" onClick={() => setMenu(false)} className="font-display text-2xl">
                Lainé<span className="text-clay">.</span> <span className="align-middle text-xs font-sans text-white/50">admin</span>
              </Link>
              <button
                onClick={() => setMenu(false)}
                className="grid h-9 w-9 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white lg:hidden"
                aria-label="Fermer le menu"
              >
                ✕
              </button>
            </div>
            <nav className="mt-8 flex flex-col gap-1 text-sm">
              {NAV.filter(([href]) => href === "/admin" || can(data?.me, permissionFor(href))).map(([href, label, icon]) => {
                const on = href === "/admin" ? path === "/admin" : path?.startsWith(href);
                const item = "flex items-center gap-3 rounded-lg px-3 py-2.5 transition";
                if (href === "/admin/pages") return <PagesMenu key={href} icon={icon} label={label} path={path} current={search.get("page")} pages={data?.pages ?? []} close={() => setMenu(false)} />;
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMenu(false)}
                    className={`${item} ${on ? "bg-white/15" : "text-white/70 hover:bg-white/10 hover:text-white"}`}
                  >
                    <span aria-hidden>{icon}</span>
                    <span className="flex-1">{label}</span>
                    {href === "/admin/avis" && pendingReviews > 0 && <span className="rounded-full bg-clay px-2 text-xs">{pendingReviews}</span>}
                    {href === "/admin/commandes" && newOrders > 0 && (
                      <span className="rounded-full bg-clay px-2 text-xs">{newOrders}</span>
                    )}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-auto space-y-1 pt-8 text-sm">
              {data && (
                <Link
                  href="/admin/profil"
                  onClick={() => setMenu(false)}
                  className={`mb-2 flex items-center gap-3 rounded-lg px-3 py-2 ${path === "/admin/profil" ? "bg-white/15" : "hover:bg-white/10"}`}
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 font-medium">{data.me.name.charAt(0).toUpperCase()}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-white">{data.me.name}</span>
                    <span className="block text-xs text-white/50">{data.me.kind === "owner" ? "Propriétaire" : "Employé"} · Mon profil</span>
                  </span>
                </Link>
              )}
              <Link href="/" target="_blank" className="block rounded-lg px-3 py-2 text-white/70 hover:bg-white/10 hover:text-white">
                ↗ Voir la boutique
              </Link>
              <button
                onClick={async () => {
                  await adminLogout();
                  // rechargement complet : aucun écran de la session précédente ne reste en mémoire
                  window.location.replace("/admin/connexion");
                }}
                className="w-full rounded-lg px-3 py-2 text-left text-white/70 hover:bg-white/10 hover:text-white"
              >
                ⎋ Déconnexion
              </button>
            </div>
          </div>
        </aside>

        {/* contenu */}
        <div className="min-w-0">
          <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-[#f3f1ec]/90 px-4 py-4 backdrop-blur sm:px-8">
            <button
              className="group grid h-10 w-10 place-items-center rounded-xl border border-line bg-white hover:border-ink lg:hidden"
              onClick={() => setMenu(true)}
              aria-expanded={menu}
              aria-controls="admin-menu"
              aria-label="Ouvrir le menu"
            >
              <span className="flex w-5 flex-col gap-[5px]" aria-hidden>
                <span className="h-0.5 w-full rounded bg-ink" />
                <span className="h-0.5 w-3/4 rounded bg-ink transition-all group-hover:w-full" />
                <span className="h-0.5 w-full rounded bg-ink" />
              </span>
            </button>
            <h1 className="flex-1 font-display text-2xl sm:text-3xl">{title}</h1>
            {action}
          </header>
          <main className="px-4 py-6 sm:px-8">
            {!data ? (
              <p className="text-sm text-muted">Chargement…</p>
            ) : can(data.me, permissionFor(path ?? "")) ? (
              children
            ) : (
              <div className="mx-auto max-w-md rounded-2xl border border-line bg-white p-8 text-center">
                <p className="font-display text-2xl">Accès non autorisé</p>
                <p className="mt-2 text-sm text-muted">
                  Votre compte n&apos;a pas le droit d&apos;ouvrir cette page. Demandez au propriétaire de la boutique de vous l&apos;accorder.
                </p>
                <Link href="/admin" className="mt-5 inline-block rounded-full bg-ink px-5 py-2.5 text-sm text-paper">
                  Retour au tableau de bord
                </Link>
              </div>
            )}
          </main>
        </div>
      </div>
    </Ctx.Provider>
  );
}

/** Groupe « Pages » du menu : page d'accueil + chaque page d'information (CGV, mentions…) */
function PagesMenu({
  icon,
  label,
  path,
  current,
  pages,
  close,
}: {
  icon: string;
  label: string;
  path: string | null;
  current: string | null;
  pages: AdminData["pages"];
  close: () => void;
}) {
  const inside = !!path && (path.startsWith("/admin/pages") || path.startsWith("/admin/accueil") || path.startsWith("/admin/modales"));
  const [open, setOpen] = useState(inside);
  const sub = (on: boolean) => `block truncate rounded-md px-3 py-1.5 transition ${on ? "bg-white/15 text-white" : "text-white/60 hover:bg-white/10 hover:text-white"}`;
  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition ${inside ? "text-white" : "text-white/70 hover:bg-white/10 hover:text-white"}`}
      >
        <span aria-hidden>{icon}</span>
        <span className="flex-1">{label}</span>
        <span aria-hidden className={`text-xs transition-transform ${open ? "rotate-90" : ""}`}>›</span>
      </button>
      <div className={`grid transition-[grid-template-rows] duration-300 ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="overflow-hidden">
          <div className="ml-5 mt-1 space-y-0.5 border-l border-white/15 pl-2 text-[13px]">
            <Link href="/admin/accueil" onClick={close} className={sub(path === "/admin/accueil")}>
              Page d&apos;accueil
            </Link>
            {pages.map((p) => (
              <Link key={p.slug} href={`/admin/pages?page=${p.slug}`} onClick={close} className={sub(path === "/admin/pages" && current === p.slug)}>
                {p.title}
              </Link>
            ))}
            <Link href="/admin/pages" onClick={close} className={sub(path === "/admin/pages" && !current)}>
              Toutes les pages · ajouter
            </Link>
            <Link href="/admin/modales" onClick={close} className={sub(path === "/admin/modales")}>
              Modales (popups)
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
