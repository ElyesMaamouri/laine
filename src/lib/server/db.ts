/**
 * Mini base de données : un seul document JSON.
 *  - en local : fichier data/db.json
 *  - en ligne (Vercel) : clé Redis Upstash, dès que KV_REST_API_URL / KV_REST_API_TOKEN existent
 * Pour une vraie production : passer à une base relationnelle (Postgres, Supabase…).
 */
import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { seedProducts } from "../products";
import { seedCategories, type Catalog } from "../categories";
import { hasRedis, redis } from "./redis";
import type { PromoCode } from "../promos";
import { withDefaults, type HomeSection } from "../home";
import { applySettings, defaultSettings, type StoreSettings } from "../settings";
import { defaultPages, type InfoPage } from "../pages";
import type { Permission } from "../permissions";
import type { Popup } from "../popups";
import type { Sale } from "../sales";

export type User = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
  /** coordonnées (fiche client, modifiables dans /admin/clients) */
  phone?: string;
  address?: string;
  city?: string;
  zip?: string;
  /** note interne, visible seulement dans l'admin */
  note?: string;
};

/** Employé de l'administration (droits limités, choisis par le propriétaire) */
export type Staff = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  permissions: Permission[];
  active: boolean;
  createdAt: string;
  lastLoginAt?: string;
};
export type AdminStaff = Omit<Staff, "passwordHash">;

/** Client tel qu'envoyé à l'admin : jamais le mot de passe haché */
export type AdminUser = Omit<User, "passwordHash">;

export type OrderItem = {
  productId: string;
  variantId: string;
  name: string;
  variant: string;
  size: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
};

export type Customer = { name: string; email: string; phone: string; address: string; city: string; zip: string; note?: string };

export type Order = {
  id: string;
  number: string;
  userId: string | null;
  customer: Customer;
  items: OrderItem[];
  subtotal: number;
  /** remise du code promo (0 sans code) */
  discount?: number;
  promoCode?: string;
  shipping: number;
  total: number;
  payment: "cod";
  status: OrderStatus;
  /** dates de chaque changement de statut (suivi client) */
  history?: { status: OrderStatus; at: string }[];
  source: "checkout" | "express";
  createdAt: string;
};

/** Avis client : publié seulement après validation dans l'admin */
export type Review = {
  id: string;
  productId: string;
  userId: string;
  /** prénom + initiale, ex : « Camille D. » */
  author: string;
  rating: number; // 1 à 5
  text: string;
  status: "en attente" | "publié" | "refusé";
  createdAt: string;
  /** avis de démonstration (clients fictifs), supprimables d'un clic */
  demo?: boolean;
};

export const ORDER_STATUSES = ["nouvelle", "confirmée", "expédiée", "livrée", "annulée"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type Data = { users: User[]; orders: Order[]; catalog: Catalog; promos: PromoCode[]; home: HomeSection[]; settings: StoreSettings; reviews: Review[]; pages: InfoPage[]; staff: Staff[]; popups: Popup[]; sales: Sale[] };

const FILE = path.join(process.cwd(), "data", "db.json");
let queue: Promise<unknown> = Promise.resolve();

const seedCatalog = (): Catalog => structuredClone({ products: seedProducts, categories: seedCategories });

export const REDIS_KEY = "laine:db";

/** Les réglages (devise, livraison…) s'appliquent dès que la base est lue */
function applyAndReturn(s: Partial<StoreSettings> | undefined): StoreSettings {
  const full = { ...defaultSettings, ...(s ?? {}) };
  applySettings(full);
  return full;
}

async function load(): Promise<Data> {
  let d: Partial<Data> = {};
  try {
    const raw = hasRedis() ? await redis<string | null>(["GET", REDIS_KEY]) : await readFile(FILE, "utf8");
    if (raw) d = JSON.parse(unpack(raw));
  } catch (e) {
    // en ligne, une erreur Redis doit se voir ; en local, fichier absent = premier lancement
    if (hasRedis()) throw e;
  }
  // premier lancement : on recopie le catalogue de départ
  return {
    users: d.users ?? [],
    orders: d.orders ?? [],
    catalog: d.catalog ?? seedCatalog(),
    promos: d.promos ?? [],
    home: withDefaults(d.home),
    settings: applyAndReturn(d.settings),
    reviews: d.reviews ?? [],
    // pages d'information : modèles de départ tant que l'admin n'en a pas enregistré
    pages: d.pages ?? defaultPages(),
    staff: d.staff ?? [],
    popups: d.popups ?? [],
    sales: d.sales ?? [],
  };
}

/**
 * En ligne, le document est compressé (gzip + base64, préfixe « gz: ») : ~10 fois plus petit,
 * ce qui reste loin des limites de taille d'Upstash même avec des milliers de commandes.
 * Les anciennes valeurs non compressées sont toujours lues.
 */
const GZ = "gz:";
const pack = (json: string) => GZ + gzipSync(json).toString("base64");
export const unpack = (raw: string) => (raw.startsWith(GZ) ? gunzipSync(Buffer.from(raw.slice(GZ.length), "base64")).toString("utf8") : raw);

async function save(data: Data) {
  if (hasRedis()) {
    await redis(["SET", REDIS_KEY, pack(JSON.stringify(data))]);
    return;
  }
  await mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await rename(tmp, FILE);
}

/** Lecture seule */
export async function read<T>(fn: (d: Data) => T): Promise<T> {
  await queue;
  return fn(await load());
}

/** Lecture + écriture, sérialisées pour éviter les écrasements */
export function write<T>(fn: (d: Data) => T): Promise<T> {
  const run = queue.then(async () => {
    const d = await load();
    const out = fn(d);
    await save(d);
    return out;
  });
  queue = run.catch(() => {});
  return run;
}
