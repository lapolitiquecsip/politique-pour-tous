import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { refusSiHorsEquipe } from "../_shared/equipe.ts";

/**
 * Ce qu'on fait pour chaque client de DAEDALUS (01/01/2027) : services, stratégie, posts, site, référencement, journal.
 *   POST { action: "lire", client }                         → { projet, posts, taches, journal }
 *   POST { action: "tous" }                                 → { projets: [{ client, services, a_valider, ... }] }
 *   POST { action: "projet", client, nom, champs }          services, agents, validation_client, consignes, site
 *   POST { action: "strategie", client, choix, retour? }    choix : valider | refaire
 *   POST { action: "post", id, choix, ... }                 choix : valider | corriger (retour) | refuser | modifier (legende, prevu_le) | publie (lien?)
 *   POST { action: "tache", client, service, id?, titre?, detail?, etat?, supprimer? }
 *   POST { action: "journal", client, service, qui, quoi, lien? }
 *   Créations faites par Hippolyte avec ses IA (programme « apercus.py » du PC) :
 *   POST { action: "creation_deposer", client, types }      → { fichiers: [{ chemin, url }] } adresses d'envoi, une par fichier
 *   POST { action: "creation", client, cle, genre, titre, legende, images, video? }   range ou remplace ; les anciennes images sont effacées
 *   POST { action: "creation_supprimer", client, cle }
 *   POST { action: "creation_post", client, cle, legende, prevu_le? }   en fait un post programmé, ou y envoie la nouvelle version
 * ACCÈS : équipe DAEDALUS, ou clé service (les agents du serveur). Déploiement : --no-verify-jwt.
 */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const CLIENT = /^[A-Za-z0-9_-]{1,80}$/, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, SERVICES = ["instagram", "site", "seo"];
