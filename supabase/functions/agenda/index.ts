import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { refusSiHorsEquipe } from "../_shared/equipe.ts";

/**
 * Agenda marketing de LPCS, en lecture (09/12/2026) — pour la page « Marketing » de l'app interne DAEDALUS
 * (Hippolyte et son associé). GET → JSON :
 *   { projet, comptes, calendrier (semaine type), regles, raisons,
 *     creneaux (7 jours passés + 14 à venir : prévu, sujet, état, ce qui a VRAIMENT été posté avec ses chiffres et le
 *     retour d'Iris), hors_agenda (nos posts des 14 derniers jours sans créneau) }
 * Rien de secret : ni jeton, ni lien de fichier. Source : instagram_strategie, agenda_posts, iris_nos_posts.
 * Déploiement : supabase functions deploy agenda --no-verify-jwt
 */
const env = (k: string) => Deno.env.get(k) ?? "";
// regles / raisons : jsonb ou texte JSON selon la colonne → toujours un objet { titre: texte }.
const objet = (v: unknown): Record<string, unknown> => {
  if (v && typeof v === "object") return v as Record<string, unknown>;
  if (typeof v === "string") { try { const o = JSON.parse(v); return o && typeof o === "object" ? o : { note: v }; } catch { return { note: v }; } }
  return {};
};
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "authorization, content-type" };

/** Un de nos posts, tel que DAEDALUS l'affiche : où, quand, combien, et le retour d'Iris. */
function post(x: any) {
  const d = x.dernier ?? {}, r = x.retour ?? {};
  const mesure = x.plateforme === "instagram" && x.format !== "reel" ? "portee" : "vues";
  const verdict = r.analyse?.verdict ?? r.h48?.verdict ?? r.h24?.verdict ?? null;
  return {
    plateforme: x.plateforme, post_id: x.post_id, url: x.url, publie_le: x.publie_le, format: x.format, miniature: x.miniature,
    titre: String(x.legende ?? "").split("\n")[0].replace(/\s+/g, " ").trim().slice(0, 110),
    age_h: d.age_h ?? null, mesure, valeur: d[mesure] ?? null, partages: d.partages ?? null, enregistrements: d.enregistrements ?? null,
    commentaires: d.commentaires ?? null, abonnements: d.abonnements ?? null,
    h24: r.h24 ? { ratio: r.h24.ratio, verdict: r.h24.verdict, valeur: r.h24.valeur, normale: r.h24.normale } : null,
    h48: r.h48 ? { ratio: r.h48.ratio, verdict: r.h48.verdict, valeur: r.h48.valeur, normale: r.h48.normale } : null,
    verdict, analyse: r.analyse ? { pourquoi: r.analyse.pourquoi, a_ameliorer: r.analyse.a_ameliorer ?? [], garder: r.analyse.garder ?? [], lecon: r.analyse.lecon } : null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const refus = await refusSiHorsEquipe(req, CORS);
  if (refus) return refus;
  const s = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const debut = new Date(Date.now() - 7 * 864e5).toISOString();
  const [{ data: strat }, { data: lignes }, { data: jetons }, { data: nos }, { data: tt }] = await Promise.all([
    s.from("instagram_strategie").select("version, active_depuis, calendrier, regles, raisons").eq("statut", "active").maybeSingle(),
    s.from("agenda_posts").select("creneau, format, contenu, pilier, plateformes, statut, sujet, demande, publications, publie_le")
      .gte("creneau", debut).lte("creneau", new Date(Date.now() + 14 * 864e5).toISOString()).order("creneau"),
    s.from("jetons_reseaux").select("plateforme, compte"),
    s.from("iris_nos_posts").select("plateforme, post_id, url, publie_le, format, legende, miniature, dernier, retour")
      .gte("publie_le", new Date(Date.now() - 14 * 864e5).toISOString()).order("publie_le", { ascending: false }),
    s.from("qg_etat").select("valeur").eq("cle", "iris_direct_tiktok").maybeSingle(),
  ]);
  const { data: rev } = await s.from("qg_etat").select("valeur").eq("cle", "agenda_revision").maybeSingle();
  const ids = (lignes ?? []).map((l) => l.demande).filter(Boolean);
  const { data: dem } = ids.length ? await s.from("qg_demandes").select("id, titre, statut").in("id", ids) : { data: [] as any[] };
  const titre = new Map((dem ?? []).map((d: any) => [d.id, d]));
  const parCle = new Map((nos ?? []).map((x: any) => [`${x.plateforme}:${x.post_id}`, x]));
  const rattaches = new Set<string>();
  const creneaux = (lignes ?? []).map((l: any) => {
    const publications = ((l.publications ?? []) as any[]).map((p) => { const k = `${p.plateforme}:${p.post_id}`; rattaches.add(k); const x = parCle.get(k); return x ? post(x) : { ...p, titre: null }; });
    return {
      creneau: l.creneau, format: l.format, contenu: l.contenu, pilier: l.pilier, plateformes: l.plateformes, statut: l.statut, publie_le: l.publie_le,
      sujet: l.sujet ?? (l.demande ? (titre.get(l.demande) as any)?.titre ?? null : null), publications,
    };
  });
  const compte = (p: string) => (jetons ?? []).find((j: any) => j.plateforme === p)?.compte ?? null;
  const ig = compte("instagram"), tiktok = compte("tiktok") ?? (tt?.valeur as any)?.pseudo ?? null;
  return new Response(JSON.stringify({
    projet: "La Politique c'est Simple",
    maj_le: new Date().toISOString(),
    comptes: [
      { reseau: "instagram", pseudo: ig, url: ig ? `https://www.instagram.com/${ig}/` : null },
      { reseau: "tiktok", pseudo: tiktok, url: tiktok ? `https://www.tiktok.com/@${tiktok}` : null, note: compte("tiktok") ? null : "publication auto à brancher" },
    ],
    strategie: strat ? { version: strat.version, depuis: strat.active_depuis } : null,
    calendrier: strat?.calendrier ?? {},
    regles: objet(strat?.regles),
    raisons: objet(strat?.raisons),
    revision: rev?.valeur ?? null,   // bilan du dimanche : notes par thème et par moment, changements appliqués
    creneaux,
    prochains: creneaux.filter((c) => Date.parse(c.creneau) > Date.now() - 12 * 3600e3),
    hors_agenda: (nos ?? []).filter((x: any) => !rattaches.has(`${x.plateforme}:${x.post_id}`)).map(post),
  }), { headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "max-age=60" } });
});
