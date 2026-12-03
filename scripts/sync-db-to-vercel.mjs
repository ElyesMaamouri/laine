/**
 * Copie les données locales (data/db.json) vers le site en ligne (Upstash Redis, clé « laine:db »).
 *
 *   node scripts/sync-db-to-vercel.mjs        → simulation : vérifie tout, n'écrit rien en ligne
 *   node scripts/sync-db-to-vercel.mjs --go   → copie pour de vrai
 *
 * Accès Redis : fichier .env.redis (jamais commité) avec KV_REST_API_URL et KV_REST_API_TOKEN
 * (ou UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN), copiés depuis Vercel → Settings → Environment Variables.
 * Ils ne vont pas dans .env.local : sinon le site local lirait directement les données en ligne.
 *
 * Avant d'écrire : sauvegarde des données en ligne dans data/backups/. Les images envoyées en local
 * (/api/uploads/…) sont mises sur Cloudinary pour fonctionner en ligne.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";

const GO = process.argv.includes("--go");
const root = process.cwd();
const KEY = "laine:db";
const GZ = "gz:";

function loadEnv(file) {
  const p = path.join(root, file);
  if (!existsSync(p)) return {};
  const out = {};
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}
const env = { ...loadEnv(".env.local"), ...loadEnv(".env.redis") };
const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
if (!url || !token) {
  console.error("Accès Redis manquants : créez .env.redis avec KV_REST_API_URL et KV_REST_API_TOKEN (voir en tête du script).");
  process.exit(1);
}

async function redis(command) {
  const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(command) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(`Redis : ${d.error ?? r.status}`);
  return d.result;
}
const pack = (json) => GZ + gzipSync(json).toString("base64");
const unpack = (raw) => (raw.startsWith(GZ) ? gunzipSync(Buffer.from(raw.slice(GZ.length), "base64")).toString("utf8") : raw);

/* ---------- Cloudinary (images locales) ---------- */
function cloudinary() {
  const u = env.CLOUDINARY_URL?.match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
  if (u) return { key: u[1], secret: u[2], cloud: u[3].toLowerCase() };
  if (env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET)
    return { key: env.CLOUDINARY_API_KEY, secret: env.CLOUDINARY_API_SECRET, cloud: env.CLOUDINARY_CLOUD_NAME.toLowerCase() };
  return null;
}
async function uploadToCloudinary(file) {
  const c = cloudinary();
  if (!c) throw new Error("Variables Cloudinary absentes de .env.local");
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = "laine";
  const signature = createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}${c.secret}`).digest("hex");
  const ext = path.extname(file).slice(1).replace("jpg", "jpeg");
  const fd = new FormData();
  fd.append("file", `data:image/${ext};base64,${readFileSync(file).toString("base64")}`);
  fd.append("api_key", c.key);
  fd.append("timestamp", String(timestamp));
  fd.append("folder", folder);
  fd.append("signature", signature);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${c.cloud}/image/upload`, { method: "POST", body: fd });
  const d = await r.json();
  if (!r.ok || !d.secure_url) throw new Error(`Cloudinary : ${d.error?.message ?? r.status}`);
  return d.secure_url;
}

/* ---------- copie ---------- */
const local = readFileSync(path.join(root, "data", "db.json"), "utf8");
let json = JSON.stringify(JSON.parse(local));
const data = JSON.parse(json);
console.log(
  `Local : ${data.catalog.products.length} produits, ${data.catalog.categories.length} catégories, ${data.users.length} comptes clients, ${data.orders.length} commandes, ` +
    `${data.reviews?.length ?? 0} avis, ${data.popups?.length ?? 0} modales, ${data.sales?.length ?? 0} soldes, ${data.staff?.length ?? 0} employés`,
);

const online = await redis(["GET", KEY]);
if (online) {
  const o = JSON.parse(unpack(online));
  console.log(`En ligne actuellement : ${o.catalog?.products?.length ?? 0} produits, ${o.users?.length ?? 0} comptes, ${o.orders?.length ?? 0} commandes`);
} else console.log("En ligne : aucune donnée enregistrée (catalogue de départ).");

const localUploads = [...new Set(json.match(/\/api\/uploads\/[0-9a-f-]{36}\.(?:jpg|png|webp)/g) ?? [])];
console.log(`Images locales à envoyer sur Cloudinary : ${localUploads.length}`);

const packed = pack(json);
console.log(`Taille envoyée : ${(packed.length / 1024).toFixed(0)} Ko (compressée)`);

if (!GO) {
  console.log("\nSimulation terminée, rien n'a été écrit. Relancer avec --go pour copier.");
  process.exit(0);
}

if (online) {
  mkdirSync(path.join(root, "data", "backups"), { recursive: true });
  const f = path.join(root, "data", "backups", `vercel-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(f, unpack(online), "utf8");
  console.log(`Sauvegarde des données en ligne : ${path.relative(root, f)}`);
}

for (const u of localUploads) {
  const file = path.join(root, "data", "uploads", path.basename(u));
  if (!existsSync(file)) {
    console.log(`  image absente, ignorée : ${u}`);
    continue;
  }
  const remote = await uploadToCloudinary(file);
  json = json.split(u).join(remote);
  console.log(`  ${path.basename(u)} → Cloudinary`);
}

await redis(["SET", KEY, pack(json)]);
const check = JSON.parse(unpack(await redis(["GET", KEY])));
console.log(`\nCopie terminée. En ligne maintenant : ${check.catalog.products.length} produits, ${check.users.length} comptes, ${check.orders.length} commandes.`);
console.log("Le site en ligne affiche les nouvelles données au plus tard dans 15 minutes (cache) ; une modification dans l'admin en ligne les rafraîchit tout de suite.");
