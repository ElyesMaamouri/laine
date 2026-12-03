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
   * "/panier", "/pages/*"… (une adresse exacte, ou un préfixe terminé par « * »),
   * ou "cat:<slug>" : la page de cette catégorie et les fiches de ses produits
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

/**
 * La modale doit-elle s'afficher sur cette adresse ?
 * `productTags` donne les catégories d'un produit (pour les règles « cat:… » sur les fiches produit).
 */
export function matchesPage(popup: Pick<Popup, "pages">, path: string, productTags?: (id: string) => string[] | undefined) {
  return popup.pages.some((rule) => {
    if (rule === "*") return true;
    if (rule.startsWith("cat:")) {
      const slug = rule.slice(4);
      if (path === `/categorie/${slug}`) return true;
      const m = path.match(/^\/produit\/([^/?#]+)/);
      return !!m && !!productTags?.(decodeURIComponent(m[1]))?.includes(slug);
    }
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
  if (/^cat:[a-z0-9-]{1,60}$/.test(t)) return t;
  if (!t.startsWith("/") || t.startsWith("//") || /\s/.test(t)) return null;
  return t.slice(0, 120);
}

/** Trois modales d'exemple (textes vrais pour la boutique : pas de fausse promo ni de faux compteur) */
export function demoPopups(categorySlug: string, categoryName: string): Omit<Popup, "id" | "updatedAt">[] {
  return [
    {
      name: "Exemple · Bienvenue (accueil)",
      title: "Essayez avant d'acheter",
      text: "Activez votre caméra sur une fiche produit pour voir le pull sur vous en direct, avant de choisir votre taille.",
      ctaLabel: "Voir les pulls",
      ctaHref: "/#collection",
      pages: ["/"],
      delay: 3,
      frequency: "session",
      active: true,
    },
    {
      name: `Exemple · Catégorie ${categoryName}`,
      title: `Collection ${categoryName}`,
      text: "Cliquez sur les pastilles pour voir chaque coloris, puis essayez le modèle en direct avec votre caméra.",
      ctaLabel: "Voir toute la collection",
      ctaHref: `/categorie/${categorySlug}`,
      pages: [`cat:${categorySlug}`],
      delay: 4,
      frequency: "session",
      active: true,
    },
    {
      name: "Exemple · Rassurance panier",
      title: "Paiement à la livraison",
      text: "Vous ne payez qu'à la réception de votre colis.",
      ctaLabel: "Suivre une commande",
      ctaHref: "/suivi",
      pages: ["/panier"],
      delay: 2,
      frequency: "once",
      active: true,
    },
  ];
}
