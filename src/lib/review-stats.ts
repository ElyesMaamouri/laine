/** Notes des produits calculées à partir des avis publiés (affichées sur les cartes et l'accueil) */
export type ReviewHighlight = { id: string; author: string; rating: number; text: string; createdAt: string; productId: string };
export type ReviewStats = {
  /** productId → [note moyenne, nombre d'avis] */
  ratings: Record<string, [number, number]>;
  average: number;
  count: number;
  /** derniers avis 4-5 étoiles, pour la page d'accueil */
  highlights: ReviewHighlight[];
};

export const emptyStats: ReviewStats = { ratings: {}, average: 0, count: 0, highlights: [] };

type R = ReviewHighlight & { status: string };

export function reviewStats(reviews: R[]): ReviewStats {
  const pub = reviews.filter((r) => r.status === "publié");
  const acc: Record<string, [number, number]> = {};
  for (const r of pub) {
    const a = (acc[r.productId] ??= [0, 0]);
    a[0] += r.rating;
    a[1]++;
  }
  const ratings: ReviewStats["ratings"] = {};
  for (const [id, [sum, n]] of Object.entries(acc)) ratings[id] = [Math.round((sum / n) * 10) / 10, n];
  const highlights = pub
    .filter((r) => r.rating >= 4 && r.text.length >= 20)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 9)
    .map(({ id, author, rating, text, createdAt, productId }) => ({ id, author, rating, text, createdAt, productId }));
  const total = pub.reduce((s, r) => s + r.rating, 0);
  return { ratings, average: pub.length ? Math.round((total / pub.length) * 10) / 10 : 0, count: pub.length, highlights };
}
