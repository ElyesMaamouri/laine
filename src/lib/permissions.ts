/**
 * Droits d'accès des employés de l'administration.
 * Le propriétaire (compte défini dans les variables ADMIN_EMAIL / ADMIN_PASSWORD) a tous les droits,
 * plus la gestion des employés et les données de démonstration.
 */
export const PERMISSIONS = {
  tableau: "Tableau de bord (chiffre d'affaires, graphiques)",
  commandes: "Commandes",
  clients: "Clients",
  produits: "Produits",
  categories: "Catégories",
  promos: "Codes promo et soldes",
  contenu: "Contenu (page d'accueil, pages, modales)",
  avis: "Avis clients",
  parametres: "Paramètres de la boutique",
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export type AdminMe = {
  kind: "owner" | "staff";
  id: string;
  name: string;
  email: string;
  permissions: Permission[];
};

/** Droit nécessaire pour chaque page de l'admin ("owner" = propriétaire seulement, null = tout employé connecté) */
export function permissionFor(path: string): Permission | "owner" | null {
  const rules: [string, Permission | "owner"][] = [
    ["/admin/produits", "produits"],
    ["/admin/categories", "categories"],
    ["/admin/commandes", "commandes"],
    ["/admin/clients", "clients"],
    ["/admin/promos", "promos"],
    ["/admin/soldes", "promos"],
    ["/admin/accueil", "contenu"],
    ["/admin/pages", "contenu"],
    ["/admin/modales", "contenu"],
    ["/admin/avis", "avis"],
    ["/admin/parametres", "parametres"],
    ["/admin/employes", "owner"],
  ];
  return rules.find(([p]) => path.startsWith(p))?.[1] ?? null;
}

export function allowed(me: AdminMe | null | undefined, need: Permission | "owner" | null) {
  if (!me) return false;
  if (me.kind === "owner") return true;
  if (need === "owner") return false;
  return need === null || me.permissions.includes(need);
}
