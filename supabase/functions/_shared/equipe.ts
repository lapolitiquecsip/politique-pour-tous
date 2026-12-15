/**
 * Contrôle d'accès commun aux fonctions de l'app interne DAEDALUS (revue de sécurité du 15/12/2026).
 * Accepte : le jeton Firebase d'un membre de l'équipe (vérifié avec les clés publiques Google), ou la clé service.
 * Renvoie null si l'appel est autorisé, sinon la réponse 401/403 à renvoyer telle quelle.
 */
import { createRemoteJWKSet, jwtVerify } from "https://esm.sh/jose@5.9.6";

const EQUIPE = ["hippolytebelyaev74@gmail.com", "gabrielkenabruno@gmail.com"];
const PROJET = "daedalus-interne";
const CLES = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));

export async function refusSiHorsEquipe(req: Request, cors: Record<string, string>): Promise<Response | null> {
  const refus = (erreur: string, status: number) =>
    new Response(JSON.stringify({ erreur }), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jeton) return refus("connexion DAEDALUS requise", 401);
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (service && jeton === service) return null;
  try {
    const { payload } = await jwtVerify(jeton, CLES, { issuer: `https://securetoken.google.com/${PROJET}`, audience: PROJET });
    const email = String(payload.email ?? "").toLowerCase();
    if (!payload.email_verified || !EQUIPE.includes(email)) return refus("réservé à l'équipe", 403);
    return null;
  } catch {
    return refus("connexion DAEDALUS requise", 401);
  }
}
