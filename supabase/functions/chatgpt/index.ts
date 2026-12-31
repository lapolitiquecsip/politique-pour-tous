import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { refusSiHorsEquipe } from "../_shared/equipe.ts";

/**
 * ChatGPT dans DAEDALUS (30/12/2026). Cette fonction range les messages ; le serveur (~/lpcs/chatgpt/parler.py) écrit les réponses
 * avec l'abonnement ChatGPT d'Hippolyte. Un compte ChatGPT est personnel : seul Hippolyte peut s'en servir ici.
 *   POST { action: "client", client }                                → { fil, messages } (la discussion de ce client)
 *   POST { action: "lire", fil }                                     → { messages }
 *   POST { action: "envoyer", fil?, texte, images?, client?, titre?, contexte? } → { fil, messages }
 *   POST { action: "effacer", client }                               → { ok }
 * Déploiement : --no-verify-jwt.
 */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const MOI = "hippolytebelyaev74@gmail.com", UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const texte = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
// Le jeton est déjà vérifié par refusSiHorsEquipe : on y lit seulement qui parle.
const quiParle = (req: Request) => { try { const p = (req.headers.get("authorization") ?? "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return String(JSON.parse(atob(p.padEnd(Math.ceil(p.length / 4) * 4, "="))).email ?? "").toLowerCase(); } catch { return ""; } };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const refus = await refusSiHorsEquipe(req, CORS); if (refus) return refus;
  if (req.method !== "POST") return json({ erreur: "méthode refusée" }, 405);
  if (quiParle(req) !== MOI) return json({ erreur: "ce ChatGPT est relié au compte d'Hippolyte" }, 403);
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
  const lire = async (fil: string) => { const { data, error } = await db.from("daedalus_chat_messages").select("id,role,texte,etat,images,recap,le").eq("fil", fil).order("id", { ascending: false }).limit(200); if (error) throw error; return data.reverse(); };
  try {
    const b = await req.json().catch(() => ({}));
    if ((b.action === "client" || b.action === "effacer") && !texte(b.client, 80)) return json({ erreur: "client manquant" }, 400);
    if (b.action === "client") {
      const { data, error } = await db.from("daedalus_chat_fils").select("id").eq("client", texte(b.client, 80)).order("maj_le", { ascending: false }).limit(1).maybeSingle(); if (error) throw error;
      return json({ fil: data?.id ?? null, messages: data ? await lire(data.id) : [] });
    }
    if (b.action === "effacer") { const { error } = await db.from("daedalus_chat_fils").delete().eq("client", texte(b.client, 80)); if (error) throw error; return json({ ok: true }); }
    if (b.fil != null && !UUID.test(String(b.fil))) return json({ erreur: "discussion inconnue" }, 400);
    if (b.action === "lire" && b.fil) return json({ messages: await lire(b.fil) });
    if (b.action === "envoyer") {
      const t = texte(b.texte, 12000); if (!t) return json({ erreur: "message vide" }, 400);
      // Les captures vivent dans l'espace privé des clients : seulement celles de CE client, déjà déposées par « clients-fichiers ».
      const images = Array.isArray(b.images) ? b.images.map(String) : [], cl = texte(b.client, 80);
      if (images.length > 12 || !images.every((c: string) => c.startsWith(cl + "/") && /^[A-Za-z0-9_-]{1,80}\/[0-9a-f-]{36}\.(jpe?g|png|webp)$/.test(c))) return json({ erreur: "captures refusées" }, 400);
      const ctx = "contexte" in b ? { contexte: texte(b.contexte, 8000) } : {}; let fil = b.fil;
      if (fil) {
        const { data: x } = await db.from("daedalus_chat_messages").select("id").eq("fil", fil).in("etat", ["attente", "en_cours"]).limit(1); if (x?.length) return json({ erreur: "attends la réponse en cours" }, 409);
        const miseAJour = db.from("daedalus_chat_fils").update({ ...ctx, maj_le: new Date().toISOString() }).eq("id", fil);
        if (cl) miseAJour.eq("client", cl);
        const { data, error } = await miseAJour.select("id").maybeSingle(); if (error) throw error; if (!data) return json({ erreur: "discussion supprimée" }, 404);
      } else {
        const { data, error } = await db.from("daedalus_chat_fils").insert({ ...ctx, titre: texte(b.titre, 80) || t.replace(/\s+/g, " ").slice(0, 60), client: texte(b.client, 80) || null }).select("id").single(); if (error) throw error; fil = data.id;
      }
      const { error } = await db.from("daedalus_chat_messages").insert([{ fil, role: "moi", texte: t, etat: "ok", images }, { fil, role: "chatgpt", texte: "", etat: "attente", images: [] }]); if (error) throw error;
      return json({ fil, messages: await lire(fil) });
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) { console.error(`chatgpt : ${(e as Error).message}`); return json({ erreur: "ChatGPT indisponible, réessaie" }, 500); }
});
