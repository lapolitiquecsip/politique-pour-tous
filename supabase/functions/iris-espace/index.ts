import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { refusSiHorsEquipe } from "../_shared/equipe.ts";

/**
 * Iris dans l'app interne DAEDALUS (09/12/2026, demande d'Hippolyte : « Iris doit être branchée sur cet espace de
 * travail : l'analyse chaque jour du compte, les vidéos dont on devrait reprendre le thème et la structure »).
 * GET → JSON en lecture seule :
 *   bilan (dernier bilan du compte + lecture d'Iris), historique (14 jours), strategie (à faire / continuer / arrêter),
 *   selection (les sujets proposés à Hippolyte), a_reprendre (vidéos de la niche qui ont surperformé, < 7 jours,
 *   décomposées : accroche, déroulé, déclencheur, à notre sauce), hypotheses (tests en cours), formats.
 * Rien de secret (pas de jeton, pas de transcription intégrale). Déploiement : supabase functions deploy iris-espace --no-verify-jwt
 */
const env = (k: string) => Deno.env.get(k) ?? "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "authorization, content-type" };
const sansGras = (t: unknown) => String(t ?? "").replace(/\*/g, "");

/* ── EN DIRECT (09/12 : « c'est pas en temps réel ! ») ──
 * À chaque ouverture : abonnés Instagram et chiffres de nos derniers posts lus à l'instant dans l'API Instagram ;
 * TikTok = dernier relevé d'Iris (toutes les heures). Chaque post comparé à nos posts précédents AU MÊME ÂGE. */
