import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "https://esm.sh/jose@5.9.6";

/**
 * Le tableau des prospects de LPCS pour l'app DAEDALUS (09/12/2026). Lecture et écriture, en temps réel :
 *   GET                         → { maj_le, prospects: [...] }
 *   POST { action: "ajouter", ligne }            → la ligne créée
 *   POST { action: "modifier", id, champs }      → la ligne modifiée
 *   POST { action: "supprimer", id }             → ok
 * ACCÈS : Hippolyte et Gabriel connectés à DAEDALUS (jeton Firebase vérifié avec les clés Google), ou la clé service
 * (agents : l'IA LinkedIn, Edgar). Déploiement : --no-verify-jwt.
 */
const EQUIPE: Record<string, string> = { "hippolytebelyaev74@gmail.com": "Hippolyte", "gabrielkenabruno@gmail.com": "Gabriel" };
const PROJET = "daedalus-interne";
const CLES = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const CHAMPS = ["prenom", "nom", "profession", "organisation", "linkedin_url", "email", "message_envoye", "envoye_le", "canal", "message", "reponse", "reponse_le", "statut", "relance_le", "notes", "source"];
const STATUTS = ["a_contacter", "envoye", "relance", "repondu", "interesse", "rdv", "client", "pas_interesse", "injoignable"];

function propre(champs: Record<string, unknown>) {
  const o: Record<string, unknown> = {};
  for (const k of CHAMPS) if (k in champs) {
    let v: any = champs[k];
    if (typeof v === "string") { v = v.trim().slice(0, k === "message" || k === "reponse" || k === "notes" ? 5000 : 400); if (v === "") v = null; }
    if (k === "message_envoye") v = !!v;
    if (k === "statut" && v != null && !STATUTS.includes(String(v))) continue;
    if (/_le$/.test(k) && v != null && !Number.isFinite(Date.parse(String(v)))) continue;
    o[k] = v;
  }
  // Cohérence : un message marqué envoyé a une date ; une réponse saisie passe le statut à « répondu ».
  if (o.message_envoye === true && !("envoye_le" in o)) o.envoye_le = new Date().toISOString();
  if (o.reponse && !("statut" in o)) o.statut = "repondu";
  if (o.reponse && !("reponse_le" in o)) o.reponse_le = new Date().toISOString();
  if (o.message_envoye === true && !("statut" in o) && !o.reponse) o.statut = "envoye";
  return o;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const cleService = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  let qui = "";
  if (jeton && jeton === cleService) qui = req.headers.get("x-qui") ?? "IA";
  else {
    try {
      const { payload } = await jwtVerify(jeton, CLES, { issuer: `https://securetoken.google.com/${PROJET}`, audience: PROJET });
      const email = String(payload.email ?? "").toLowerCase();
      if (!payload.email_verified || !EQUIPE[email]) return json({ erreur: "réservé à l'équipe" }, 403);
      qui = EQUIPE[email];
    } catch { return json({ erreur: "connexion DAEDALUS requise" }, 401); }
  }
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", cleService, { auth: { persistSession: false } });
  try {
    if (req.method === "GET") {
      const { data, error } = await db.from("prospects").select("*").order("maj_le", { ascending: false }).limit(5000);
      if (error) throw error;
      return json({ maj_le: new Date().toISOString(), prospects: data });
    }
    const b = await req.json().catch(() => ({}));
    if (b.action === "ajouter") {
      const ligne = { ...propre(b.ligne ?? {}), maj_par: qui, source: (b.ligne?.source as string) ?? (qui === "Hippolyte" || qui === "Gabriel" ? "manuel" : "ia") };
      const { data, error } = await db.from("prospects").insert(ligne).select("*").single();
      if (error) return json({ erreur: /duplicate|unique/.test(error.message) ? "ce profil LinkedIn est déjà dans le tableau" : error.message }, 409);
      return json(data);
    }
    if (b.action === "modifier" && b.id) {
      const { data, error } = await db.from("prospects").update({ ...propre(b.champs ?? {}), maj_par: qui, maj_le: new Date().toISOString() }).eq("id", b.id).select("*").single();
      if (error) return json({ erreur: error.message }, 400);
      return json(data);
    }
    if (b.action === "supprimer" && b.id) {
      const { error } = await db.from("prospects").delete().eq("id", b.id);
      if (error) return json({ erreur: error.message }, 400);
      return json({ ok: true });
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) {
    console.error(`prospects : ${(e as Error).message}`);
    return json({ erreur: "tableau indisponible" }, 500);
  }
});
