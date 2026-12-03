/**
 * Pages d'information modifiables dans /admin/pages (CGV, mentions légales, livraison…).
 * Le texte s'écrit en Markdown simplifié :
 *   ## Titre      ### Sous-titre      - élément de liste      **gras**      [lien](/url)
 * Variables remplacées à l'affichage (toujours à jour avec les Paramètres) :
 *   {boutique} {frais_livraison} {livraison_offerte} {whatsapp} {date_maj}
 */
import { formatPrice } from "./products";
import { storeSettings } from "./settings";

export type InfoPage = {
  slug: string;
  title: string;
  content: string;
  /** lien affiché dans le pied de page */
  inFooter: boolean;
  updatedAt: string;
};

export const PAGE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Modèles de départ : à relire et compléter (ce ne sont pas des textes juridiques validés) */
export function defaultPages(): InfoPage[] {
  const at = new Date().toISOString();
  const p = (slug: string, title: string, content: string): InfoPage => ({ slug, title, content: content.trim(), inFooter: true, updatedAt: at });
  return [
    p(
      "conditions-generales-de-vente",
      "Conditions générales de vente",
      `
Les présentes conditions s'appliquent à toute commande passée sur le site **{boutique}**.

## 1. Vendeur
[Raison sociale], [forme juridique] au capital de [montant], immatriculée sous le numéro [RCS / identifiant], dont le siège est situé [adresse].
Contact : [e-mail] — WhatsApp : {whatsapp}

## 2. Produits
Les produits proposés sont décrits avec la plus grande exactitude possible. Les couleurs peuvent légèrement varier selon l'écran. L'essayage virtuel est une simulation indicative.

## 3. Prix
Les prix sont indiqués TTC. Les frais de livraison s'élèvent à **{frais_livraison}**, offerts au-delà de **{livraison_offerte}** d'achat.

## 4. Commande
La commande est validée après saisie des coordonnées de livraison. Un numéro de commande est communiqué et permet de suivre son avancement depuis la page [Suivre ma commande](/suivi).

## 5. Paiement
Le paiement s'effectue **à la livraison**, en espèces ou selon les moyens acceptés par le livreur.

## 6. Livraison
Les délais indicatifs sont de [x] à [y] jours ouvrés. Voir la page [Livraison et retours](/pages/livraison-et-retours).

## 7. Droit de rétractation
Le client dispose de [14] jours à compter de la réception pour retourner un article, sans avoir à se justifier. Les articles doivent être retournés non portés et dans leur état d'origine.

## 8. Garanties
Les produits bénéficient des garanties légales de conformité et contre les vices cachés.

## 9. Données personnelles
Voir notre [Politique de confidentialité](/pages/politique-de-confidentialite).

## 10. Litiges
Les présentes conditions sont soumises au droit [pays]. En cas de litige, une solution amiable sera recherchée avant toute action.

*Dernière mise à jour : {date_maj}*
`,
    ),
    p(
      "mentions-legales",
      "Mentions légales",
      `
## Éditeur du site
[Raison sociale] — [adresse] — [identifiant légal]
Directeur de la publication : [nom]
Contact : [e-mail]

## Hébergement
Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis.

## Propriété intellectuelle
Les textes, logos et visuels du site sont protégés. Toute reproduction sans autorisation est interdite. Crédits des photos : voir la page [Crédits photos](/credits).
`,
    ),
    p(
      "livraison-et-retours",
      "Livraison et retours",
      `
## Livraison
- Frais de livraison : **{frais_livraison}**
- Livraison offerte dès **{livraison_offerte}** d'achat
- Paiement à la livraison
- Délai indicatif : [x] à [y] jours ouvrés

## Suivi
Suivez votre commande à tout moment depuis la page [Suivre ma commande](/suivi) avec votre numéro de commande.

## Retours et échanges
Vous avez [14] jours après réception pour nous retourner un article non porté. Contactez-nous sur WhatsApp ({whatsapp}) en indiquant votre numéro de commande.
`,
    ),
    p(
      "politique-de-confidentialite",
      "Politique de confidentialité",
      `
## Données collectées
Nom, e-mail, téléphone et adresse de livraison, uniquement pour traiter vos commandes et vous en informer.

## Caméra et essayage virtuel
L'essayage en direct fonctionne **dans votre navigateur** : l'image de votre caméra n'est ni enregistrée ni envoyée. Le rendu réaliste (photo) n'envoie votre photo que si vous le demandez, pour générer l'image.

## Durée de conservation
Les données de commande sont conservées [durée] pour les obligations comptables.

## Vos droits
Vous pouvez demander l'accès, la rectification ou la suppression de vos données : [e-mail].
`,
    ),
  ];
}

/** Remplace les variables par les valeurs actuelles des Paramètres */
export function fillVariables(text: string, updatedAt: string) {
  const s = storeSettings();
  const vars: Record<string, string> = {
    boutique: "Lainé",
    frais_livraison: formatPrice(s.shippingFee),
    livraison_offerte: s.freeShippingAbove > 0 ? formatPrice(s.freeShippingAbove) : "—",
    whatsapp: s.whatsapp ? `+${s.whatsapp}` : "[numéro]",
    date_maj: new Date(updatedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }),
  };
  return text.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}

export type Block =
  | { type: "h2" | "h3" | "p"; text: string }
  | { type: "ul"; items: string[] };

/** Découpe le Markdown simplifié en blocs (le rendu inline est fait par le composant) */
export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ type: "p", text: para.join("\n") });
    if (list.length) blocks.push({ type: "ul", items: list });
    para = [];
    list = [];
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line.trim()) flush();
    else if (/^#{2,3} /.test(line)) {
      flush();
      const h3 = line.startsWith("### ");
      blocks.push({ type: h3 ? "h3" : "h2", text: line.slice(h3 ? 4 : 3) });
    }
    else if (/^\s*[-*] /.test(line)) {
      if (para.length) flush();
      list.push(line.replace(/^\s*[-*] /, ""));
    } else {
      if (list.length) flush();
      para.push(line);
    }
  }
  flush();
  return blocks;
}

export type Inline = { t: "text" | "b" | "i"; v: string } | { t: "a"; v: string; href: string };

/** **gras**, *italique*, [lien](url) — les liens externes doivent être http(s), les autres commencent par / */
export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (let m; (m = re.exec(text)); ) {
    if (m.index > last) out.push({ t: "text", v: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ t: "b", v: m[1] });
    else if (m[2] !== undefined) out.push({ t: "i", v: m[2] });
    else {
      const href = m[4];
      const safe = /^\/(?!\/)/.test(href) || /^https?:\/\//.test(href) || /^mailto:/.test(href);
      out.push(safe ? { t: "a", v: m[3], href } : { t: "text", v: m[3] });
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ t: "text", v: text.slice(last) });
  return out;
}
