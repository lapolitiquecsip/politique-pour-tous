import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { refusSiHorsEquipe } from "../_shared/equipe.ts";

/**
 * L'Analyste dans DAEDALUS (14/12/2026, demande d'Hippolyte : « je ne dois pas voir plein de données : seulement le
 * résultat de l'analyse, avec des recommandations sur notre stratégie de croissance »).
 * GET ?projet=lpcs|chinois → JSON en lecture seule :
 *   connexion (le compte TikTok du projet est-il branché ?), compte (abonnés, gagnés 24 h / 7 j / 30 j),
 *   a_faire (les recommandations en cours, de la dernière stratégie et des dernières analyses),
 *   strategie (la note de la semaine), concurrents (la dernière lecture des concurrents + la liste suivie),
 *   posts (nos posts récents avec leur verdict), notes (tout l'historique court).
 * Rien de secret (aucun jeton). Données écrites par src/scripts/marketing/analyste.ts (dépôt backend) et par Iris.
 * Déploiement : supabase functions deploy analyste-espace --no-verify-jwt
 */
const env = (k: string) => Deno.env.get(k) ?? "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "authorization, content-type" };
const PLATEFORME_TIKTOK: Record<string, string> = { lpcs: "tiktok", chinois: "tiktok_chinois" };

