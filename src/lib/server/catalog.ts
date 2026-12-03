/**
 * Lecture du catalogue (produits + catégories), mise en cache.
 * Les actions de l'admin appellent updateTag(CATALOG_TAG) pour rafraîchir la boutique.
 */
import "server-only";
import { cacheTag } from "next/cache";
import { read } from "./db";
import type { Catalog } from "../categories";
import { applySales } from "../sales";
import { parisToday } from "../promos";
import { popupLive } from "../popups";

export const CATALOG_TAG = "catalog";

/** Catalogue public : prix soldés appliqués (le cache se renouvelle de lui-même, ~15 min, pour suivre les dates) */
export async function getCatalog(): Promise<Catalog> {
  "use cache";
  cacheTag(CATALOG_TAG);
  return read((d) => ({ ...d.catalog, products: applySales(d.catalog.products, d.sales) }));
}

/** Modales actives aujourd'hui (le filtrage par page se fait côté navigateur) */
export async function getPopups() {
  "use cache";
  cacheTag(CATALOG_TAG);
  const today = parisToday();
  return read((d) => d.popups.filter((p) => popupLive(p, today)));
}

/** Paramètres de la boutique (devise, WhatsApp, livraison) */
export async function getSettings() {
  "use cache";
  cacheTag(CATALOG_TAG);
  return read((d) => d.settings);
}

/** Sections de la page d'accueil (même étiquette de cache : rafraîchies avec l'admin) */
export async function getHome() {
  "use cache";
  cacheTag(CATALOG_TAG);
  return read((d) => d.home);
}

/** Pages d'information (CGV, mentions légales…) */
export async function getPages() {
  "use cache";
  cacheTag(CATALOG_TAG);
  return read((d) => d.pages);
}

/** Notes moyennes par produit + avis mis en avant (uniquement les avis publiés) */
export async function getReviewStats() {
  "use cache";
  cacheTag(CATALOG_TAG);
  const { reviewStats } = await import("../review-stats");
  return read((d) => reviewStats(d.reviews));
}
