/**
 * Grand jeu de démonstration : 300 produits, 120 clients, 900 commandes sur 12 mois.
 * Tout est fictif et reproductible (même graine = mêmes données).
 * Les clients fictifs utilisent des adresses @example.com et leurs comptes n'ont pas de mot de passe
 * (connexion impossible tant que l'admin ne leur en donne pas un).
 */
import type { Product } from "./products";
import type { Customer, Order, OrderStatus, User } from "./server/db";
import { CITIES, DESC, FIRST, LAST, P, STREETS, rng } from "./demo-data";
import { priceLines } from "./pricing";

const TYPES: [garment: Product["garment"], name: string, tags: string[]][] = [
  ["blanc", "Pull col rond", ["col-rond", "basiques"]],
  ["blanc", "Pull maille fine", ["col-rond", "mi-saison"]],
  ["blanc", "Pull côtelé", ["col-rond"]],
  ["blanc", "Pull gaufré", ["col-rond", "hiver"]],
  ["blanc", "Pull oversize", ["col-rond", "oversize"]],
  ["blanc", "Sweat maille", ["col-rond", "oversize"]],
  ["blanc", "Pull torsadé", ["col-rond", "grosse-maille", "hiver"]],
  ["blanc", "Pull jacquard", ["col-rond", "hiver"]],
  ["colV", "Pull col V", ["col-v", "basiques"]],
  ["colV", "Pull col V côtelé", ["col-v"]],
  ["colV", "Pull col V ample", ["col-v", "oversize"]],
  ["colV", "Pull col V fin", ["col-v", "mi-saison"]],
  ["colV", "Pull col V tennis", ["col-v"]],
  ["colRoule", "Col roulé", ["col-roule", "hiver"]],
  ["colRoule", "Col montant", ["col-roule", "mi-saison"]],
  ["colRoule", "Col roulé côtelé", ["col-roule", "hiver"]],
  ["colRoule", "Col roulé ample", ["col-roule", "oversize", "hiver"]],
  ["colRoule", "Sous-pull", ["col-roule", "basiques"]],
];

const MODELS = [
  "Alba", "Bergen", "Cassis", "Dune", "Élan", "Fjord", "Galet", "Havre", "Iris", "Jura",
  "Kerity", "Lagune", "Mistral", "Nacre", "Orage", "Pampa", "Quartz", "Rivage", "Sierra", "Toundra",
  "Ubaye", "Vesper", "Willow", "Yser", "Zéphyr", "Arles", "Biarritz", "Chamonix", "Deauville", "Étretat",
];

const MATERIALS: [label: string, short: string, base: number, tags: string[]][] = [
  ["100% laine mérinos", "Mérinos", 79, ["eco-responsable"]],
  ["100% cachemire", "Cachemire", 145, ["cachemire"]],
  ["70% laine, 30% alpaga", "Alpaga", 99, ["hiver"]],
  ["100% coton biologique", "Coton bio", 55, ["coton", "eco-responsable"]],
  ["80% laine, 20% nylon recyclé", "Laine", 69, []],
  ["100% coton peigné", "Coton", 49, ["coton"]],
  ["60% laine, 40% cachemire", "Laine & cachemire", 119, ["cachemire"]],
  ["100% laine recyclée", "Laine recyclée", 72, ["eco-responsable"]],
];

