import { cheminsRetrait } from "../_shared/retrait-media.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { refusSiHorsEquipe } from "../_shared/equipe.ts";

/**
 * Pièces jointes des clients DAEDALUS (30/12/2026), rangées dans le dossier privé « daedalus-clients ».
 *   POST { action: "deposer", client, nom }    → { chemin, url }   l'app envoie ensuite le fichier directement à cette adresse (PUT)
 *   POST { action: "lire", chemin, nom? }      → { voir, telecharger }   adresses valables une heure
 *   POST { action: "supprimer", chemins }      → { ok }
 * Le dépôt du client (01/01/2027), ses photos et vidéos envoyées par « depot-client » :
 *   POST { action: "depot", client }                    → { lien: { cle, vu_le } | null, medias }
 *   POST { action: "depot_ouvrir", client, nom, neuf? } → { cle }   crée le lien du client ; neuf : coupe l'ancien et en donne un autre
 *   POST { action: "depot_fermer", client }             → { ok }
 *   POST { action: "depot_effacer", client }            → { ok }   client supprimé : lien, photos et vidéos effacés
 *   POST { action: "media_etat", id, etat }             → { ok }   recu (à nouveau disponible) ou utilise
 *   POST { action: "media_supprimer", id }              → { ok }
 *   « lire » avec depot: true lit dans le dossier des dépôts.
 * La liste des autres fichiers vit dans la fiche client (Firestore). ACCÈS : équipe DAEDALUS. Déploiement : --no-verify-jwt.
 */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const DOSSIER = "daedalus-clients";
const CLIENT = /^[A-Za-z0-9_-]{1,80}$/, CHEMIN = /^[A-Za-z0-9_-]{1,80}\/[0-9a-f-]{36}(\.[a-z0-9]{1,8})?$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const refus = await refusSiHorsEquipe(req, CORS); if (refus) return refus;
  if (req.method !== "POST") return json({ erreur: "méthode refusée" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } }), stock = db.storage.from(DOSSIER), depots = db.storage.from("daedalus-depots");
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
      const ou = b.depot === true ? depots : stock, [v, t] = await Promise.all([ou.createSignedUrl(b.chemin, 3600), ou.createSignedUrl(b.chemin, 3600, { download: String(b.nom || "fichier").slice(0, 150) })]);
      if (v.error || t.error) return json({ erreur: "fichier introuvable" }, 404);
      return json({ voir: v.data.signedUrl, telecharger: t.data.signedUrl });
    }
    if (b.action === "supprimer") {
      const chemins = Array.isArray(b.chemins) ? b.chemins.map(String) : [];
      if (!chemins.length || chemins.length > 200 || !chemins.every((c: string) => CHEMIN.test(c))) return json({ erreur: "fichier inconnu" }, 400);
      const { error } = await stock.remove(chemins); if (error) throw error;
      return json({ ok: true });
    }
    if (["depot", "depot_ouvrir", "depot_fermer", "depot_effacer"].includes(b.action)) {
      const client = String(b.client); if (!CLIENT.test(client)) return json({ erreur: "client inconnu" }, 400);
      const { data: d, error } = await db.from("daedalus_depots").select("cle,actif,vu_le").eq("client", client).maybeSingle(); if (error) throw error;
      if (b.action === "depot") {
        const { data: medias, error } = await db.from("daedalus_medias").select("id,chemin,mini,nom,type,taille,ratio,note,etat,cree_le,utilise_le,utilise_pour").eq("client", client).neq("etat", "envoi").order("cree_le", { ascending: false }).limit(500); if (error) throw error;
        return json({ lien: d?.actif ? { cle: d.cle, vu_le: d.vu_le } : null, medias });
      }
      if (b.action === "depot_effacer") {
        const { error: e0 } = await db.from("daedalus_depots").update({ actif: false }).eq("client", client); if (e0) throw e0;
        const { data: L, count: totalL, error } = await db.from("daedalus_medias").select("chemin,mini", { count: "exact" }).eq("client", client).limit(5000); if (error) throw error;
        if (totalL !== L.length) return json({ erreur: "liste incomplète, retrait interrompu" }, 409);
        const { data: X, count: totalX, error: e1 } = await db.from("daedalus_posts").select("images,video", { count: "exact" }).eq("client", client); if (e1) throw e1;
        if (totalX !== X.length) return json({ erreur: "liste incomplète, retrait interrompu" }, 409);
        const C = [...L.flatMap((m) => [m.chemin, m.mini]), ...X.flatMap((p) => [...p.images, p.video])].filter(Boolean); for (let i = 0; i < C.length; i += 200) { const { error: e } = await depots.remove(C.slice(i, i + 200)); if (e) throw e; }
        for (const t of ["daedalus_projets", "daedalus_medias", "daedalus_depots"]) { const { error: e } = await db.from(t).delete().eq("client", client); if (e) throw e; }
        return json({ ok: true });
      }
      if (b.action === "depot_fermer") { const { error } = await db.from("daedalus_depots").update({ actif: false }).eq("client", client); if (error) throw error; return json({ ok: true }); }
      const nom = String(b.nom ?? "").trim().slice(0, 120); if (!nom) return json({ erreur: "nom manquant" }, 400);
      // Un lien fermé ne rouvre jamais avec la même clé.
      const cle = d?.actif && b.neuf !== true ? d.cle : [...crypto.getRandomValues(new Uint8Array(32))].map((o) => o.toString(16).padStart(2, "0")).join("");
      const { error: e } = await db.from("daedalus_depots").upsert({ client, nom, cle, actif: true, ...(d && cle !== d.cle ? { vu_le: null } : {}) }); if (e) throw e;
      return json({ cle });
    }
    if (b.action === "media_etat" || b.action === "media_supprimer") {
      if (!/^[0-9a-f-]{36}$/.test(String(b.id))) return json({ erreur: "fichier inconnu" }, 400);
      if (b.action === "media_etat") {
        if (!["recu", "utilise"].includes(b.etat)) return json({ erreur: "état inconnu" }, 400);
        const { error } = await db.from("daedalus_medias").update({ etat: b.etat, pris_le: null, pris_par: null, utilise_le: b.etat === "utilise" ? new Date().toISOString() : null, utilise_pour: null }).eq("id", b.id).neq("etat", "envoi"); if (error) throw error; return json({ ok: true });
      }
      const { data: m, error } = await db.from("daedalus_medias").delete().eq("id", b.id).select("chemin,mini").maybeSingle(); if (error) throw error;
      if (m) { const { error: e } = await depots.remove(await cheminsRetrait(m, async chemin => {
        const { data, error } = await db.from("daedalus_medias").select("id").eq("chemin", chemin).maybeSingle();
        if (error) throw error;
        return !!data;
      })); if (e) throw e; }
      return json({ ok: true });
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) { console.error(`clients-fichiers : ${(e as Error).message}`); return json({ erreur: "fichiers indisponibles, réessaie" }, 500); }
});