const aLAge = (serie: any[], age: number) => {
  let m: any = null;
  for (const p of serie ?? []) if (p.vues != null && Math.abs(p.age_h - age) <= Math.max(0.6, age * 0.35) && (!m || Math.abs(p.age_h - age) < Math.abs(m.age_h - age))) m = p;
  return m ? Number(m.vues) : null;
};
const mediane = (v: (number | null)[]) => { const t = v.filter((x): x is number => x != null).sort((a, b) => a - b); const n = t.length; return n ? (n % 2 ? t[(n - 1) / 2] : (t[n / 2 - 1] + t[n / 2]) / 2) : null; };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const refus = await refusSiHorsEquipe(req, CORS);
  if (refus) return refus;
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  const projet = new URL(req.url).searchParams.get("projet") ?? "lpcs";
  if (!PLATEFORME_TIKTOK[projet]) return json({ erreur: "projet inconnu" }, 400);
  const s = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

  const [{ data: jeton }, { data: lus }, { data: points }, { data: posts }, { data: notes }, { data: comps }] = await Promise.all([
    s.from("jetons_reseaux").select("compte, maj_le").eq("plateforme", PLATEFORME_TIKTOK[projet]).maybeSingle(),
    s.from("qg_etat").select("cle, valeur").like("cle", `analyste_lu_${projet}_%`),
    s.from("analyste_compte").select("plateforme, releve_le, abonnes, likes, videos").eq("projet", projet).gte("releve_le", new Date(Date.now() - 35 * 864e5).toISOString()).order("releve_le"),
    s.from("iris_nos_posts").select("plateforme, post_id, url, publie_le, format, legende, miniature, dernier, serie").eq("projet", projet).gte("publie_le", new Date(Date.now() - 45 * 864e5).toISOString()).order("publie_le", { ascending: false }),
    s.from("analyste_notes").select("sorte, cible, titre, resume, verdict, recommandations, details, cree_le").eq("projet", projet).order("cree_le", { ascending: false }).limit(60),
    s.from("iris_comptes").select("plateforme, pseudo, nom, url, abonnes").eq("projet", projet).eq("categorie", "concurrent").eq("statut", "analyste").order("abonnes", { ascending: false, nullsFirst: false }),
  ]);

  // Le compte : dernier relevé et abonnés gagnés, par réseau.
  const compte: Record<string, any> = {};
  for (const plat of ["tiktok", "instagram"]) {
    const ps = (points ?? []).filter((p: any) => p.plateforme === plat);
    if (!ps.length) continue;
    const der: any = ps[ps.length - 1];
    const gagne = (jours: number) => { const t = Date.now() - jours * 864e5; const p: any = [...ps].reverse().find((x: any) => Date.parse(x.releve_le) <= t); return p && der.abonnes != null && p.abonnes != null ? der.abonnes - p.abonnes : null; };
    const parJour = new Map<string, number>();
    for (const p of ps as any[]) if (p.abonnes != null) parJour.set(String(p.releve_le).slice(0, 10), p.abonnes);
    compte[plat] = { abonnes: der.abonnes, likes: der.likes, videos: der.videos, releve_le: der.releve_le, gagnes_24h: gagne(1), gagnes_7j: gagne(7), gagnes_30j: gagne(30), courbe: [...parJour].map(([jour, abonnes]) => ({ jour, abonnes })) };
  }

  // Nos posts, chacun avec son verdict (analyse complète si elle existe, sinon la note de départ).
  const parCible = new Map<string, any>();
  for (const n of (notes ?? []) as any[]) if ((n.sorte === "post" || n.sorte === "demarrage") && (!parCible.has(n.cible) || n.sorte === "post")) parCible.set(n.cible, n);
  const lignes = (posts ?? []) as any[];
  const normale24 = (plat: string) => mediane(lignes.filter(p => p.plateforme === plat).map(p => aLAge(p.serie, 24)));
  const n24: Record<string, number | null> = { tiktok: normale24("tiktok"), instagram: normale24("instagram") };
  const nosPosts = lignes.slice(0, 24).map(p => {
    const note = parCible.get(p.post_id);
    const v24 = aLAge(p.serie, 24);
    return {
      plateforme: p.plateforme, url: p.url, publie_le: p.publie_le, format: p.format, miniature: p.miniature,
      titre: String(p.legende ?? "").split("\n")[0].slice(0, 110), vues: p.dernier?.vues ?? null, age_h: Math.round(Number(p.dernier?.age_h ?? 0)),
      x_normale_24h: v24 && n24[p.plateforme] ? Math.round((v24 / n24[p.plateforme]!) * 10) / 10 : null,
      verdict: note?.verdict ?? null, resume: note?.resume ?? null, analyse: note?.sorte === "post" ? { titre: note.titre, recommandations: note.recommandations, points: note.details?.points ?? [] } : null,
    };
  });

  const toutes = (notes ?? []) as any[];
  const strategie = toutes.find(n => n.sorte === "semaine") ?? null;
  const lectureConcurrents = toutes.find(n => n.sorte === "concurrents") ?? null;
  // « À faire » : les recommandations de la stratégie de la semaine, puis celles des 7 derniers jours (sans doublon).
  const vues = new Set<string>();
  const aFaire: any[] = [];
  for (const n of [strategie, ...toutes.filter(n => n.sorte !== "demarrage" && Date.now() - Date.parse(n.cree_le) < 7 * 864e5)].filter(Boolean)) {
    for (const r of (n.recommandations ?? []) as any[]) {
      const k = `${r.action}|${String(r.quoi).toLowerCase().slice(0, 60)}`;
      if (vues.has(k)) continue;
      vues.add(k);
      aFaire.push({ ...r, source: n.sorte, le: n.cree_le });
    }
  }

  const lu = Object.fromEntries((lus ?? []).map((x: any) => [String(x.cle).replace(`analyste_lu_${projet}_`, ""), x.valeur]));
  return json({
    projet, genere_le: new Date().toISOString(),
    connexion: {
      tiktok: { connecte: !!jeton, compte: jeton?.compte ?? null, officiel: projet === "chinois", appli_prete: projet !== "chinois" || (!!env("TIKTOK_CLIENT_KEY") && !!env("TIKTOK_CLIENT_SECRET")), dernier_releve: lu.tiktok ?? null },
      instagram: projet === "lpcs" ? { dernier_releve: lu.instagram ?? null } : null,
    },
    compte, a_faire: aFaire.slice(0, 10), strategie,
    concurrents: { lecture: lectureConcurrents, suivis: comps ?? [] },
    posts: nosPosts,
    notes: toutes.filter(n => n.sorte !== "demarrage").slice(0, 20),
  });
});
