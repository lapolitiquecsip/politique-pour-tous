import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { refusSiHorsEquipe } from "../_shared/equipe.ts";

/**
 * Pièces jointes des clients DAEDALUS (30/12/2026), rangées dans le dossier privé « daedalus-clients ».
 *   POST { action: "deposer", client, nom }    → { chemin, url }   l'app envoie ensuite le fichier directement à cette adresse (PUT)
 *   POST { action: "lire", chemin, nom? }      → { voir, telecharger }   adresses valables une heure
 *   POST { action: "supprimer", chemins }      → { ok }
 * La liste des fichiers vit dans la fiche client (Firestore). ACCÈS : équipe DAEDALUS. Déploiement : --no-verify-jwt.
 */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const DOSSIER = "daedalus-clients";
const CLIENT = /^[A-Za-z0-9_-]{1,80}$/, CHEMIN = /^[A-Za-z0-9_-]{1,80}\/[0-9a-f-]{36}(\.[a-z0-9]{1,8})?$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const refus = await refusSiHorsEquipe(req, CORS); if (refus) return refus;
  if (req.method !== "POST") return json({ erreur: "méthode refusée" }, 405);
  const stock = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } }).storage.from(DOSSIER);
  try {
    const b = await req.json().catch(() => ({}));
    if (b.action === "deposer") {
      if (!CLIENT.test(String(b.client))) return json({ erreur: "client inconnu" }, 400);
      const ext = String(b.nom ?? "").toLowerCase().match(/\.([a-z0-9]{1,8})$/)?.[1], chemin = `${b.client}/${crypto.randomUUID()}${ext ? "." + ext : ""}`;
      const { data, error } = await stock.createSignedUploadUrl(chemin); if (error) throw error;
      return json({ chemin, url: data.signedUrl });
    }
    if (b.action === "lire") {
      if (!CHEMIN.test(String(b.chemin))) return json({ erreur: "fichier inconnu" }, 400);
      const [v, t] = await Promise.all([stock.createSignedUrl(b.chemin, 3600), stock.createSignedUrl(b.chemin, 3600, { download: String(b.nom || "fichier").slice(0, 150) })]);
      if (v.error || t.error) return json({ erreur: "fichier introuvable" }, 404);
      return json({ voir: v.data.signedUrl, telecharger: t.data.signedUrl });
    }
    if (b.action === "supprimer") {
      const chemins = Array.isArray(b.chemins) ? b.chemins.map(String) : [];
      if (!chemins.length || chemins.length > 200 || !chemins.every((c: string) => CHEMIN.test(c))) return json({ erreur: "fichier inconnu" }, 400);
      const { error } = await stock.remove(chemins); if (error) throw error;
      return json({ ok: true });
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) { console.error(`clients-fichiers : ${(e as Error).message}`); return json({ erreur: "fichiers indisponibles, réessaie" }, 500); }
});