const COMPTE_IG = "17841472097024685";
async function ig(s: any, chemin: string, params: Record<string, string>) {
  const { data } = await s.from("jetons_reseaux").select("jeton").eq("plateforme", "instagram").maybeSingle();
  const j = data?.jeton as string | undefined;
  if (!j) throw new Error("pas de jeton Instagram");
  const base = j.startsWith("EAA") ? "https://graph.facebook.com/v23.0" : "https://graph.instagram.com/v23.0";
  const r = await fetch(`${base}/${chemin}?${new URLSearchParams({ ...params, access_token: j })}`, { signal: AbortSignal.timeout(8000) });
  const t = await r.json();
  if (!r.ok) throw new Error(String(t?.error?.message ?? r.status));
  return t;
}
async function mesuresIG(s: any, id: string, format: string): Promise<Record<string, number>> {
  let reste = format === "reel" ? ["reach", "views", "likes", "comments", "saved", "shares"] : ["reach", "views", "likes", "comments", "saved", "shares", "follows"];
  for (let i = 0; i < 4 && reste.length; i++) {
    try {
      const r = await ig(s, `${id}/insights`, { metric: reste.join(",") });
      return Object.fromEntries((r.data ?? []).map((x: any) => [x.name, Number(x.values?.[0]?.value ?? x.total_value?.value ?? 0)]));
    } catch (e) {
      const m = /support the (\w+) metric/.exec((e as Error).message);
      if (!m) return {};
      reste = reste.filter((x) => x !== m[1]);
    }
  }
  return {};
}
const aLAge = (serie: any[], age: number, cle: string) => {
  let m: any = null;
  for (const p of serie ?? []) if (p[cle] != null && Math.abs(p.age_h - age) <= Math.max(0.6, age * 0.35) && (!m || Math.abs(p.age_h - age) < Math.abs(m.age_h - age))) m = p;
  return m ? Number(m[cle]) : null;
};
const mediane = (v: number[]) => { const t = [...v].sort((a, b) => a - b); const n = t.length; return n ? (n % 2 ? t[(n - 1) / 2] : (t[n / 2 - 1] + t[n / 2]) / 2) : NaN; };
async function enDirect(s: any, abonnesMatin: any) {
  const [{ data: nos }, { data: tt }, { data: igHist }] = await Promise.all([
    s.from("iris_nos_posts").select("plateforme, post_id, url, publie_le, format, legende, miniature, dernier, serie, retour").gte("publie_le", new Date(Date.now() - 60 * 864e5).toISOString()).order("publie_le", { ascending: false }),
    s.from("qg_etat").select("valeur").eq("cle", "iris_direct_tiktok").maybeSingle(),
    s.from("instagram_posts").select("media_id, format, publie_le, portee, vues").not("publie_le", "is", null),
  ]);
  const posts = (nos ?? []) as any[];
  let abonnesIG: number | null = null, erreurIG: string | null = null;
  const live = new Map<string, any>();
  try {
    const moi = await ig(s, COMPTE_IG, { fields: "followers_count" });
    abonnesIG = moi.followers_count ?? null;
    const m = await ig(s, `${COMPTE_IG}/media`, { fields: "id,media_type,media_product_type,timestamp,permalink,caption,thumbnail_url,media_url", limit: "10" });
    const recents = ((m.data ?? []) as any[]).filter((x) => Date.now() - Date.parse(x.timestamp) < 10 * 864e5);
    await Promise.all(recents.map(async (x) => {
      const format = x.media_product_type === "REELS" ? "reel" : x.media_type === "CAROUSEL_ALBUM" ? "carrousel" : "image";
      const v = await mesuresIG(s, x.id, format);
      live.set(x.id, { plateforme: "instagram", post_id: x.id, url: x.permalink, publie_le: x.timestamp, format, legende: x.caption ?? "", miniature: x.thumbnail_url ?? x.media_url ?? null,
        point: { le: new Date().toISOString(), age_h: (Date.now() - Date.parse(x.timestamp)) / 3600e3, vues: v.views ?? null, portee: v.reach ?? null, partages: v.shares ?? null, enregistrements: v.saved ?? null, commentaires: v.comments ?? null, likes: v.likes ?? null, abonnements: v.follows ?? null } });
    }));
  } catch (e) { erreurIG = (e as Error).message; }
  const famille = (f: string) => (f === "reel" || f === "video" ? "video" : "image");
  const liste: any[] = [];
  const dejaVus = new Set<string>();
  const ajouter = (x: any, point: any, direct: boolean) => {
    const cle = x.plateforme === "instagram" && x.format !== "reel" ? "portee" : "vues";
    const age = point?.age_h ?? 0;
    const refs = posts.filter((y) => y.post_id !== x.post_id && y.plateforme === x.plateforme && famille(y.format) === famille(x.format) && Date.parse(y.publie_le) < Date.parse(x.publie_le))
      .map((y) => aLAge(y.serie ?? [], age, cle)).filter((v): v is number => v != null && v > 0);
    const finals = refs.length >= 3 ? [] : posts.filter((y) => y.post_id !== x.post_id && y.plateforme === x.plateforme && famille(y.format) === famille(x.format) && Date.parse(y.publie_le) < Date.parse(x.publie_le) && (y.dernier?.age_h ?? 0) >= age)
      .map((y) => Number(y.dernier?.[cle])).filter((v) => Number.isFinite(v) && v > 0);
    // Instagram : l'historique complet de nos posts (instagram_posts, valeurs finales) quand les courbes manquent.
    const hist = refs.length >= 3 || finals.length >= 3 || x.plateforme !== "instagram" ? [] : ((igHist ?? []) as any[])
      .filter((y) => y.media_id !== x.post_id && famille(y.format) === famille(x.format) && Date.parse(y.publie_le) < Date.parse(x.publie_le))
      .map((y) => Number(y[cle])).filter((v) => Number.isFinite(v) && v > 0);
    const normale = refs.length >= 3 ? mediane(refs) : finals.length >= 3 ? mediane(finals) : hist.length >= 3 ? mediane(hist) : null;
    const valeur = point?.[cle] ?? null;
    const ratio = valeur != null && normale ? Math.round((valeur / normale) * 100) / 100 : null;
    const verdict = ratio == null || age < 3 ? (age < 3 ? "trop_tot" : "sans_repere") : ratio >= 1.3 ? "marche" : ratio <= 0.7 ? "ne_marche_pas" : "normal";
    const r = (posts.find((y) => y.plateforme === x.plateforme && y.post_id === x.post_id) ?? x).retour ?? {};
    liste.push({ plateforme: x.plateforme, url: x.url, publie_le: x.publie_le, format: x.format, miniature: x.miniature,
      titre: String(x.legende ?? "").split("\n")[0].replace(/\s+/g, " ").trim().slice(0, 110), age_h: Math.round(age * 10) / 10, mesure: cle, valeur,
      normale: normale ? Math.round(normale) : null, repere: refs.length >= 3 ? "meme_age" : finals.length >= 3 || hist.length >= 3 ? "final" : null, ratio, verdict,
      partages: point?.partages ?? null, enregistrements: point?.enregistrements ?? null, commentaires: point?.commentaires ?? null, likes: point?.likes ?? null,
      releve_le: point?.le ?? null, direct, analyse: r.analyse ?? null });
  };
  for (const [, x] of live) { ajouter(x, x.point, true); dejaVus.add(`instagram:${x.post_id}`); }
  // Un post Instagram absent de l'API alors qu'elle répond = supprimé (ex. le doublon du 09/12) : pas affiché.
  for (const x of posts) if (!dejaVus.has(`${x.plateforme}:${x.post_id}`) && Date.now() - Date.parse(x.publie_le) < 10 * 864e5 && !(x.plateforme === "instagram" && !erreurIG && live.size)) ajouter(x, x.dernier, false);
  liste.sort((a, b) => b.publie_le.localeCompare(a.publie_le));
  const tv = (tt?.valeur ?? {}) as any;
  return {
    le: new Date().toISOString(), erreur_instagram: erreurIG,
    abonnes: { instagram: abonnesIG, tiktok: tv.abonnes ?? null, tiktok_le: tv.le ?? null, matin: abonnesMatin ?? null },
    posts: liste,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const refus = await refusSiHorsEquipe(req, CORS);
  if (refus) return refus;
  const s = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const depuis7 = new Date(Date.now() - 7 * 864e5).toISOString();
  const [bilans, strat, sel, pep, hyp, fmt, rap] = await Promise.all([
    s.from("iris_bilans").select("jour, chiffres, texte, lecture, lecture_le").order("jour", { ascending: false }).limit(14),
    s.from("qg_etat").select("valeur").eq("cle", "iris_strategie").maybeSingle(),
    s.from("qg_demandes").select("id, cree_le, statut, apercu").eq("action", "choisir_sujet").order("cree_le", { ascending: false }).limit(1),
    s.from("iris_pepites").select("url, plateforme, auteur, auteur_nom, auteur_abonnes, publie_le, duree_s, legende, vues, partages, enregistrements, commentaires, ratio, outlier, pilier, format_iris, medias, decomposition, analyse_le")
      .eq("statut", "analysee").gte("publie_le", depuis7).order("ratio", { ascending: false }).limit(16),
    s.from("iris_hypotheses").select("slug, enonce, pilier, variable, mesure, statut, essais, effet").order("maj_le", { ascending: false }).limit(8),
    s.from("iris_formats").select("slug, nom, description, ratio_median, exemples, score_chez_nous, statut").order("exemples", { ascending: false }).limit(8),
    s.from("iris_rapports").select("*").order("cree_le", { ascending: false }).limit(1),
  ]);
  // Les retours sur NOS posts (09/12) : mesure à 24 h / 48 h au même âge + analyse d'Iris (à améliorer, à garder, leçon).
  const { data: retours } = await s.from("iris_nos_posts").select("plateforme, url, publie_le, format, legende, miniature, dernier, retour")
    .gte("publie_le", new Date(Date.now() - 21 * 864e5).toISOString()).order("publie_le", { ascending: false }).limit(40);
  const b = bilans.data?.[0];
  const lecture = (b?.lecture ?? {}) as any;
  const pourquoi = new Map(((lecture.posts ?? []) as any[]).map((x) => [String(x.post_id), x]));
  const st = (strat.data?.valeur ?? null) as any;
  const d = sel.data?.[0];
  const corps = {
    maj_le: new Date().toISOString(),
    derniere_chasse: (rap.data?.[0] as any)?.cree_le ?? null,
    direct: await enDirect(s, (b?.chiffres as any)?.abonnes ?? null).catch((e) => ({ erreur: (e as Error).message })),
    bilan: b ? {
      jour: b.jour, texte: sansGras(b.texte), lecon: lecture.lecon ?? null, lu_le: b.lecture_le ?? null,
      abonnes: (b.chiffres as any)?.abonnes ?? null, site: (b.chiffres as any)?.site ?? [],
      posts: (((b.chiffres as any)?.posts ?? []) as any[]).map((p) => ({
        url: p.url, titre: p.titre, plateforme: p.plateforme, format: p.format, publie_le: p.publie_le, age_h: p.age_h,
        mesure: p.mesure, valeur: p.valeur, normale: p.normale, rapport: p.rapport, verdict: p.verdict,
        partages: p.partages, enregistrements: p.enregistrements, commentaires: p.commentaires, abonnements: p.abonnements,
        pourquoi: pourquoi.get(String(p.post_id))?.pourquoi ?? null, lecon: pourquoi.get(String(p.post_id))?.lecon ?? null,
      })),
    } : null,
    historique: (bilans.data ?? []).map((x: any) => {
      const posts = (x.chiffres?.posts ?? []) as any[];
      const n = (v: string) => posts.filter((p) => p.verdict === v).length;
      return { jour: x.jour, abonnes: x.chiffres?.abonnes ?? null, posts: posts.length, bons: n("marche"), faibles: n("ne_marche_pas") };
    }),
    strategie: st ? { le: st.le, texte: st.texte, a_faire: st.a_faire ?? [], a_continuer: st.a_continuer ?? [], a_arreter: st.a_arreter ?? [] } : null,
    selection: d ? { le: d.cree_le, statut: d.statut, choix: (d.apercu as any)?.choix ?? null, sujets: (d.apercu as any)?.sujets ?? [] } : null,
    a_reprendre: (pep.data ?? []).map((p: any) => {
      const dc = p.decomposition ?? {}, m = p.medias ?? {};
      return {
        url: p.url, plateforme: p.plateforme, auteur: p.auteur_nom || p.auteur, abonnes: p.auteur_abonnes, publie_le: p.publie_le, duree_s: p.duree_s ?? dc.duree_s ?? null,
        vues: p.vues, partages: p.partages, enregistrements: p.enregistrements, commentaires: p.commentaires, ratio: p.ratio, outlier: p.outlier,
        pilier: p.pilier ?? dc.pilier ?? null, format: p.format_iris, legende: String(p.legende ?? "").slice(0, 220),
        couverture: m.couverture ?? null, planche_accroche: m.accroche ?? null, planche_deroule: m.deroule ?? null,
        accroche: dc.accroche ?? null, deroule: dc.deroule ?? [], declencheur: dc.declencheur ?? null, rythme: dc.rythme ?? null,
        texte_ecran: dc.texte_ecran ?? null, a_notre_sauce: dc.a_notre_sauce ?? null, raison_partage: dc.raison_partage ?? null, ecarter: !!dc.ecarter,
      };
    }).filter((p) => !p.ecarter),
    retours: (retours ?? []).map((x: any) => {
      const r = x.retour ?? {}, d = x.dernier ?? {};
      const mesure = x.plateforme === "instagram" && x.format !== "reel" ? "portee" : "vues";
      return {
        plateforme: x.plateforme, url: x.url, publie_le: x.publie_le, format: x.format, miniature: x.miniature,
        titre: String(x.legende ?? "").split("\n")[0].replace(/\s+/g, " ").trim().slice(0, 110),
        age_h: d.age_h ?? null, mesure, valeur: d[mesure] ?? null, partages: d.partages ?? null, enregistrements: d.enregistrements ?? null,
        h24: r.h24 ?? null, h48: r.h48 ?? null, analyse: r.analyse ?? null,
        verdict: r.analyse?.verdict ?? r.h48?.verdict ?? r.h24?.verdict ?? null,
      };
    }),
    hypotheses: hyp.data ?? [],
    formats: fmt.data ?? [],
  };
  return new Response(JSON.stringify(corps), { headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
});