// deno-lint-ignore no-explicit-any
type O = Record<string, any>;
const texte = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const adresse = (v: unknown) => { const t = texte(v, 400); return /^https:\/\/[^\s<>"']+$/.test(t) ? t : ""; };
const CLE = /^(instagram|site)\/[^\\\u0000-\u001f]{1,180}$/, EXT = ["jpg", "mp4"], DOSSIER = "daedalus-depots";
// Les étapes de départ : posées une seule fois, quand le service est coché.
const DEPART: Record<string, string[]> = {
  site: ["Ce que le site doit faire", "Textes, photos et tarifs reçus", "Première version en ligne", "Retours du client pris en compte", "Nom de domaine relié", "Site publié"],
  seo: ["Fiche Google à jour : adresse, horaires, photos", "Même nom, adresse et téléphone partout", "Titres et descriptions des pages", "Pages par prestation et par ville", "Avis : demander et répondre", "Site connu de Google (Search Console)"],
  instagram: [],
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const refus = await refusSiHorsEquipe(req, CORS); if (refus) return refus;
  if (req.method !== "POST") return json({ erreur: "méthode refusée" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } }), le = new Date().toISOString();
  // deno-lint-ignore no-explicit-any
  const ok = async (p: PromiseLike<{ data: any; error: any }>) => { const { data, error } = await p; if (error) throw error; return data; };
  const noter = (client: string, service: string, qui: string, quoi: string, lien: string | null = null) => ok(db.from("daedalus_journal").insert({ client, service, qui, quoi, lien }));
  try {
    const b: O = await req.json().catch(() => ({}));
    if (b.action === "tous") {
      const [P, L] = await Promise.all([ok(db.from("daedalus_projets").select("client,services,agents,strategie_etat,site")), ok(db.from("daedalus_posts").select("client,etat").in("etat", ["a_valider", "client", "valide", "a_corriger"]))]);
      return json({ projets: P.map((p: O) => ({ ...p, posts: L.filter((x: O) => x.client === p.client).reduce((s: O, x: O) => ({ ...s, [x.etat]: (s[x.etat] ?? 0) + 1 }), {}) })) });
    }
    if (b.action === "post") {
      if (!UUID.test(String(b.id))) return json({ erreur: "post inconnu" }, 400);
      const p = await ok(db.from("daedalus_posts").select("*").eq("id", b.id).maybeSingle()); if (!p) return json({ erreur: "post inconnu" }, 404);
      const proj = await ok(db.from("daedalus_projets").select("validation_client").eq("client", p.client).single()), c: O = { maj_le: le }; let de = ["a_valider"];
      if (b.choix === "valider") { c.etat = proj.validation_client ? "client" : "valide"; c.retour = ""; }
      else if (b.choix === "sans_client") { de = ["a_valider", "client"]; c.etat = "valide"; c.retour = ""; }
      else if (b.choix === "corriger") { de = ["a_valider", "client", "valide"]; c.retour = texte(b.retour, 1000); if (!c.retour) return json({ erreur: "dis ce qu'il faut changer" }, 400); c.etat = "a_corriger"; c.retour_par = "Hippolyte"; }
      else if (b.choix === "refuser") { de = ["a_valider", "client", "valide", "a_corriger"]; c.etat = "refuse"; }
      else if (b.choix === "publie") { de = ["valide"]; c.etat = "publie"; c.publie_le = le; c.lien = adresse(b.lien) || null; }
      else if (b.choix === "modifier") {
        de = ["a_valider", "client", "valide"]; if (b.legende !== undefined) c.legende = texte(b.legende, 2200);
        if (b.prevu_le !== undefined) { const t = Date.parse(b.prevu_le); if (!t) return json({ erreur: "date illisible" }, 400); c.prevu_le = new Date(t).toISOString(); }
        // Un texte changé après l'accord du client doit lui être remontré.
        if (c.legende !== undefined && c.legende !== p.legende && p.etat === "valide" && proj.validation_client) c.etat = "client";
      } else return json({ erreur: "choix inconnu" }, 400);
      const x = await ok(db.from("daedalus_posts").update(c).eq("id", p.id).in("etat", de).select("id,etat")); if (!x.length) return json({ erreur: "ce post a changé entre-temps, recharge" }, 409);
      const M = p.medias ?? [];
      if (b.choix === "refuser" && M.length) await ok(db.from("daedalus_medias").update({ etat: "recu", pris_le: null, pris_par: null }).in("id", M).eq("etat", "pris"));
      if (b.choix === "publie" && M.length) await ok(db.from("daedalus_medias").update({ etat: "utilise", utilise_le: le, utilise_pour: `Post : ${p.titre}`.slice(0, 200) }).in("id", M));
      if (b.choix !== "modifier") await noter(p.client, "instagram", "Hippolyte", `${({ valider: proj.validation_client ? "Validé, envoyé au client" : "Validé", sans_client: "Validé sans attendre le client", corriger: "À corriger", refuser: "Refusé", publie: "Publié" } as O)[b.choix]} : ${p.titre}`, c.lien ?? null);
      return json({ ok: true, etat: x[0].etat });
    }
    const client = String(b.client); if (!CLIENT.test(client)) return json({ erreur: "client inconnu" }, 400);
    if (b.action === "lire") {
      const [projet, posts, taches, journal, creations] = await Promise.all([ok(db.from("daedalus_projets").select("*").eq("client", client).maybeSingle()), ok(db.from("daedalus_posts").select("id,etat,format,prevu_le,titre,legende,pourquoi,images,video,retour,retour_par,version,lien,publie_le,main:plan->main").eq("client", client).neq("etat", "refuse").order("prevu_le", { ascending: false }).limit(80)), ok(db.from("daedalus_taches").select("*").eq("client", client).order("ordre").order("titre")), ok(db.from("daedalus_journal").select("*").eq("client", client).order("le", { ascending: false }).limit(80)), ok(db.from("daedalus_creations").select("*").eq("client", client).order("maj_le", { ascending: false }).limit(200))]);
      const C = posts.flatMap((p: O) => [...p.images, p.video]).filter(Boolean), { data: S } = C.length ? await db.storage.from("daedalus-depots").createSignedUrls(C, 3600) : { data: [] }, U = new Map((S ?? []).map((s) => [s.path, s.signedUrl]));
      const K = [projet?.site?.apercu?.image, ...creations.flatMap((x: O) => [...x.images, x.video])].filter(Boolean), { data: Z } = K.length ? await db.storage.from(DOSSIER).createSignedUrls(K, 3600) : { data: [] };
      return json({ projet, taches, journal, creations, liens: Object.fromEntries((Z ?? []).filter((z) => z.signedUrl).map((z) => [z.path, z.signedUrl])), posts: posts.map((p: O) => ({ ...p, images: p.images.map((i: string) => U.get(i)).filter(Boolean), video: p.video ? U.get(p.video) ?? null : null })) });
    }
    if (b.action === "projet") {
      const nom = texte(b.nom, 120), c: O = b.champs ?? {}, m: O = { maj_le: le }; if (!nom) return json({ erreur: "nom manquant" }, 400);
      const avant = await ok(db.from("daedalus_projets").select("*").eq("client", client).maybeSingle());
      if (c.services) m.services = Object.fromEntries(SERVICES.map((s) => [s, c.services[s] === true]));
      for (const k of ["agents", "validation_client"]) if (typeof c[k] === "boolean") m[k] = c[k];
      if (c.consignes !== undefined) m.consignes = texte(c.consignes, 4000);
      if (c.site) m.site = { ...(avant?.site ?? {}), ...Object.fromEntries(["url", "depot", "domaine"].filter((k) => k in c.site).map((k) => [k, k === "domaine" ? texte(c.site[k], 120) : adresse(c.site[k])])) };
      // L'équipe lancée pour la première fois commence par la stratégie.
      if (m.agents && (m.services ?? avant?.services)?.instagram && (avant?.strategie_etat ?? "vide") === "vide") m.strategie_etat = "a_faire";
      const p = await ok(db.from("daedalus_projets").upsert({ client, nom, ...m }).select("*").single());
      for (const s of SERVICES) if (p.services[s] && !avant?.services?.[s] && DEPART[s].length) await ok(db.from("daedalus_taches").upsert(DEPART[s].map((titre, i) => ({ client, service: s, titre, ordre: (i + 1) * 10 })), { onConflict: "client,service,titre", ignoreDuplicates: true }));
      return json({ projet: p });
    }
    if (!await ok(db.from("daedalus_projets").select("client").eq("client", client).maybeSingle())) return json({ erreur: "choisis d'abord ce qu'on fait pour ce client" }, 404);
    if (String(b.action).startsWith("creation")) {
      const stock = db.storage.from(DOSSIER), mien = (v: unknown, e: string) => new RegExp(`^${client}/[0-9a-f-]{36}\\.${e}$`).test(String(v)), jeter = async (L: unknown[]) => { const C = L.filter(Boolean) as string[]; if (C.length) { const { error } = await stock.remove(C); if (error) console.error(`clients-projet, images : ${error.message}`); } };
      if (b.action === "creation_deposer") {
        const T = Array.isArray(b.types) ? b.types.map(String) : []; if (!T.length || T.length > 24 || !T.every((t: string) => EXT.includes(t))) return json({ erreur: "fichiers refusés" }, 400);
        return json({ fichiers: await Promise.all(T.map(async (t: string) => { const chemin = `${client}/${crypto.randomUUID()}.${t}`; return { chemin, url: (await ok(stock.createSignedUploadUrl(chemin))).signedUrl }; })) });
      }
      const cle = String(b.cle); if (!CLE.test(cle)) return json({ erreur: "création inconnue" }, 400);
      const x = await ok(db.from("daedalus_creations").select("*").eq("client", client).eq("cle", cle).maybeSingle());
      if (b.action === "creation") {
        const images = Array.isArray(b.images) ? b.images.map(String) : [], video = b.video ? String(b.video) : null, titre = texte(b.titre, 120);
        if (!["da", "post", "site"].includes(b.genre) || !titre || images.length > 20 || !(images.length || video) || !images.every((i: string) => mien(i, "jpg")) || (video && !mien(video, "mp4"))) return json({ erreur: "création refusée" }, 400);
        for (const f of [...images, video].filter(Boolean) as string[]) if (!(await stock.info(f)).data) return json({ erreur: "image pas encore arrivée" }, 409);
        await ok(db.from("daedalus_creations").upsert({ client, cle, service: cle.split("/")[0], genre: b.genre, titre, legende: texte(b.legende, 2200), images, video, version: (x?.version ?? 0) + 1, maj_le: le }));
        if (x) await jeter([...x.images, x.video]); else await noter(client, cle.split("/")[0], "Hippolyte", `${({ da: "Direction artistique", post: "Post créé", site: "Aperçu du site" } as O)[b.genre]} : ${titre}`);
        return json({ ok: true });
      }
      if (!x) return b.action === "creation_supprimer" ? json({ ok: true }) : json({ erreur: "création inconnue" }, 404);
      if (b.action === "creation_supprimer") { await ok(db.from("daedalus_creations").delete().eq("client", client).eq("cle", cle)); await jeter([...x.images, x.video]); return json({ ok: true }); }
      if (b.action === "creation_post") {
        if (x.genre !== "post") return json({ erreur: "ce n'est pas un post" }, 400);
        const t = b.prevu_le ? Date.parse(b.prevu_le) : NaN; if (b.prevu_le && !t) return json({ erreur: "date illisible" }, 400);
        const avant = x.post && await ok(db.from("daedalus_posts").select("id,etat,images,video,version,retour").eq("id", x.post).maybeSingle()), suite = avant && !["publie", "refuse"].includes(avant.etat);
        if (!suite && !t) return json({ erreur: "choisis une date" }, 400);
        // Le post a ses propres copies : retravailler la création ne change pas ce que le client a validé.
        const copier = async (f: string) => { const n = `${client}/${crypto.randomUUID()}.${f.split(".").pop()}`; await ok(stock.copy(f, n)); return n; };
        const images = await Promise.all(x.images.map(copier)), video = x.video ? await copier(x.video) : null, { validation_client: v } = await ok(db.from("daedalus_projets").select("validation_client").eq("client", client).single());
        const c: O = { etat: v ? "client" : "valide", format: video ? "reel" : images.length > 1 ? "carrousel" : "image", titre: x.titre, legende: b.legende === undefined ? x.legende : texte(b.legende, 2200), images, video, retour: "", retour_par: "", plan: { main: true, cle }, maj_le: le, ...(t ? { prevu_le: new Date(t).toISOString() } : {}) };
        let id = avant?.id;
        if (suite) { const L = await ok(db.from("daedalus_posts").update({ ...c, version: avant.version + 1 }).eq("id", id).in("etat", ["a_valider", "client", "a_corriger", "valide"]).select("id")); if (!L.length) { await jeter([...images, video]); return json({ erreur: "ce post a changé entre-temps, recharge" }, 409); } await jeter([...avant.images, avant.video]); }
        else id = (await ok(db.from("daedalus_posts").insert({ client, ...c }).select("id").single())).id;
        await ok(db.from("daedalus_creations").update({ post: id, post_version: x.version }).eq("client", client).eq("cle", cle));
        await noter(client, "instagram", "Hippolyte", `${suite ? "Nouvelle version" : "Programmé"}${v ? ", envoyé au client" : ""} : ${x.titre}`); return json({ ok: true, id });
      }
      return json({ erreur: "action inconnue" }, 400);
    }
    if (b.action === "strategie") {
      const r = texte(b.retour, 2000); if (!["valider", "refaire"].includes(b.choix) || (b.choix === "refaire" && !r)) return json({ erreur: "dis ce qu'il faut changer" }, 400);
      await ok(db.from("daedalus_projets").update(b.choix === "valider" ? { strategie_etat: "valide", strategie_retour: "", maj_le: le } : { strategie_etat: "a_faire", strategie_retour: r, maj_le: le }).eq("client", client)); await noter(client, "instagram", "Hippolyte", b.choix === "valider" ? "Stratégie validée" : `Stratégie à revoir : ${r.slice(0, 200)}`); return json({ ok: true });
    }
    if (!SERVICES.includes(b.service)) return json({ erreur: "service inconnu" }, 400);
    if (b.action === "tache") {
      if (b.id !== undefined && !UUID.test(String(b.id))) return json({ erreur: "étape inconnue" }, 400);
      if (b.supprimer) { await ok(db.from("daedalus_taches").delete().eq("id", String(b.id)).eq("client", client)); return json({ ok: true }); }
      const c: O = { maj_le: le }; if (b.titre !== undefined) c.titre = texte(b.titre, 160); if (b.detail !== undefined) c.detail = texte(b.detail, 1000);
      if (b.etat !== undefined) { if (!["a_faire", "en_cours", "client", "fait"].includes(b.etat)) return json({ erreur: "état inconnu" }, 400); c.etat = b.etat; }
      if (b.id) await ok(db.from("daedalus_taches").update(c).eq("id", b.id).eq("client", client)); else { if (!c.titre) return json({ erreur: "titre manquant" }, 400); await ok(db.from("daedalus_taches").upsert({ client, service: b.service, ...c }, { onConflict: "client,service,titre" })); }
      return json({ ok: true });
    }
    if (b.action === "journal") { const quoi = texte(b.quoi, 1000); if (!quoi) return json({ erreur: "texte manquant" }, 400); await noter(client, b.service, texte(b.qui, 40) || "IA", quoi, adresse(b.lien) || null); return json({ ok: true }); }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) { console.error(`clients-projet : ${(e as Error).message}`); return json({ erreur: "projet indisponible, réessaie" }, 500); }
});
