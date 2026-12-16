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
/** Abonnés gagnés sur exactement N jours : le relevé de départ doit dater de N jours (marge : 1/7 de la durée, 6 h à 48 h).
 *  Pas de relevé assez ancien = null (jamais un écart sur une durée plus courte présenté comme « 7 j »). Règle du 16/12/2026. */
const gainSur = (pts: any[], jours: number): number | null => {
  const ok = pts.filter((p: any) => p.abonnes != null);
  const der = ok[ok.length - 1];
  if (!der) return null;
  const t = Date.now() - jours * 864e5, marge = Math.min(48, Math.max(6, jours * 24 / 7)) * 3600e3;
  const p = [...ok].reverse().find((x: any) => Date.parse(x.releve_le) <= t);
  return p && t - Date.parse(p.releve_le) <= marge ? Number(der.abonnes) - Number(p.abonnes) : null;
};
/** Écart depuis le tout premier relevé, avec sa date : ce qu'on affiche honnêtement tant qu'il n'y a pas N jours d'historique. */
const gainDepuisDebut = (pts: any[]) => {
  const ok = pts.filter((p: any) => p.abonnes != null);
  return ok.length >= 2 ? { gain: Number(ok[ok.length - 1].abonnes) - Number(ok[0].abonnes), depuis: ok[0].releve_le } : null;
};
/** Concurrents (un relevé par jour) : gain sur 7 jours seulement si un relevé date de J-7 ou J-8. */
const gain7jJours = (r: any[]): number | null => {
  if (r.length < 2) return null;
  const j7 = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), j8 = new Date(Date.now() - 8 * 864e5).toISOString().slice(0, 10);
  const p = [...r].reverse().find((x: any) => String(x.jour) <= j7);
  return p && String(p.jour) >= j8 ? Number(r[r.length - 1].abonnes) - Number(p.abonnes) : null;
};
/** Abonnés gagnés entre deux instants, lus sur les relevés (même règle que analyste.ts : null si trop espacés). */
const abonnesEntre = (points: any[], debut: number, fin: number, marge = 12 * 3600e3): number | null => {
  const ok = points.filter(p => p.abonnes != null);
  const a = [...ok].reverse().find(p => Date.parse(p.releve_le) <= debut && debut - Date.parse(p.releve_le) <= marge)
    ?? ok.find(p => Date.parse(p.releve_le) > debut && Date.parse(p.releve_le) - debut <= Math.min(marge / 2, 3 * 3600e3) && Date.parse(p.releve_le) < fin);
  if (a && Date.parse(a.releve_le) > debut) debut = Date.parse(a.releve_le);
  const b = [...ok].reverse().find(p => Date.parse(p.releve_le) <= fin);
  if (!a || !b || debut - Date.parse(a.releve_le) > marge || fin - Date.parse(b.releve_le) > marge || Date.parse(b.releve_le) <= Date.parse(a.releve_le)) return null;
  return Number(b.abonnes) - Number(a.abonnes);
};
/** Lundi 0 h (heure de Paris) de la semaine d'un instant. */
const lundiParis = (t: number) => {
  const d = new Date(new Date(t).toLocaleString("en-US", { timeZone: "Europe/Paris" }));
  const decalage = d.getTime() - t;
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); d.setHours(0, 0, 0, 0);
  return d.getTime() - decalage;
};
const mediane = (v: (number | null)[]) => { const t = v.filter((x): x is number => x != null).sort((a, b) => a - b); const n = t.length; return n ? (n % 2 ? t[(n - 1) / 2] : (t[n / 2 - 1] + t[n / 2]) / 2) : null; };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const refus = await refusSiHorsEquipe(req, CORS);
  if (refus) return refus;
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  const projet = new URL(req.url).searchParams.get("projet") ?? "lpcs";
  const s = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  // 17/12 : tout compte de la table comptes (créé dans DAEDALUS) a son Analyste et ses Stats, pas seulement lpcs/chinois.
  const { data: fiche } = await s.from("comptes").select("slug, reseaux").eq("slug", projet).maybeSingle();
  if (!fiche && !PLATEFORME_TIKTOK[projet]) return json({ erreur: "projet inconnu" }, 400);
  const platTikTok = PLATEFORME_TIKTOK[projet] ?? `tiktok_${projet}`;

  const [{ data: jeton }, { data: lus }, { data: points }, { data: posts }, { data: notes }, { data: comps }, { data: plan }] = await Promise.all([
    s.from("jetons_reseaux").select("compte, maj_le").eq("plateforme", platTikTok).maybeSingle(),
    s.from("qg_etat").select("cle, valeur").like("cle", `analyste_lu_${projet}_%`),
    s.from("analyste_compte").select("plateforme, releve_le, abonnes, likes, videos").eq("projet", projet).gte("releve_le", new Date(Date.now() - 60 * 864e5).toISOString()).order("releve_le"),
    s.from("iris_nos_posts").select("plateforme, post_id, url, publie_le, format, legende, miniature, dernier, serie").eq("projet", projet).gte("publie_le", new Date(Date.now() - 60 * 864e5).toISOString()).order("publie_le", { ascending: false }),
    s.from("analyste_notes").select("sorte, cible, titre, resume, verdict, recommandations, details, cree_le").eq("projet", projet).order("cree_le", { ascending: false }).limit(60),
    s.from("iris_comptes").select("id, plateforme, pseudo, nom, url, abonnes, notes").eq("projet", projet).eq("categorie", "concurrent").eq("statut", "analyste").order("abonnes", { ascending: false, nullsFirst: false }),
    s.from("qg_etat").select("valeur").eq("cle", `agenda_iris_${projet}`).maybeSingle(),
  ]);

  // Le compte : dernier relevé et abonnés gagnés, par réseau.
  const compte: Record<string, any> = {};
  for (const plat of ["tiktok", "instagram"]) {
    const ps = (points ?? []).filter((p: any) => p.plateforme === plat);
    if (!ps.length) continue;
    const der: any = ps[ps.length - 1];
    const gagne = (jours: number) => gainSur(ps as any[], jours);
    const parJour = new Map<string, number>();
    for (const p of ps as any[]) if (p.abonnes != null) parJour.set(String(p.releve_le).slice(0, 10), p.abonnes);
    compte[plat] = { abonnes: der.abonnes, likes: der.likes, videos: der.videos, releve_le: der.releve_le, gagnes_24h: gagne(1), gagnes_7j: gagne(7), gagnes_30j: gagne(30), gagnes_depuis: gagne(7) == null ? gainDepuisDebut(ps as any[]) : null, courbe: [...parJour].map(([jour, abonnes]) => ({ jour, abonnes })) };
  }

  // Nos posts, chacun avec son verdict (analyse complète si elle existe, sinon la note de départ).
  const parCible = new Map<string, any>();
  for (const n of (notes ?? []) as any[]) if ((n.sorte === "post" || n.sorte === "demarrage") && (!parCible.has(n.cible) || n.sorte === "post")) parCible.set(n.cible, n);
  const lignes = (posts ?? []) as any[];
  const normale24 = (plat: string) => mediane(lignes.filter(p => p.plateforme === plat).map(p => aLAge(p.serie, 24)));
  const n24: Record<string, number | null> = { tiktok: normale24("tiktok"), instagram: normale24("instagram") };
  // Abonnés gagnés après chaque post : de sa publication au post suivant du même réseau (24 h au plus).
  const apres = new Map<string, number | null>();
  for (const plat of ["tiktok", "instagram"]) {
    const ps = lignes.filter(p => p.plateforme === plat).sort((a, b) => String(a.publie_le).localeCompare(String(b.publie_le)));
    const pts = (points ?? []).filter((x: any) => x.plateforme === plat);
    ps.forEach((p, i) => { const t = Date.parse(p.publie_le), suivant = ps[i + 1] ? Date.parse(ps[i + 1].publie_le) : Infinity; apres.set(`${plat}:${p.post_id}`, abonnesEntre(pts, t, Math.min(suivant, t + 24 * 3600e3, Date.now()))); });
  }
  const nosPosts = lignes.slice(0, 40).map(p => {
    const note = parCible.get(p.post_id);
    const v24 = aLAge(p.serie, 24);
    const d = p.dernier ?? {};
    return {
      likes: d.likes ?? null, commentaires: d.commentaires ?? null, partages: d.partages ?? null, enregistrements: d.enregistrements ?? null,
      abonnes_gagnes_apres: apres.get(`${p.plateforme}:${p.post_id}`) ?? null,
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

  // Les semaines (lundi → dimanche, heure de Paris), réseau par réseau : posts, vues, abonnés gagnés. 8 semaines.
  const semaines: Record<string, any[]> = {};
  const lundi0 = lundiParis(Date.now());
  for (const plat of ["tiktok", "instagram"]) {
    const ps = lignes.filter(p => p.plateforme === plat), pts = (points ?? []).filter((x: any) => x.plateforme === plat);
    if (!ps.length && !pts.length) continue;
    semaines[plat] = Array.from({ length: 8 }, (_, i) => {
      const debut = lundiParis(lundi0 - i * 7 * 864e5 + 12 * 3600e3), fin = i === 0 ? Date.now() : lundiParis(lundi0 - (i - 1) * 7 * 864e5 + 12 * 3600e3);
      const dans = ps.filter(p => Date.parse(p.publie_le) >= debut && Date.parse(p.publie_le) < fin);
      return {
        du: new Date(debut + 12 * 3600e3).toISOString().slice(0, 10), en_cours: i === 0, posts: dans.length,
        vues: dans.reduce((t, p) => t + Number(p.dernier?.vues ?? 0), 0), vues_mediane: mediane(dans.map(p => p.dernier?.vues ?? null)),
        abonnes_gagnes: abonnesEntre(pts, debut, fin, 36 * 3600e3),
      };
    }).filter(w => w.posts || w.abonnes_gagnes != null);
  }
  // Les concurrents, en chiffres : abonnés, gagnés sur 7 jours, posts et vues de la semaine.
  const ids = (comps ?? []).map((c: any) => c.id);
  const [{ data: rel }, { data: pubs }] = ids.length ? await Promise.all([
    s.from("iris_releves_comptes").select("compte, jour, abonnes").in("compte", ids).gte("jour", new Date(Date.now() - 9 * 864e5).toISOString().slice(0, 10)).order("jour"),
    s.from("iris_publications").select("compte, url, publie_le, legende, dernier").in("compte", ids).gte("publie_le", new Date(Date.now() - 7 * 864e5).toISOString()),
  ]) : [{ data: [] as any[] }, { data: [] as any[] }];
  const concStats = (comps ?? []).map((c: any) => {
    const r = (rel ?? []).filter((x: any) => x.compte === c.id && x.abonnes != null);
    const ps = (pubs ?? []).filter((x: any) => x.compte === c.id);
    const top = ps.filter((x: any) => x.dernier?.vues != null).sort((a: any, b: any) => b.dernier.vues - a.dernier.vues)[0];
    return {
      plateforme: c.plateforme, pseudo: c.pseudo, nom: c.nom, url: c.url, abonnes: c.abonnes, modele: /^\s*mod[eè]le/i.test(String(c.notes ?? "")),
      gagnes_7j: gain7jJours(r),
      posts_7j: ps.length, vues_mediane_7j: mediane(ps.map((x: any) => x.dernier?.vues ?? null)),
      meilleur: top ? { url: top.url, vues: top.dernier.vues, titre: String(top.legende ?? "").split("\n")[0].slice(0, 100) } : null,
    };
  });
  const lu = Object.fromEntries((lus ?? []).map((x: any) => [String(x.cle).replace(`analyste_lu_${projet}_`, ""), x.valeur]));
  return json({
    projet, genere_le: new Date().toISOString(),
    connexion: {
      // 15/12 : plus d'appli développeur TikTok, les deux comptes sont lus sur leur page publique.
      tiktok: { connecte: true, compte: jeton?.compte ?? null, officiel: !!jeton, appli_prete: true, dernier_releve: lu.tiktok ?? null },
      instagram: projet === "lpcs" || (fiche?.reseaux ?? []).some((r: any) => r?.plateforme === "instagram") ? { dernier_releve: lu.instagram ?? null } : null,
    },
    compte, a_faire: aFaire.slice(0, 10), strategie,
    concurrents: { lecture: lectureConcurrents, suivis: (comps ?? []).map(({ id: _id, notes: _n, ...c }: any) => c), stats: concStats },
    stats: { semaines }, agenda: plan?.valeur ?? null,
    posts: nosPosts,
    notes: toutes.filter(n => n.sorte !== "demarrage").slice(0, 20),
  });
});
