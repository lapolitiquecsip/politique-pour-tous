import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * Agenda marketing de LPCS, en lecture (09/12/2026) — pour la page « Marketing » de l'app interne DAEDALUS
 * (Hippolyte et son associé). GET → JSON :
 *   { projet, comptes, calendrier (semaine type), regles, raisons, prochains (14 jours : créneau, format, thème,
 *     sujet retenu, état, titre de la demande WhatsApp) }
 * Rien de secret : ni jeton, ni légende, ni lien de fichier. Source : instagram_strategie (active) + agenda_posts.
 * Déploiement : supabase functions deploy agenda --no-verify-jwt
 */
const env = (k: string) => Deno.env.get(k) ?? "";
// regles / raisons : jsonb ou texte JSON selon la colonne → toujours un objet { titre: texte }.
const objet = (v: unknown): Record<string, unknown> => {
  if (v && typeof v === "object") return v as Record<string, unknown>;
  if (typeof v === "string") { try { const o = JSON.parse(v); return o && typeof o === "object" ? o : { note: v }; } catch { return { note: v }; } }
  return {};
};
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "content-type" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const s = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const [{ data: strat }, { data: lignes }, { data: jetons }] = await Promise.all([
    s.from("instagram_strategie").select("version, active_depuis, calendrier, regles, raisons").eq("statut", "active").maybeSingle(),
    s.from("agenda_posts").select("creneau, format, contenu, pilier, plateformes, statut, sujet, demande")
      .gte("creneau", new Date(Date.now() - 12 * 3600e3).toISOString()).lte("creneau", new Date(Date.now() + 14 * 864e5).toISOString()).order("creneau"),
    s.from("jetons_reseaux").select("plateforme, compte"),
  ]);
  const ids = (lignes ?? []).map((l) => l.demande).filter(Boolean);
  const { data: dem } = ids.length ? await s.from("qg_demandes").select("id, titre, statut").in("id", ids) : { data: [] as any[] };
  const titre = new Map((dem ?? []).map((d: any) => [d.id, d]));
  const compte = (p: string) => (jetons ?? []).find((j: any) => j.plateforme === p)?.compte ?? null;
  const ig = compte("instagram"), tt = compte("tiktok");
  return new Response(JSON.stringify({
    projet: "La Politique c'est Simple",
    maj_le: new Date().toISOString(),
    comptes: [
      { reseau: "instagram", pseudo: ig, url: ig ? `https://www.instagram.com/${ig}/` : null },
      { reseau: "tiktok", pseudo: tt, url: tt ? `https://www.tiktok.com/@${tt}` : null, note: tt ? null : "à brancher" },
    ],
    strategie: strat ? { version: strat.version, depuis: strat.active_depuis } : null,
    calendrier: strat?.calendrier ?? {},
    regles: objet(strat?.regles),
    raisons: objet(strat?.raisons),
    prochains: (lignes ?? []).map((l: any) => ({
      creneau: l.creneau, format: l.format, contenu: l.contenu, pilier: l.pilier, plateformes: l.plateformes, statut: l.statut,
      sujet: l.sujet ?? (l.demande ? (titre.get(l.demande) as any)?.titre ?? null : null),
    })),
  }), { headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "max-age=60" } });
});
