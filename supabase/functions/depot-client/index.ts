import { cheminsRetrait } from "../_shared/retrait-media.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * L'espace où un client de DAEDALUS dépose ses photos et vidéos (01/01/2027). Page : DAEDALUS-SITE/depot.html#<clé>.
 * PUBLIC, mais rien sans la clé du client (64 caractères, révocable dans l'app) : elle n'ouvre que SES dépôts, jamais sa fiche.
 *   POST { cle, action: "etat" }                                   → { nom, max, medias }
 *   POST { cle, action: "preparer", nom, type, taille, ratio? }    → { id, type, fichier: { chemin, jeton, url }, mini: { chemin, url } }
 *   POST { cle, action: "terminer", id, mini }                     → { ok } après contrôle que le fichier est bien arrivé
 *   POST { cle, action: "noter", ids, note }                       → { ok }
 *   POST { cle, action: "retirer", id }                            → { ok } tant qu'aucun contenu n'est fait avec
 *   POST { cle, action: "posts" }                                  → { posts } ceux qui attendent son accord, et les prochains
 *   POST { cle, action: "avis", id, ok, retour? }                  → { ok } il valide, ou dit ce qu'il faut changer
 * Déploiement : --no-verify-jwt.
 */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const DOSSIER = "daedalus-depots", MAX = 500 * 1024 * 1024, MAX_JOUR = 200, MAX_TOTAL = 15 * 1024 ** 3, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif", mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm" };
