/**
 * Soldes automatiques par catégorie (sans code) : % ou montant fixe, entre deux dates (heure de Paris, bornes incluses).
 * Le prix soldé est appliqué partout : cartes, fiche, panier, et recalculé côté serveur à la commande.
 * Si plusieurs soldes concernent un produit, la plus avantageuse pour le client est retenue.
 */
import type { Product } from "./products";
import { parisToday } from "./promos";

export type Sale = {
  id: string;
  name: string;
  /** slugs des catégories concernées */
  categories: string[];
  type: "percent" | "fixed";
  value: number;
  /** AAAA-MM-JJ */
  startsAt: string;
  endsAt: string;
  active: boolean;
  createdAt: string;
};

export type SaleState = "active" | "programmée" | "terminée" | "désactivée";

export function saleState(s: Sale, today = parisToday()): SaleState {
  if (!s.active) return "désactivée";
  if (today < s.startsAt) return "programmée";
  if (today > s.endsAt) return "terminée";
  return "active";
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Prix soldé d'un produit (prix de base = prix saisi dans l'admin) */
export function salePrice(p: Product, s: Sale) {
  const price = s.type === "percent" ? p.price * (1 - s.value / 100) : p.price - s.value;
  return Math.max(0, round(price));
}

export function checkSaleInput(s: Sale): string | null {
  if (s.name.trim().length < 2) return "Donnez un nom à la promotion (ex : Soldes d'hiver).";
  if (!s.categories.length) return "Choisissez au moins une catégorie.";
  if (!(s.value > 0)) return "La remise doit être supérieure à 0.";
  if (s.type === "percent" && s.value >= 100) return "Une remise en % doit être inférieure à 100.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.startsAt) || !/^\d{4}-\d{2}-\d{2}$/.test(s.endsAt)) return "Dates invalides.";
  if (s.endsAt < s.startsAt) return "La date de fin doit être après la date de début.";
  return null;
}

/**
 * Applique les soldes en cours au catalogue : prix réduit, ancien prix barré et badge « -x % ».
 * Le prix barré est le prix pratiqué juste avant les soldes (prix de référence), pas un ancien prix plus élevé.
 */
export function applySales(products: Product[], sales: Sale[], today = parisToday()): Product[] {
  const running = sales.filter((s) => saleState(s, today) === "active");
  if (!running.length) return products;
  return products.map((p) => {
    const best = running
      .filter((s) => s.categories.some((c) => p.tags.includes(c)))
      .map((s) => ({ s, price: salePrice(p, s) }))
      .sort((a, b) => a.price - b.price)[0];
    if (!best || best.price >= p.price) return p;
    const old = p.price;
    return { ...p, price: best.price, oldPrice: old, badge: `-${Math.round((1 - best.price / old) * 100)}%`, sale: best.s.name };
  });
}
