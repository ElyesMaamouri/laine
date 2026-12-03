import { write } from "@/lib/server/db";
import { currentUser, hashPassword, publicUser, verifyPassword } from "@/lib/server/auth";

export async function GET() {
  const user = await currentUser();
  return Response.json({ user: user ? publicUser(user) : null });
}

/** Modification du profil par le client : coordonnées et, s'il le souhaite, mot de passe */
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Session expirée, reconnectez-vous." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const profile = {
    name: str(b.name, 80),
    phone: str(b.phone, 24),
    address: str(b.address, 200),
    city: str(b.city, 80),
    zip: str(b.zip, 12),
  };
  const errors: Record<string, string> = {};
  if (profile.name.length < 2) errors.name = "Indiquez votre nom.";
  if (profile.phone && !/^[+\d][\d\s.-]{7,18}$/.test(profile.phone)) errors.phone = "Numéro invalide.";

  const newPassword = String(b.newPassword ?? "");
  let passwordHash: string | undefined;
  if (newPassword) {
    if (newPassword.length < 8) errors.newPassword = "8 caractères minimum.";
    else if (!(await verifyPassword(String(b.currentPassword ?? ""), user.passwordHash))) errors.currentPassword = "Mot de passe actuel incorrect.";
    else passwordHash = await hashPassword(newPassword);
  }
  if (Object.keys(errors).length) return Response.json({ errors }, { status: 400 });

  const updated = await write((d) => {
    const u = d.users.find((x) => x.id === user.id);
    if (!u) return null;
    Object.assign(u, profile, passwordHash ? { passwordHash } : {});
    return publicUser(u);
  });
  if (!updated) return Response.json({ error: "Compte introuvable." }, { status: 404 });
  return Response.json({ user: updated, passwordChanged: !!passwordHash });
}
