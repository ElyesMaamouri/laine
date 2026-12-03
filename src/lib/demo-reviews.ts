/**
 * Avis de démonstration : écrits au nom des clients fictifs (@example.com),
 * uniquement sur des produits de leurs commandes LIVRÉES, comme un vrai avis vérifié.
 * Environ 78 % publiés, 14 % en attente de modération, 8 % refusés (hors sujet).
 * Marqués `demo: true` pour pouvoir tous les retirer d'un clic dans /admin/avis.
 */
import type { Order, Review, User } from "./server/db";
import { rng } from "./demo-data";

const TEXTS: Record<number, string[]> = {
  5: [
    "Très doux, ne gratte pas du tout. La couleur est exactement celle de la photo.",
    "Superbe qualité, je l'ai déjà lavé plusieurs fois et il ne bouge pas.",
    "Coupe parfaite, j'ai pris ma taille habituelle. Je recommande !",
    "Chaud sans être épais, idéal pour l'hiver. Livraison rapide.",
    "L'essayage avec la caméra m'a aidée à choisir la couleur, et le rendu est fidèle.",
    "Deuxième commande chez Lainé, toujours aussi satisfait de la maille.",
    "Il est encore plus beau en vrai. Les finitions sont soignées.",
    "Offert à mon mari, il ne le quitte plus.",
  ],
  4: [
    "Très beau pull, un peu grand aux manches mais rien de gênant.",
    "Bonne qualité pour le prix. La couleur est légèrement plus foncée qu'à l'écran.",
    "Confortable et chaud. J'aurais aimé un col un peu plus serré.",
    "Joli pull, taille un peu ample : prenez une taille en dessous si vous aimez près du corps.",
    "Satisfaite, livraison en 3 jours. Bouloche très peu pour l'instant.",
  ],
  3: [
    "Correct mais la maille est plus fine que ce que j'imaginais.",
    "Joli mais taille petit, j'ai dû l'échanger.",
    "Couleur sympa, confort moyen sur la peau nue.",
  ],
  2: ["Déçu par la tenue après deux lavages, il s'est un peu déformé.", "La teinte ne correspond pas tout à fait à la photo."],
};

/** Avis que la modération refuserait : hors sujet (livreur, site) ou contenu publicitaire */
const REFUSED = [
  "Le livreur est arrivé en retard et n'a pas sonné, très mécontent du transporteur !!!",
  "Code promo pour d'autres boutiques en message privé, contactez-moi.",
  "Je n'ai pas encore porté le pull, je mettrai un avis plus tard.",
  "Nul nul nul",
  "Le site plante sur mon téléphone quand j'ouvre la caméra.",
];

/** Répartition réaliste des statuts : la plupart publiés, quelques-uns à modérer ou refusés */
function statusOf(roll: number): Review["status"] {
  return roll < 0.78 ? "publié" : roll < 0.92 ? "en attente" : "refusé";
}

/** Avis pour une partie des articles livrés des clients avec compte (un avis par client et par produit) */
export function demoReviews(orders: Order[], users: User[], existing: Review[], share = 0.35, seed = 99): Review[] {
  const r = rng(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const byId = new Map(users.map((u) => [u.id, u]));
  const done = new Set(existing.map((x) => `${x.userId}|${x.productId}`));
  const out: Review[] = [];
  for (const o of orders) {
    if (o.status !== "livrée" || !o.userId) continue;
    const u = byId.get(o.userId);
    if (!u) continue;
    const delivered = Date.parse(o.history?.find((h) => h.status === "livrée")?.at ?? o.createdAt);
    for (const it of o.items) {
      const key = `${u.id}|${it.productId}`;
      if (done.has(key) || r() > share) continue;
      done.add(key);
      const roll = r();
      const rating = roll < 0.58 ? 5 : roll < 0.86 ? 4 : roll < 0.96 ? 3 : 2;
      const status = statusOf(r());
      const [first, last = ""] = u.name.split(" ");
      const at = Math.min(Date.now(), delivered + (1 + r() * 12) * 86400000);
      out.push({
        id: crypto.randomUUID(),
        productId: it.productId,
        userId: u.id,
        author: `${first} ${last.charAt(0)}.`.trim(),
        rating,
        text: status === "refusé" ? pick(REFUSED) : pick(TEXTS[rating]),
        status,
        createdAt: new Date(at).toISOString(),
        demo: true,
      });
    }
  }
  return out;
}
