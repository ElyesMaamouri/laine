/**
 * Fenêtres modales (popups) gérées dans /admin/modales : message, image et bouton,
 * affichées sur les pages choisies, avec une fréquence et des dates.
 */
export type Popup = {
  id: string;
  /** nom interne (admin) */
  name: string;
  title: string;
  text: string;
  image?: string;
  ctaLabel?: string;
  ctaHref?: string;
  /**
   * Pages ciblées : "*" (toutes), "/" (accueil), "/produit/*", "/categorie/*", "/categorie/femme",
   * "/panier", "/pages/*"… (une adresse exacte, ou un préfixe terminé par « * »)
   */
  pages: string[];
  /** affichage après N secondes */
  delay: number;
  /** "always" à chaque page, "session" une fois par visite, "once" une seule fois par visiteur */
  frequency: "always" | "session" | "once";
  active: boolean;
  /** AAAA-MM-JJ, facultatifs */
  startsAt?: string;
  endsAt?: string;
  updatedAt: string;
};

/** Raccourcis proposés dans l'admin */
export const PAGE_PRESETS: [string, string][] = [
  ["*", "Toutes les pages"],
  ["/", "Accueil"],
  ["/produit/*", "Fiches produit"],
  ["/categorie/*", "Pages catégorie"],
  ["/panier", "Panier"],
  ["/commande", "Commande (paiement)"],
  ["/pages/*", "Pages d'information (CGV…)"],
  ["/compte", "Mon compte"],
];

export const FREQUENCIES: Record<Popup["frequency"], string> = {
  session: "Une fois par visite",
  once: "Une seule fois par visiteur",
  always: "À chaque page vue",
};

export function matchesPage(popup: Pick<Popup, "pages">, path: string) {
  return popup.pages.some((rule) => {
    if (rule === "*") return true;
    if (rule.endsWith("*")) return path.startsWith(rule.slice(0, -1));
    return path === rule || path === `${rule}/`;
  });
}

export function popupLive(p: Popup, today: string) {
  if (!p.active) return false;
  if (p.startsAt && today < p.startsAt) return false;
  if (p.endsAt && today > p.endsAt) return false;
  return true;
}

/** Nettoie une règle saisie à la main : doit commencer par « / » (ou être « * ») */
export function cleanRule(r: string) {
  const t = r.trim();
  if (t === "*") return t;
  if (!t.startsWith("/") || t.startsWith("//") || /\s/.test(t)) return null;
  return t.slice(0, 120);
}
