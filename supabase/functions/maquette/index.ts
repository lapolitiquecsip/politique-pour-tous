import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * Maquette de site préparée par DAEDALUS pour UNE entreprise (27/12/2026). Lue par la page apercu.html du site DAEDALUS.
 *   GET  ?m=<jeton>  → nom, métier, ville, coordonnées publiques du commerce, rien d'autre (ni e-mail, ni dirigeant, ni suivi)
 *   POST ?m=<jeton>  → la page a été regardée
 * Public, sans connexion : le jeton est impossible à deviner. Coupée dès que l'entreprise refuse. Déploiement : --no-verify-jwt.
 */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const m = new URL(req.url).searchParams.get("m") ?? ""; if (!/^[\w-]{12}$/.test(m)) return json({ erreur: "lien incomplet" }, 404);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
    const { data: x, error } = await db.from("prosp_contacts").select("id,entreprise,activite,ville,adresse,telephone,statut,dossier,maquette_vues,maquette_vue_le").eq("maquette", m).maybeSingle(); if (error) throw error;
    if (!x || ["desinscrit", "pas_interesse", "ecarte"].includes(x.statut)) return json({ erreur: "cette maquette n'est plus en ligne" }, 404);
    if (req.method === "POST") {
      if (x.maquette_vues < 1000) await db.from("prosp_contacts").update({ maquette_vues: x.maquette_vues + 1, maquette_vue_le: x.maquette_vue_le ?? new Date().toISOString() }).eq("id", x.id);
      return json({ ok: true });
    }
    return json({ entreprise: x.entreprise, activite: x.activite, ville: x.ville, adresse: x.adresse, telephone: x.telephone, horaires: x.dossier?.carte?.horaires ?? null });
  } catch (e) { console.error(`maquette : ${(e as Error).message}`); return json({ erreur: "maquette indisponible" }, 500); }
});
