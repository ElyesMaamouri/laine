"use server";
/**
 * Actions serveur du tableau de bord.
 * Chaque action vérifie la session admin, puis rafraîchit la boutique (updateTag) après modification.
 */
import { updateTag } from "next/cache";
import { read, write, ORDER_STATUSES, type AdminStaff, type AdminUser, type Order, type OrderStatus, type Review } from "@/lib/server/db";
import { adminConfigProblems, adminIdentity, checkAdminCredentials, endAdminSession, hashPassword, startAdminSession, verifyPassword } from "@/lib/server/auth";
import { ALL_PERMISSIONS, PERMISSIONS, type AdminMe, type Permission } from "@/lib/permissions";
import { cleanRule, type Popup } from "@/lib/popups";
import { checkSaleInput, type Sale } from "@/lib/sales";
import { CATALOG_TAG } from "@/lib/server/catalog";
import { garments, type GarmentId } from "@/lib/garments";
import type { Product, Variant } from "@/lib/products";
import type { Catalog, Category } from "@/lib/categories";
import { checkPromoInput, type PromoCode } from "@/lib/promos";
import type { HomeSection } from "@/lib/home";
import type { StoreSettings } from "@/lib/settings";
import { defaultPages, PAGE_SLUG, type InfoPage } from "@/lib/pages";
import { isUploadUrl, removeUpload } from "@/lib/server/uploads";

type Result = { ok: true } | { ok: false; error: string };

/** n'accepte que les images envoyées via /api/admin/upload */
const upload = (u: unknown) => (isUploadUrl(u) ? u : undefined);

/** toutes les images envoyées encore utilisées par le catalogue */
function usedUploads(c: Catalog, home: HomeSection[] = []) {
  const s = new Set<string>();
  for (const sec of home) {
    const img = (sec.data as { image?: string }).image;
    if (img) s.add(img);
  }
  for (const p of c.products) {
    for (const u of p.photos ?? []) s.add(u);
    for (const v of p.variants) if (v.photo) s.add(v.photo);
  }
  for (const cat of c.categories) if (cat.image) s.add(cat.image);
  return s;
}

/** supprime du disque les images qui ne sont plus utilisées après une modification */
async function cleanUploads(before: Set<string>) {
  const after = await read((d) => usedUploads(d.catalog, d.home));
  await Promise.all([...before].filter((u) => !after.has(u)).map(removeUpload));
}

/**
 * Vérifie la session admin et, si demandé, le droit d'accès de l'employé.
 * "owner" = réservé au propriétaire (gestion des employés, données de démo).
 */
async function guard(need?: Permission | "owner"): Promise<AdminMe> {
  const me = await adminIdentity();
  if (!me) throw new Error("Session admin expirée, reconnectez-vous.");
  if (need === "owner" && me.kind !== "owner") throw new Error("Action réservée au propriétaire de la boutique.");
  if (need && need !== "owner" && !me.permissions.includes(need)) throw new Error(`Accès refusé : droit « ${PERMISSIONS[need]} » nécessaire.`);
  return me;
}

export async function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

/* ---------------- session ---------------- */

export async function adminLogin(email: string, password: string): Promise<Result> {
  // petite pause pour ralentir les essais en série
  await new Promise((r) => setTimeout(r, 400));
  const missing = adminConfigProblems();
  if (missing.length)
    return {
      ok: false,
      error: `Admin non configuré sur le serveur : variable(s) ${missing.join(", ")} manquante(s). Ajoutez-les dans Vercel (Settings → Environment Variables) puis redéployez.`,
    };
  if (checkAdminCredentials(String(email), String(password))) {
    await startAdminSession();
    return { ok: true };
  }
  // employés : comptes créés par le propriétaire dans /admin/employes
  const mail = String(email).trim().toLowerCase();
  const staff = await read((d) => d.staff.find((x) => x.email === mail) ?? null);
  if (!staff || !(await verifyPassword(String(password), staff.passwordHash))) return { ok: false, error: "Identifiants incorrects." };
  if (!staff.active) return { ok: false, error: "Ce compte employé est désactivé. Contactez le propriétaire de la boutique." };
  await write((d) => {
    const x = d.staff.find((y) => y.id === staff.id);
    if (x) x.lastLoginAt = new Date().toISOString();
  });
  await startAdminSession(`s-${staff.id}`);
  return { ok: true };
}

export async function adminLogout() {
  await endAdminSession();
}

export async function adminCheck() {
  return !!(await adminIdentity());
}

/* ---------------- lecture ---------------- */