const texte = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, n);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "méthode refusée" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } }), stock = db.storage.from(DOSSIER);
  try {
    const b = await req.json().catch(() => ({})); if (!/^[0-9a-f]{64}$/.test(String(b.cle))) return json({ erreur: "lien inconnu" }, 401);
    const { data: d, error } = await db.from("daedalus_depots").update({ vu_le: new Date().toISOString() }).eq("cle", b.cle).eq("actif", true).select("client,nom").maybeSingle(); if (error) throw error;
    if (!d) return json({ erreur: "lien inconnu" }, 401);
    const mien = async () => { if (!UUID.test(String(b.id))) return null; const { data, error } = await db.from("daedalus_medias").select("*").eq("id", b.id).eq("client", d.client).maybeSingle(); if (error) throw error; return data; };
    if (b.action === "etat") {
      const { data: L, error } = await db.from("daedalus_medias").select("id,nom,type,note,etat,ratio,mini,chemin,taille,cree_le").eq("client", d.client).neq("etat", "envoi").order("cree_le", { ascending: false }).limit(120); if (error) throw error;
      const vue = (m: { mini: string | null; type: string; chemin: string; taille: number }) => m.mini ?? (m.type.startsWith("image/") && m.taille < 15e6 ? m.chemin : null), C = L.map(vue).filter(Boolean) as string[];
      const { data: S } = C.length ? await stock.createSignedUrls(C, 3600) : { data: [] }, U = new Map((S ?? []).map((s) => [s.path, s.signedUrl]));
      return json({ nom: d.nom, max: MAX, medias: L.map((m) => ({ id: m.id, nom: m.nom, video: m.type.startsWith("video/"), note: m.note, fait: m.etat === "utilise", ratio: m.ratio, le: m.cree_le, vue: U.get(vue(m) ?? "") ?? null })) });
    }
    if (b.action === "preparer") {
      const nom = texte(b.nom, 150) || "fichier", ext = nom.toLowerCase().match(/\.([a-z0-9]{1,5})$/)?.[1] ?? "", type = TYPES[ext], taille = Number(b.taille);
      if (!type) return json({ erreur: "Seulement des photos et des vidéos." }, 400);
      if (!(taille > 0 && taille <= MAX)) return json({ erreur: "Trop lourd : 500 Mo au plus par fichier." }, 400);
      const { data: L, error } = await db.from("daedalus_medias").select("taille,cree_le").eq("client", d.client).limit(5000); if (error) throw error;
      if (L.filter((m) => Date.now() - Date.parse(m.cree_le) < 864e5).length >= MAX_JOUR) return json({ erreur: "Beaucoup de fichiers aujourd'hui. Réessayez demain." }, 429);
      if (L.reduce((s, m) => s + Number(m.taille), 0) + taille > MAX_TOTAL) return json({ erreur: "Votre espace est plein. Prévenez-nous." }, 429);
      const id = crypto.randomUUID(), chemin = `${d.client}/${id}.${ext === "jpeg" ? "jpg" : ext}`, mini = `${d.client}/${crypto.randomUUID()}.jpg`, r = Number(b.ratio);
      const [f, v] = await Promise.all([stock.createSignedUploadUrl(chemin), stock.createSignedUploadUrl(mini)]); if (f.error || v.error) throw f.error || v.error;
      const { error: e } = await db.from("daedalus_medias").insert({ id, client: d.client, chemin, mini, nom, type, taille, ratio: r > 0.05 && r < 20 ? r : null }); if (e) throw e;
      return json({ id, type, fichier: { chemin, jeton: f.data.token, url: f.data.signedUrl }, mini: { chemin: mini, url: v.data.signedUrl } });
    }
    if (b.action === "terminer") {
      const m = await mien(); if (!m) return json({ erreur: "fichier inconnu" }, 404); if (m.etat !== "envoi") return json({ ok: true });
      const { data: la } = await stock.info(m.chemin); if (!la) return json({ erreur: "fichier pas encore arrivé" }, 409);
      // Seul le chemin réservé à la préparation peut devenir la vignette.
      const mini = m.mini, bon = !!mini && b.mini === mini && !!(await stock.info(mini)).data;
      const { error: e } = await db.from("daedalus_medias").update({ etat: "recu", taille: la.size ?? m.taille, mini: bon ? mini : null }).eq("id", m.id).eq("etat", "envoi"); if (e) throw e;
      // Une seule notification par demi-heure et par client, deux minutes après le premier fichier.
      const { error: e2 } = await db.from("daedalus_rappels").upsert({ id: `depot-${d.client}-${Math.floor(Date.now() / 18e5)}`.slice(0, 140), qui: "Nous 2", le: new Date(Date.now() + 12e4).toISOString(), titre: `${d.nom} a déposé des photos ou vidéos`.slice(0, 100), corps: "Elles sont dans sa fiche, onglet « Dépôt ».", url: `/?client=${d.client}`, source: "depot" }, { onConflict: "id", ignoreDuplicates: true }); if (e2) console.error(`depot-client, rappel : ${e2.message}`);
      return json({ ok: true });
    }
    if (b.action === "noter") {
      const ids = Array.isArray(b.ids) ? b.ids.map(String) : []; if (!ids.length || ids.length > 200 || !ids.every((i: string) => UUID.test(i))) return json({ erreur: "fichier inconnu" }, 400);
      const { error } = await db.from("daedalus_medias").update({ note: texte(b.note, 500) }).eq("client", d.client).in("id", ids); if (error) throw error; return json({ ok: true });
    }
    if (b.action === "retirer") {
      const m = await mien(); if (!m) return json({ ok: true });
      if (m.etat === "pris" || m.etat === "utilise") return json({ erreur: "Ce fichier sert déjà à un contenu. Écrivez-nous pour le retirer." }, 409);
      // La ligne part d'abord, et seulement si personne ne vient de la prendre.
      const { data: x, error } = await db.from("daedalus_medias").delete().eq("id", m.id).in("etat", ["envoi", "recu"]).select("id"); if (error) throw error;
      if (!x.length) return json({ erreur: "Ce fichier sert déjà à un contenu. Écrivez-nous pour le retirer." }, 409);
      const { error: e } = await stock.remove(await cheminsRetrait(m, async chemin => {
        const { data, error } = await db.from("daedalus_medias").select("id").eq("chemin", chemin).maybeSingle();
        if (error) throw error;
        return !!data;
      })); if (e) console.error(`depot-client, retrait : ${e.message}`);
      return json({ ok: true });
    }
    if (b.action === "posts") {
      // Le client voit ses posts, jamais nos notes internes.
      const { data: L, error } = await db.from("daedalus_posts").select("id,etat,format,prevu_le,titre,legende,images,video").eq("client", d.client).in("etat", ["client", "valide"]).order("prevu_le").limit(40); if (error) throw error;
      const C = L.flatMap((p) => [...p.images, p.video]).filter(Boolean), { data: S } = C.length ? await stock.createSignedUrls(C, 3600) : { data: [] }, U = new Map((S ?? []).map((s) => [s.path, s.signedUrl]));
      return json({ posts: L.map((p) => ({ ...p, images: p.images.map((i: string) => U.get(i)).filter(Boolean), video: p.video ? U.get(p.video) ?? null : null })) });
    }
    if (b.action === "avis") {
      if (!UUID.test(String(b.id))) return json({ erreur: "publication inconnue" }, 400);
      const bon = b.ok === true, retour = texte(b.retour, 1000); if (!bon && !retour) return json({ erreur: "Dites-nous ce que vous aimeriez changer." }, 400);
      const { data: x, error } = await db.from("daedalus_posts").update({ etat: bon ? "valide" : "a_corriger", retour: bon ? "" : retour, retour_par: bon ? "" : "le client", maj_le: new Date().toISOString() }).eq("id", b.id).eq("client", d.client).eq("etat", "client").select("titre"); if (error) throw error;
      if (!x.length) return json({ erreur: "Cette publication a changé. Rechargez la page." }, 409);
      const quoi = bon ? `Le client valide : ${x[0].titre}` : `Le client demande un changement : ${x[0].titre}`;
      const R = await Promise.all([db.from("daedalus_journal").insert({ client: d.client, service: "instagram", qui: d.nom, quoi: bon ? quoi : `${quoi}. « ${retour} »` }), db.from("daedalus_rappels").upsert({ id: `avis-${b.id}-${Date.now()}`, qui: "Hippolyte", le: new Date().toISOString(), titre: `${d.nom} ${bon ? "valide un post" : "veut changer un post"}`.slice(0, 100), corps: (bon ? x[0].titre : retour).slice(0, 200), url: `/?client=${d.client}`, source: "depot" })]);
      R.forEach((z) => z.error && console.error(`depot-client, avis : ${z.error.message}`)); return json({ ok: true });
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) { console.error(`depot-client : ${(e as Error).message}`); return json({ erreur: "Service indisponible. Réessayez dans un instant." }, 500); }
});