const PALETTES: Record<Product["garment"], Product["variants"][]> = {
  blanc: [P.neutresRond, P.vivesRond, P.pastelsRond, P.terreRond],
  colV: [P.colV, P.colVClair],
  colRoule: [P.colRoule, P.colRouleCouleur],
};
const PALETTE_TAG = new Map<Product["variants"], string>([
  [P.neutresRond, "tons-neutres"],
  [P.colRoule, "tons-neutres"],
  [P.vivesRond, "couleurs-vives"],
  [P.colRouleCouleur, "couleurs-vives"],
]);

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export function xlProducts(count = 300, seed = 42): Product[] {
  const r = rng(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const out: Product[] = [];
  for (let i = 0; out.length < count && i < TYPES.length * MODELS.length; i++) {
    const [garment, type, typeTags] = TYPES[i % TYPES.length];
    const model = MODELS[Math.floor(i / TYPES.length)];
    const [material, short, base, matTags] = pick(MATERIALS);
    const kid = r() < 0.1;
    const audience = kid ? ["enfant"] : pick([["femme"], ["homme"], ["femme", "homme"], ["femme", "homme"]]);
    const who = kid ? "Enfant" : audience.length === 2 ? "Mixte" : audience[0] === "femme" ? "Femme" : "Homme";
    const big = !kid && r() < 0.2;
    const sizes = kid ? ["XS", "S", "M"] : big ? ["S", "M", "L", "XL", "XXL"] : ["XS", "S", "M", "L", "XL"];
    let price = Math.round((base * (kid ? 0.55 : 1) + r() * 25) / 5) * 5 - 1;
    const palette = pick(PALETTES[garment]);
    const variants = structuredClone(palette.slice(0, 2 + Math.floor(r() * (palette.length - 1))));
    const tags = new Set([...audience, ...typeTags, ...matTags]);
    if (PALETTE_TAG.has(palette)) tags.add(PALETTE_TAG.get(palette)!);
    if (big) tags.add("grandes-tailles");
    const extra: Partial<Product> = {};
    const roll = r();
    if (roll < 0.12) {
      const old = price;
      price = Math.round((old * (0.7 + r() * 0.15)) / 5) * 5 - 1;
      extra.oldPrice = old;
      extra.badge = `-${Math.round((1 - price / old) * 100)}%`;
      tags.add("promotions");
    } else if (roll < 0.2) {
      extra.badge = "Nouveau";
      tags.add("nouveautes");
    } else if (roll < 0.27) {
      extra.badge = "Best-seller";
      tags.add("best-sellers");
    } else if (short.includes("Cachemire") && roll < 0.4) extra.badge = "Premium";
    if (price < 60) tags.add("petits-prix");
    const name = `${type} ${model}`;
    out.push({
      id: slug(name),
      name,
      category: `${who} · ${short}`,
      tagline: material,
      description: `${DESC[garment]} Modèle ${model} en ${material.toLowerCase()}.`,
      material,
      price,
      tags: [...tags],
      garment,
      variants,
      sizes,
      ...extra,
    });
  }
  return out;
}

export type XlCustomer = Customer & { account: boolean; createdAt: string };

export function xlCustomers(count = 120, accounts = 90, seed = 7, now = Date.now()): XlCustomer[] {
  const r = rng(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const pairs = FIRST.flatMap((f) => LAST.map((l) => [f, l] as const));
  // mélange reproductible
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
  }
  const n = () => String(10 + Math.floor(r() * 90));
  return pairs.slice(0, count).map(([f, l], i) => {
    const [city, zip] = pick(CITIES);
    return {
      name: `${f} ${l}`,
      email: `${slug(f)}.${slug(l)}@example.com`,
      phone: `06 ${n()} ${n()} ${n()} ${n()}`,
      address: `${1 + Math.floor(r() * 120)} ${pick(STREETS)}`,
      city,
      zip,
      account: i < accounts,
      createdAt: new Date(now - (60 + r() * 400) * 86400000).toISOString(),
    };
  });
}

const H = 3600000;

/** Statut et historique cohérents avec l'âge de la commande */
function lifecycle(r: () => number, created: number, ageDays: number): { status: OrderStatus; history: Order["history"] } {
  const h: NonNullable<Order["history"]> = [{ status: "nouvelle", at: new Date(created).toISOString() }];
  const step = (status: OrderStatus, after: number) => {
    const at = new Date(Date.parse(h[h.length - 1].at) + after).toISOString();
    h.push({ status, at });
  };
  const cancel = r() < 0.06;
  if (ageDays < 0.5) return { status: "nouvelle", history: h };
  if (cancel) {
    step("annulée", (2 + r() * 20) * H);
    return { status: "annulée", history: h };
  }
  step("confirmée", (1 + r() * 10) * H);
  if (ageDays < 1.5) return { status: "confirmée", history: h };
  step("expédiée", (12 + r() * 30) * H);
  if (ageDays < 4) return { status: "expédiée", history: h };
  step("livrée", (24 + r() * 60) * H);
  return { status: "livrée", history: h };
}

/**
 * Commandes réparties sur `days` jours (plus nombreuses récemment), passées par les clients donnés :
 * quelques clients fidèles commandent souvent, beaucoup une ou deux fois.
 */
export function xlOrders(
  products: Product[],
  customers: (XlCustomer & { userId: string | null })[],
  count = 900,
  firstNumber = 2001,
  days = 365,
  seed = 2026,
  now = Date.now(),
): Order[] {
  const r = rng(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  // les best-sellers et promotions se vendent plus
  const weighted = products.flatMap((p) => (p.tags.includes("best-sellers") ? [p, p, p, p] : p.tags.includes("promotions") ? [p, p] : [p]));
  const drafts = Array.from({ length: count }, () => {
    const ageDays = days * Math.pow(r(), 1.4);
    const c = customers[Math.floor(customers.length * Math.pow(r(), 1.8))];
    return { ageDays, created: now - ageDays * 86400000, c };
  }).sort((a, b) => a.created - b.created);

  const orders: Order[] = [];
  let num = firstNumber;
  for (const { ageDays, created, c } of drafts) {
    const lines = Array.from({ length: pick([1, 1, 1, 1, 2, 2, 3]) }, () => {
      const p = pick(weighted);
      return { productId: p.id, variantId: pick(p.variants).id, size: pick(p.sizes), qty: pick([1, 1, 1, 1, 2]) };
    });
    const priced = priceLines(lines, products);
    if (!priced.items.length) continue;
    const { status, history } = lifecycle(r, created, ageDays);
    const { name, email, phone, address, city, zip } = c;
    orders.push({
      id: crypto.randomUUID(),
      number: `MA-${num++}`,
      userId: c.userId,
      customer: { name, email, phone, address, city, zip },
      ...priced,
      payment: "cod",
      status,
      history,
      source: pick(["checkout", "checkout", "express"] as const),
      createdAt: new Date(created).toISOString(),
    });
  }
  return orders;
}

/** Compte client fictif : mot de passe désactivé (« ! » ne correspond à aucun mot de passe) */
export function xlUser(c: XlCustomer): User {
  return {
    id: crypto.randomUUID(),
    name: c.name,
    email: c.email,
    passwordHash: "!",
    createdAt: c.createdAt,
    phone: c.phone,
    address: c.address,
    city: c.city,
    zip: c.zip,
  };
}