export async function getAdminData(): Promise<{
  me: AdminMe;
  catalog: Catalog;
  orders: Order[];
  promos: PromoCode[];
  home: HomeSection[];
  settings: StoreSettings;
  reviews: Review[];
  users: AdminUser[];
  pages: InfoPage[];
  staff: AdminStaff[];
  popups: Popup[];
  sales: Sale[];
}> {
  const me = await guard();
  const can = (p: Permission) => me.permissions.includes(p);
  // chaque employé ne reçoit que les données de ses droits
  return read((d) => ({
    me,
    catalog: d.catalog,
    orders: can("tableau") || can("commandes") || can("clients") ? [...d.orders].reverse() : [],
    promos: can("promos") ? d.promos : [],
    home: can("contenu") ? d.home : [],
    settings: d.settings,
    reviews: can("avis") ? [...d.reviews].reverse() : [],
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- on retire le mot de passe haché
    users: can("clients") ? d.users.map(({ passwordHash, ...u }) => u).reverse() : [],
    pages: can("contenu") ? d.pages : [],
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- idem pour les employés
    staff: me.kind === "owner" ? d.staff.map(({ passwordHash, ...x }) => x) : [],
    popups: can("contenu") ? d.popups : [],
    sales: can("promos") ? d.sales : [],
  }));
}

/* ---------------- produits ---------------- */

const HEX = /^#[0-9a-f]{6}$/i;
const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

function cleanVariant(v: Partial<Variant>, i: number): Variant {
  const name = String(v.name ?? "").trim().slice(0, 40) || `Coloris ${i + 1}`;
  return {
    // vide pour un nouveau coloris : l'identifiant sera tiré du nom
    id: String(v.id ?? "").trim(),
    name,
    swatch: HEX.test(String(v.swatch)) ? String(v.swatch) : "#cccccc",
    tint: v.tint && HEX.test(String(v.tint)) ? String(v.tint) : undefined,
    filter: v.filter ? String(v.filter).replace(/[^a-z0-9().%\s-]/gi, "").slice(0, 120) || undefined : undefined,
    photo: upload(v.photo),
  };
}

export async function saveProduct(input: Product, originalId: string | null): Promise<Result & { id?: string }> {
  await guard("produits");
  const name = String(input.name ?? "").trim().slice(0, 80);
  const price = Number(input.price);
  const oldPrice = input.oldPrice ? Number(input.oldPrice) : undefined;
  if (name.length < 2) return { ok: false, error: "Le nom est obligatoire." };
  if (!(price > 0 && price < 10000)) return { ok: false, error: "Prix invalide." };
  if (oldPrice !== undefined && !(oldPrice > price)) return { ok: false, error: "Le prix barré doit être supérieur au prix." };
  if (!(input.garment in garments)) return { ok: false, error: "Photo de base invalide." };
  const variants = (input.variants ?? []).slice(0, 20).map(cleanVariant);
  if (variants.length === 0) return { ok: false, error: "Ajoutez au moins un coloris." };
  // identifiants de coloris uniques
  const seen = new Set<string>();
  for (const v of variants) {
    let id = (await slugify(v.id)) || (await slugify(v.name)) || "coloris";
    while (seen.has(id)) id += "-2";
    v.id = id;
    seen.add(id);
  }
  const sizes = (input.sizes ?? []).filter((s) => SIZES.includes(s));
  if (sizes.length === 0) return { ok: false, error: "Choisissez au moins une taille." };

  const photos = (input.photos ?? []).map(upload).filter((u): u is string => !!u).slice(0, 8);
  if (photos.length !== Math.min(8, (input.photos ?? []).length) || (input.variants ?? []).some((v) => v.photo && !upload(v.photo)))
    return { ok: false, error: "Une image a été refusée (adresse inattendue). Renvoyez-la puis réessayez." };
  const before = await read((d) => usedUploads(d.catalog, d.home));

  const result = await write((d) => {
    const cats = new Set(d.catalog.categories.map((c) => c.slug));
    let id = originalId ?? "";
    if (!originalId) {
      const base = name
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60) || "produit";
      id = base;
      let n = 2;
      while (d.catalog.products.some((p) => p.id === id)) id = `${base}-${n++}`;
    }
    const product: Product = {
      id,
      name,
      category: String(input.category ?? "").trim().slice(0, 60),
      tagline: String(input.tagline ?? "").trim().slice(0, 120),
      description: String(input.description ?? "").trim().slice(0, 1200),
      material: String(input.material ?? "").trim().slice(0, 120),
      price: Math.round(price * 100) / 100,
      oldPrice: oldPrice ? Math.round(oldPrice * 100) / 100 : undefined,
      badge: String(input.badge ?? "").trim().slice(0, 20) || undefined,
      tags: (input.tags ?? []).filter((t) => cats.has(t)),
      garment: input.garment as GarmentId,
      variants,
      sizes,
      photos: photos.length ? photos : undefined,
    };
    const i = d.catalog.products.findIndex((p) => p.id === originalId);
    if (originalId && i < 0) return null;
    if (i >= 0) d.catalog.products[i] = product;
    else d.catalog.products.push(product);
    return id;
  });
  if (!result) return { ok: false, error: "Produit introuvable." };
  await cleanUploads(before);
  updateTag(CATALOG_TAG);
  return { ok: true, id: result };
}

