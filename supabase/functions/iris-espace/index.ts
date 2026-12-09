import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "content-type" };
const sansGras = (t: unknown) => String(t ?? "").replace(/\*/g, "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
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
  return new Response(JSON.stringify(corps), { headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "max-age=60" } });
});