export async function deleteProduct(id: string): Promise<Result> {
  await guard("produits");
  const before = await read((d) => usedUploads(d.catalog, d.home));
  await write((d) => {
    d.catalog.products = d.catalog.products.filter((p) => p.id !== id);
    for (const c of d.catalog.categories) if (c.cover?.productId === id) delete c.cover;
  });
  await cleanUploads(before);
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/* ---------------- catégories ---------------- */

export async function saveCategory(input: Category, originalSlug: string | null): Promise<Result> {
  await guard("categories");
  const name = String(input.name ?? "").trim().slice(0, 40);
  if (name.length < 2) return { ok: false, error: "Le nom est obligatoire." };
  const slug = (await slugify(String(input.slug || name))) || "categorie";
  const description = String(input.description ?? "").trim().slice(0, 200);
  const image = upload(input.image);
  if (input.image && !image) return { ok: false, error: "Image refusée : adresse inattendue. Renvoyez l'image puis réessayez." };
  const before = await read((d) => usedUploads(d.catalog, d.home));

  const res = await write((d) => {
    if (d.catalog.categories.some((c) => c.slug === slug && c.slug !== originalSlug)) return "Ce lien (slug) est déjà utilisé.";
    const cover =
      input.cover && d.catalog.products.some((p) => p.id === input.cover?.productId && p.variants.some((v) => v.id === input.cover?.variantId))
        ? { productId: input.cover.productId, variantId: input.cover.variantId }
        : undefined;
    const cat: Category = { slug, name, description, cover, image };
    const i = d.catalog.categories.findIndex((c) => c.slug === originalSlug);
    if (originalSlug && i < 0) return "Catégorie introuvable.";
    if (i >= 0) d.catalog.categories[i] = cat;
    else d.catalog.categories.push(cat);
    // slug renommé : on met à jour les produits qui l'utilisaient
    if (originalSlug && originalSlug !== slug) {
      for (const p of d.catalog.products) p.tags = p.tags.map((t) => (t === originalSlug ? slug : t));
    }
    return null;
  });
  if (res) return { ok: false, error: res };
  await cleanUploads(before);
  updateTag(CATALOG_TAG);
  return { ok: true };
}

export async function deleteCategory(slug: string): Promise<Result> {
  await guard("categories");
  const before = await read((d) => usedUploads(d.catalog, d.home));
  await write((d) => {
    d.catalog.categories = d.catalog.categories.filter((c) => c.slug !== slug);
    for (const p of d.catalog.products) p.tags = p.tags.filter((t) => t !== slug);
  });
  await cleanUploads(before);
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/** Change l'ordre d'affichage d'une catégorie (-1 = monter, +1 = descendre) */
export async function moveCategory(slug: string, dir: -1 | 1): Promise<Result> {
  await guard("categories");
  await write((d) => {
    const list = d.catalog.categories;
    const i = list.findIndex((c) => c.slug === slug);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
  });
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/* ---------------- données de démo ---------------- */

/**
 * Ajoute produits, catégories et commandes de démo SANS rien écraser :
 * les produits et catégories déjà présents (même identifiant) sont ignorés.
 */
export async function loadDemoData(
  orderCount = 20,
): Promise<Result & { added?: { products: number; categories: number; orders: number; promos: number } }> {
  await guard("owner");
  const demo = await import("@/lib/demo-data");
  const { demoOrderDrafts } = demo;
  const demoProducts = [...demo.demoProducts, ...demo.demoProducts2];
  const demoCategories = [...demo.demoCategories, ...demo.demoCategories2];
  const { parisToday } = await import("@/lib/promos");
  const { priceLines } = await import("@/lib/pricing");
  const n = Math.max(0, Math.min(50, Math.floor(orderCount)));

  const added = await write((d) => {
    const cats = demoCategories.filter((c) => !d.catalog.categories.some((x) => x.slug === c.slug));
    d.catalog.categories.push(...structuredClone(cats));
    const prods = demoProducts.filter((p) => !d.catalog.products.some((x) => x.id === p.id));
    d.catalog.products.push(...structuredClone(prods));

    // commandes sur tout le catalogue (produits existants + démo), prix recalculés
    const drafts = demoOrderDrafts(d.catalog.products, n);
    let num = d.orders.length + 1001;
    let orders = 0;
    for (const o of drafts) {
      const priced = priceLines(o.lines, d.catalog.products);
      if (!priced.items.length) continue;
      d.orders.push({
        id: crypto.randomUUID(),
        number: `MA-${num++}`,
        userId: null,
        customer: o.customer,
        ...priced,
        payment: "cod",
        status: o.status,
        source: o.source,
        createdAt: o.createdAt,
      });
      orders++;
    }
    // codes promo d'exemple (ignorés s'ils existent déjà)
    const promos = demo.demoPromos(parisToday()).filter((p) => !d.promos.some((x) => x.code === p.code));
    d.promos.push(...structuredClone(promos as unknown as PromoCode[]));
    return { products: prods.length, categories: cats.length, orders, promos: promos.length };
  });
  updateTag(CATALOG_TAG);
  return { ok: true, added };
}

/* ---------------- commandes ---------------- */

export async function setOrderStatus(id: string, status: OrderStatus): Promise<Result> {
  await guard("commandes");
  if (!ORDER_STATUSES.includes(status)) return { ok: false, error: "Statut invalide." };
  const found = await write((d) => {
    const o = d.orders.find((x) => x.id === id);
    if (o && o.status !== status) {
      o.status = status;
      o.history = [...(o.history ?? [{ status: "nouvelle", at: o.createdAt }]), { status, at: new Date().toISOString() }];
    }
    return !!o;
  });
  return found ? { ok: true } : { ok: false, error: "Commande introuvable." };
}

/* ---------------- codes promo ---------------- */

export async function savePromo(input: PromoCode, originalCode: string | null): Promise<Result> {
  await guard("promos");
  const p: PromoCode = {
    code: String(input.code ?? "").trim().toUpperCase(),
    type: input.type === "fixed" ? "fixed" : "percent",
    value: Math.round(Number(input.value) * 100) / 100,
    startsAt: String(input.startsAt ?? ""),
    endsAt: String(input.endsAt ?? ""),
    minSubtotal: input.minSubtotal ? Number(input.minSubtotal) : undefined,
    maxUses: input.maxUses ? Math.floor(Number(input.maxUses)) : undefined,
    uses: 0,
    active: input.active !== false,
    createdAt: new Date().toISOString(),
  };
  const err = checkPromoInput(p);
  if (err) return { ok: false, error: err };

  const res = await write((d) => {
    if (d.promos.some((x) => x.code === p.code && x.code !== originalCode)) return "Ce code existe déjà.";
    const i = d.promos.findIndex((x) => x.code === originalCode);
    if (originalCode && i < 0) return "Code introuvable.";
    if (i >= 0) d.promos[i] = { ...p, uses: d.promos[i].uses, createdAt: d.promos[i].createdAt };
    else d.promos.unshift(p);
    return null;
  });
  return res ? { ok: false, error: res } : { ok: true };
}

export async function deletePromo(code: string): Promise<Result> {
  await guard("promos");
  await write((d) => {
    d.promos = d.promos.filter((p) => p.code !== code);
  });
  return { ok: true };
}

export async function togglePromo(code: string): Promise<Result> {
  await guard("promos");
  await write((d) => {
    const p = d.promos.find((x) => x.code === code);
    if (p) p.active = !p.active;
  });
  return { ok: true };
}

/* ---------------- page d'accueil ---------------- */

export async function saveHome(sections: HomeSection[]): Promise<Result> {
  await guard("contenu");
  if (!Array.isArray(sections) || sections.length > 30) return { ok: false, error: "Données invalides." };
  const { defaultHome } = await import("@/lib/home");
  const types = new Set(defaultHome.map((s) => s.type));
  const clean = sections.filter((s) => s && types.has(s.type) && typeof s.id === "string");
  // images : seules les images envoyées via l'admin sont acceptées
  for (const s of clean) {
    const data = s.data as { image?: string };
    if (data.image && !upload(data.image)) delete data.image;
  }
  const before = await read((d) => usedUploads(d.catalog, d.home));
  await write((d) => {
    d.home = structuredClone(clean);
  });
  await cleanUploads(before);
  updateTag(CATALOG_TAG);
  return { ok: true };
}

export async function resetHome(): Promise<Result> {
  await guard("contenu");
  const { defaultHome } = await import("@/lib/home");
  const before = await read((d) => usedUploads(d.catalog, d.home));
  await write((d) => {
    d.home = structuredClone(defaultHome);
  });
  await cleanUploads(before);
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/* ---------------- paramètres de la boutique ---------------- */

export async function saveSettings(input: StoreSettings): Promise<Result> {
  await guard("parametres");
  const { CURRENCIES } = await import("@/lib/settings");
  if (!(input.currency in CURRENCIES)) return { ok: false, error: "Devise invalide." };
  const whatsapp = String(input.whatsapp ?? "").replace(/\D/g, "");
  if (whatsapp && (whatsapp.length < 8 || whatsapp.length > 15)) return { ok: false, error: "Numéro WhatsApp invalide : indicatif pays + numéro, ex. 21612345678." };
  const fee = Number(input.shippingFee);
  const free = Number(input.freeShippingAbove);
  if (!(fee >= 0 && fee < 10000)) return { ok: false, error: "Frais de livraison invalides." };
  if (!(free >= 0 && free < 100000)) return { ok: false, error: "Seuil de livraison offerte invalide." };
  await write((d) => {
    d.settings = { currency: input.currency, whatsapp, shippingFee: Math.round(fee * 100) / 100, freeShippingAbove: Math.round(free * 100) / 100 };
  });
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/* ---------------- avis clients ---------------- */

export async function moderateReview(id: string, status: Review["status"]): Promise<Result> {
  await guard("avis");
  if (!["en attente", "publié", "refusé"].includes(status)) return { ok: false, error: "Statut invalide." };
  const found = await write((d) => {
    const r = d.reviews.find((x) => x.id === id);
    if (r) r.status = status;
    return !!r;
  });
  updateTag(CATALOG_TAG); // notes affichées sur la boutique
  return found ? { ok: true } : { ok: false, error: "Avis introuvable." };
}

export async function deleteReview(id: string): Promise<Result> {
  await guard("avis");
  await write((d) => {
    d.reviews = d.reviews.filter((r) => r.id !== id);
  });
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/* ---------------- clients ---------------- */

export type CustomerInput = {
  name: string;
  email: string;
  phone?: string;
  address?: string;
  city?: string;
  zip?: string;
  note?: string;
  /** obligatoire à la création, optionnel en modification (nouveau mot de passe) */
  password?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Crée (id = null) ou modifie un compte client */
export async function saveCustomer(input: CustomerInput, id: string | null): Promise<Result & { id?: string }> {
  await guard("clients");
  const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const c = {
    name: str(input.name, 80),
    email: str(input.email, 120).toLowerCase(),
    phone: str(input.phone, 24) || undefined,
    address: str(input.address, 200) || undefined,
    city: str(input.city, 80) || undefined,
    zip: str(input.zip, 12) || undefined,
    note: str(input.note, 1000) || undefined,
  };
  if (c.name.length < 2) return { ok: false, error: "Le nom est obligatoire." };
  if (!EMAIL_RE.test(c.email)) return { ok: false, error: "Adresse e-mail invalide." };
  if (c.phone && !/^[+\d][\d\s.-]{7,18}$/.test(c.phone)) return { ok: false, error: "Numéro de téléphone invalide." };
  const password = String(input.password ?? "");
  if (!id && password.length < 8) return { ok: false, error: "Mot de passe : 8 caractères minimum (à transmettre au client)." };
  if (id && password && password.length < 8) return { ok: false, error: "Nouveau mot de passe : 8 caractères minimum." };
  const passwordHash = password ? await hashPassword(password) : null;

  const res = await write((d) => {
    if (d.users.some((u) => u.email === c.email && u.id !== id)) return { error: "Un compte existe déjà avec cet e-mail." };
    if (id) {
      const u = d.users.find((x) => x.id === id);
      if (!u) return { error: "Client introuvable." };
      Object.assign(u, c, passwordHash ? { passwordHash } : {});
      return { id };
    }
    const newId = crypto.randomUUID();
    d.users.push({ id: newId, ...c, passwordHash: passwordHash!, createdAt: new Date().toISOString() });
    return { id: newId };
  });
  if ("error" in res) return { ok: false, error: res.error! };
  return { ok: true, id: res.id };
}

/** Supprime un compte client ; ses commandes sont conservées (redeviennent « sans compte ») */
export async function deleteCustomer(id: string): Promise<Result> {
  await guard("clients");
  const found = await write((d) => {
    const n = d.users.length;
    d.users = d.users.filter((u) => u.id !== id);
    for (const o of d.orders) if (o.userId === id) o.userId = null;
    return d.users.length < n;
  });
  return found ? { ok: true } : { ok: false, error: "Client introuvable." };
}

/* ---------------- pages d'information ---------------- */

export async function savePage(input: Omit<InfoPage, "updatedAt">, originalSlug: string | null): Promise<Result & { slug?: string }> {
  await guard("contenu");
  const title = String(input.title ?? "").trim().slice(0, 120);
  const content = String(input.content ?? "").slice(0, 60000);
  const slug = String(input.slug ?? "").trim().toLowerCase();
  if (!title) return { ok: false, error: "Donnez un titre à la page." };
  if (!PAGE_SLUG.test(slug)) return { ok: false, error: "Adresse invalide : lettres minuscules, chiffres et tirets (ex : conditions-de-vente)." };
  if (!content.trim()) return { ok: false, error: "Le contenu est vide." };
  const r = await write((d): Result => {
    if (slug !== originalSlug && d.pages.some((p) => p.slug === slug)) return { ok: false, error: "Une page utilise déjà cette adresse." };
    const page: InfoPage = { slug, title, content, inFooter: !!input.inFooter, updatedAt: new Date().toISOString() };
    const i = originalSlug === null ? -1 : d.pages.findIndex((p) => p.slug === originalSlug);
    if (i >= 0) d.pages[i] = page;
    else d.pages.push(page);
    return { ok: true };
  });
  if (r.ok) updateTag(CATALOG_TAG);
  return r.ok ? { ok: true, slug } : r;
}

export async function deletePage(slug: string): Promise<Result> {
  await guard("contenu");
  await write((d) => {
    d.pages = d.pages.filter((p) => p.slug !== slug);
  });
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/** Déplace une page dans l'ordre du pied de page */
export async function movePage(slug: string, dir: -1 | 1): Promise<Result> {
  await guard("contenu");
  await write((d) => {
    const i = d.pages.findIndex((p) => p.slug === slug);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= d.pages.length) return;
    [d.pages[i], d.pages[j]] = [d.pages[j], d.pages[i]];
  });
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/** Ajoute les modèles manquants (CGV, mentions légales…) sans toucher aux pages existantes */
export async function restoreDefaultPages(): Promise<Result & { added?: number }> {
  await guard("contenu");
  const added = await write((d) => {
    const missing = defaultPages().filter((p) => !d.pages.some((x) => x.slug === p.slug));
    d.pages.push(...missing);
    return missing.length;
  });
  updateTag(CATALOG_TAG);
  return { ok: true, added };
}

/* ---------------- grand jeu de démo ---------------- */

/**
 * Ajoute 300 produits, 120 clients (90 avec compte) et 900 commandes sur 12 mois.
 * Rien d'existant n'est modifié ; les produits / clients déjà présents (même identifiant / e-mail) sont ignorés.
 */
export async function loadBigDemo(): Promise<Result & { added?: { products: number; customers: number; accounts: number; orders: number; categories: number } }> {
  await guard("owner");
  const demo = await import("@/lib/demo-data");
  const xl = await import("@/lib/demo-xl");
  const added = await write((d) => {
    // catégories des packs de démo, pour que les nouveaux produits soient bien classés
    const cats = [...demo.demoCategories, ...demo.demoCategories2].filter((c) => !d.catalog.categories.some((x) => x.slug === c.slug));
    d.catalog.categories.push(...structuredClone(cats));
    const prods = xl.xlProducts().filter((p) => !d.catalog.products.some((x) => x.id === p.id));
    d.catalog.products.push(...prods);

    const people = xl.xlCustomers();
    let accounts = 0;
    const withIds = people.map((c) => {
      let u = d.users.find((x) => x.email === c.email);
      if (!u && c.account) {
        u = xl.xlUser(c);
        d.users.push(u);
        accounts++;
      }
      return { ...c, userId: u?.id ?? null };
    });

    const maxNum = d.orders.reduce((m, o) => Math.max(m, Number(o.number.replace(/\D/g, "")) || 0), 1000);
    const orders = xl.xlOrders(d.catalog.products, withIds, 900, maxNum + 1);
    d.orders.push(...orders);
    d.orders.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    // un compte ne peut pas être plus récent que sa première commande
    for (const u of d.users) {
      const first = d.orders.find((o) => o.userId === u.id);
      if (first && first.createdAt < u.createdAt) u.createdAt = new Date(Date.parse(first.createdAt) - 86400000 * 3).toISOString();
    }
    return { products: prods.length, customers: people.length, accounts, orders: orders.length, categories: cats.length };
  });
  updateTag(CATALOG_TAG);
  return { ok: true, added };
}

/**
 * Modifie un client sans compte : ses coordonnées sont mises à jour sur toutes ses commandes
 * (commandes sans compte passées avec cet e-mail).
 */
export async function updateGuestCustomer(email: string, input: CustomerInput): Promise<Result & { email?: string; count?: number }> {
  await guard("clients");
  const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const c = {
    name: str(input.name, 80),
    email: str(input.email, 120).toLowerCase(),
    phone: str(input.phone, 24),
    address: str(input.address, 200),
    city: str(input.city, 80),
    zip: str(input.zip, 12),
  };
  if (c.name.length < 2) return { ok: false, error: "Le nom est obligatoire." };
  if (!EMAIL_RE.test(c.email)) return { ok: false, error: "Adresse e-mail invalide." };
  if (!/^[+\d][\d\s.-]{7,18}$/.test(c.phone)) return { ok: false, error: "Numéro de téléphone invalide." };
  if (!c.address || !c.city) return { ok: false, error: "L'adresse et la ville sont obligatoires (livraison)." };
  const old = email.toLowerCase();
  const res = await write((d) => {
    if (c.email !== old && d.users.some((u) => u.email === c.email)) return { error: "Un compte client utilise déjà cet e-mail." };
    let count = 0;
    for (const o of d.orders) {
      if (o.userId || o.customer.email.toLowerCase() !== old) continue;
      Object.assign(o.customer, c);
      count++;
    }
    return count ? { count } : { error: "Aucune commande trouvée pour ce client." };
  });
  if ("error" in res) return { ok: false, error: res.error! };
  return { ok: true, email: c.email, count: res.count };
}

/* ---------------- avis de démo ---------------- */

/** Ajoute des avis publiés au nom des clients fictifs, sur leurs commandes livrées */
export async function addDemoReviews(): Promise<Result & { added?: number }> {
  await guard("avis");
  const { demoReviews } = await import("@/lib/demo-reviews");
  const added = await write((d) => {
    const fake = d.users.filter((u) => u.email.endsWith("@example.com"));
    const list = demoReviews(d.orders, fake, d.reviews);
    d.reviews.push(...list);
    return list.length;
  });
  updateTag(CATALOG_TAG);
  return added ? { ok: true, added } : { ok: false, error: "Aucune commande livrée de client fictif : chargez d'abord le grand jeu de démo." };
}

export async function removeDemoReviews(): Promise<Result & { removed?: number }> {
  await guard("avis");
  const removed = await write((d) => {
    const n = d.reviews.length;
    d.reviews = d.reviews.filter((r) => !r.demo);
    return n - d.reviews.length;
  });
  updateTag(CATALOG_TAG);
  return { ok: true, removed };
}

/* ---------------- employés ---------------- */

export type StaffInput = { name: string; email: string; password?: string; permissions: Permission[]; active: boolean };

export async function saveStaff(input: StaffInput, id: string | null): Promise<Result> {
  await guard("owner");
  const name = String(input.name ?? "").trim().slice(0, 80);
  const email = String(input.email ?? "").trim().toLowerCase().slice(0, 120);
  const permissions = [...new Set((input.permissions ?? []).filter((p) => ALL_PERMISSIONS.includes(p)))];
  const password = String(input.password ?? "");
  if (name.length < 2) return { ok: false, error: "Indiquez le nom de l'employé." };
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Adresse e-mail invalide." };
  if (!id && password.length < 8) return { ok: false, error: "Mot de passe provisoire : 8 caractères minimum." };
  if (id && password && password.length < 8) return { ok: false, error: "Nouveau mot de passe : 8 caractères minimum." };
  if (!permissions.length) return { ok: false, error: "Cochez au moins un droit d'accès." };
  const owner = (process.env.ADMIN_EMAIL ?? "").trim().replace(/^["']|["']$/g, "").toLowerCase();
  if (email === owner) return { ok: false, error: "Cet e-mail est celui du propriétaire." };
  const passwordHash = password ? await hashPassword(password) : null;
  return write((d): Result => {
    if (d.staff.some((x) => x.email === email && x.id !== id)) return { ok: false, error: "Un employé utilise déjà cet e-mail." };
    if (id) {
      const x = d.staff.find((y) => y.id === id);
      if (!x) return { ok: false, error: "Employé introuvable." };
      Object.assign(x, { name, email, permissions, active: !!input.active }, passwordHash ? { passwordHash } : {});
    } else {
      d.staff.push({ id: crypto.randomUUID(), name, email, passwordHash: passwordHash!, permissions, active: input.active !== false, createdAt: new Date().toISOString() });
    }
    return { ok: true };
  });
}

export async function deleteStaff(id: string): Promise<Result> {
  await guard("owner");
  await write((d) => {
    d.staff = d.staff.filter((x) => x.id !== id);
  });
  return { ok: true };
}

/** Profil de l'employé connecté : nom et mot de passe (le propriétaire se gère dans les variables Vercel) */
export async function updateMyProfile(input: { name: string; currentPassword?: string; newPassword?: string }): Promise<Result> {
  const me = await guard();
  if (me.kind === "owner") return { ok: false, error: "Le compte propriétaire se modifie dans les variables ADMIN_EMAIL / ADMIN_PASSWORD (Vercel)." };
  const name = String(input.name ?? "").trim().slice(0, 80);
  if (name.length < 2) return { ok: false, error: "Indiquez votre nom." };
  const newPassword = String(input.newPassword ?? "");
  let passwordHash: string | undefined;
  if (newPassword) {
    if (newPassword.length < 8) return { ok: false, error: "Nouveau mot de passe : 8 caractères minimum." };
    const current = await read((d) => d.staff.find((x) => x.id === me.id)?.passwordHash ?? "");
    if (!(await verifyPassword(String(input.currentPassword ?? ""), current))) return { ok: false, error: "Mot de passe actuel incorrect." };
    passwordHash = await hashPassword(newPassword);
  }
  await write((d) => {
    const x = d.staff.find((y) => y.id === me.id);
    if (x) Object.assign(x, { name }, passwordHash ? { passwordHash } : {});
  });
  return { ok: true };
}

/* ---------------- modales ---------------- */

export async function savePopup(input: Popup): Promise<Result> {
  await guard("contenu");
  const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const pages = [...new Set((input.pages ?? []).map((r) => cleanRule(String(r))).filter((r): r is string => !!r))].slice(0, 30);
  const href = str(input.ctaHref, 300);
  const p: Popup = {
    id: input.id || crypto.randomUUID(),
    name: str(input.name, 80),
    title: str(input.title, 120),
    text: str(input.text, 1000),
    image: upload(input.image),
    ctaLabel: str(input.ctaLabel, 40) || undefined,
    ctaHref: href && (/^\/(?!\/)/.test(href) || /^https?:\/\//.test(href)) ? href : undefined,
    pages,
    delay: Math.max(0, Math.min(60, Math.round(Number(input.delay) || 0))),
    frequency: (["always", "session", "once"] as const).includes(input.frequency) ? input.frequency : "session",
    active: !!input.active,
    startsAt: /^\d{4}-\d{2}-\d{2}$/.test(input.startsAt ?? "") ? input.startsAt : undefined,
    endsAt: /^\d{4}-\d{2}-\d{2}$/.test(input.endsAt ?? "") ? input.endsAt : undefined,
    updatedAt: new Date().toISOString(),
  };
  if (!p.name) p.name = p.title || "Modale";
  if (!p.title && !p.text && !p.image) return { ok: false, error: "Ajoutez au moins un titre, un texte ou une image." };
  if (!p.pages.length) return { ok: false, error: "Choisissez au moins une page où afficher la modale." };
  if (p.ctaLabel && !p.ctaHref) return { ok: false, error: "Lien du bouton invalide : commencez par / (page du site) ou https://" };
  if (p.startsAt && p.endsAt && p.endsAt < p.startsAt) return { ok: false, error: "La date de fin doit être après la date de début." };
  const before = await read((d) => new Set(d.popups.map((x) => x.image).filter((x): x is string => !!x)));
  await write((d) => {
    const i = d.popups.findIndex((x) => x.id === p.id);
    if (i >= 0) d.popups[i] = p;
    else d.popups.push(p);
  });
  await cleanPopupImages(before);
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/** Ajoute 3 modales d'exemple (accueil, une catégorie, panier) */
export async function loadDemoPopups(): Promise<Result> {
  await guard("contenu");
  const { demoPopups } = await import("@/lib/popups");
  await write((d) => {
    const cat = d.catalog.categories.find((c) => c.slug === "col-roule") ?? d.catalog.categories[0];
    const now = new Date().toISOString();
    for (const p of demoPopups(cat?.slug ?? "femme", cat?.name ?? "Femme")) d.popups.push({ ...p, id: crypto.randomUUID(), updatedAt: now });
  });
  updateTag(CATALOG_TAG);
  return { ok: true };
}

export async function deletePopup(id: string): Promise<Result> {
  await guard("contenu");
  const before = await read((d) => new Set(d.popups.map((x) => x.image).filter((x): x is string => !!x)));
  await write((d) => {
    d.popups = d.popups.filter((x) => x.id !== id);
  });
  await cleanPopupImages(before);
  updateTag(CATALOG_TAG);
  return { ok: true };
}

export async function togglePopup(id: string): Promise<Result> {
  await guard("contenu");
  await write((d) => {
    const p = d.popups.find((x) => x.id === id);
    if (p) p.active = !p.active;
  });
  updateTag(CATALOG_TAG);
  return { ok: true };
}

/** images de modales retirées : supprimées si plus rien ne les utilise */
async function cleanPopupImages(before: Set<string>) {
  const used = await read((d) => {
    const s = usedUploads(d.catalog, d.home);
    for (const p of d.popups) if (p.image) s.add(p.image);
    return s;
  });
  await Promise.all([...before].filter((u) => !used.has(u) && isUploadUrl(u)).map(removeUpload));
}

/* ---------------- soldes par catégorie ---------------- */

export async function saveSale(input: Sale): Promise<Result> {
  await guard("promos");
  const cats = await read((d) => d.catalog.categories.map((c) => c.slug));
  const s: Sale = {
    id: input.id || crypto.randomUUID(),
    name: String(input.name ?? "").trim().slice(0, 80),
    categories: [...new Set((input.categories ?? []).filter((c) => cats.includes(c)))],
    type: input.type === "fixed" ? "fixed" : "percent",
    value: Math.round(Number(input.value) * 100) / 100,
    startsAt: String(input.startsAt ?? ""),
    endsAt: String(input.endsAt ?? ""),
    active: input.active !== false,
    createdAt: input.createdAt || new Date().toISOString(),
  };
  const err = checkSaleInput(s);
  if (err) return { ok: false, error: err };
  await write((d) => {
    const i = d.sales.findIndex((x) => x.id === s.id);
    if (i >= 0) d.sales[i] = s;
    else d.sales.push(s);
  });
  updateTag(CATALOG_TAG);
  return { ok: true };
}

export async function deleteSale(id: string): Promise<Result> {
  await guard("promos");
  await write((d) => {
    d.sales = d.sales.filter((x) => x.id !== id);
  });
  updateTag(CATALOG_TAG);
  return { ok: true };
}

export async function toggleSale(id: string): Promise<Result> {
  await guard("promos");
  await write((d) => {
    const s = d.sales.find((x) => x.id === id);
    if (s) s.active = !s.active;
  });
  updateTag(CATALOG_TAG);
  return { ok: true };
}
