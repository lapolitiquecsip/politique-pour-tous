import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "https://esm.sh/jose@5.9.6";

/**
 * Usine à comptes (15/12/2026) : la grille « Comptes » de DAEDALUS (étape 5) et la fiche d'un compte (étape 6).
 *   GET                                              → { maj, comptes: [{ fiche, du_jour, contenus, stats, reco, alertes, chiffres }] }
 *   POST { action: "etape", id, etape, url? }        → fait avancer un contenu (ex. « publie » quand Hippolyte a posté, + lien)
 *   POST { action: "fiche", slug, champs }           → modifie la fiche d'un compte
 *   POST { action: "creer", fiche }                  → crée un compte (statut « projet » par défaut)
 * Tables comptes + contenus (migration 2026121502). Les chiffres viennent de analyste_compte, la reco de analyste_notes.
 * ACCÈS : équipe connectée à DAEDALUS (jeton Firebase vérifié) ou clé service. Déploiement : --no-verify-jwt.
 */
const EQUIPE: Record<string, string> = { "hippolytebelyaev74@gmail.com": "Hippolyte", "gabrielkenabruno@gmail.com": "Gabriel" };
const PROJET = "daedalus-interne";
const CLES = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, x-qui", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

const ETAPES = ["idee", "script", "rendu", "controle", "pret", "envoye", "publie", "mesure", "analyse", "echec", "abandonne"];
const TEXTE = ["nom", "emoji", "couleur", "niche", "public_cible", "ligne_editoriale", "notes"];
const JSONS = ["formats", "direction_artistique", "voix", "creneaux", "reseaux", "fabrication", "concurrents"];
const STATUTS = ["actif", "pause", "projet", "arrete"];
const PUBLICATION = ["manuel", "validation", "auto"];
const jourParis = (d = new Date()) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

function ficheValide(champs: Record<string, unknown>) {
  const o: Record<string, unknown> = {};
  for (const k of TEXTE) if (k in champs) { const v = champs[k] == null ? null : String(champs[k]).trim().slice(0, 4000); o[k] = v || null; }
  for (const k of JSONS) if (k in champs) {
    let v: unknown = champs[k];
    if (typeof v === "string") { try { v = JSON.parse(v); } catch { throw new Error(`« ${k} » : JSON invalide`); } }
    if (v == null || typeof v !== "object") throw new Error(`« ${k} » : objet ou liste attendu`);
    o[k] = v;
  }
  if ("statut" in champs) { if (!STATUTS.includes(String(champs.statut))) throw new Error("statut inconnu"); o.statut = champs.statut; }
  if ("publication" in champs) { if (!PUBLICATION.includes(String(champs.publication))) throw new Error("mode de publication inconnu"); o.publication = champs.publication; }
  if ("budget_usd_mois" in champs) { const n = champs.budget_usd_mois; o.budget_usd_mois = n === "" || n == null ? null : Number(n); if (o.budget_usd_mois != null && !Number.isFinite(o.budget_usd_mois)) throw new Error("budget : nombre attendu"); }
  if ("ordre" in champs) o.ordre = Math.round(Number(champs.ordre) || 100);
  if ("verificateurs" in champs) o.verificateurs = (Array.isArray(champs.verificateurs) ? champs.verificateurs : String(champs.verificateurs ?? "").split(","))
    .map((x) => String(x).trim()).filter(Boolean);
  // Jamais de secret dans une fiche : les jetons restent dans les .env / secrets.
  if (/(sk-|eyJhbGci|EAA[A-Za-z0-9]{20}|api[_-]?key|token\s*[:=])/i.test(JSON.stringify(o))) throw new Error("une fiche ne contient jamais de clé ni de jeton");
  return o;
}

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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const cleService = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  let qui = "";
  if (jeton && jeton === cleService) qui = req.headers.get("x-qui") ?? "IA";
  else {
    try {
      const { payload } = await jwtVerify(jeton, CLES, { issuer: `https://securetoken.google.com/${PROJET}`, audience: PROJET });
      const email = String(payload.email ?? "").toLowerCase();
      if (!payload.email_verified || !EQUIPE[email]) return json({ erreur: "réservé à l'équipe" }, 403);
      qui = EQUIPE[email];
    } catch { return json({ erreur: "connexion DAEDALUS requise" }, 401); }
  }
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", cleService, { auth: { persistSession: false } });

  try {
    if (req.method === "GET") {
      const ilya = (j: number) => new Date(Date.now() - j * 864e5).toISOString();
      const [cp, ct, st, no] = await Promise.all([
        db.from("comptes").select("*").order("ordre"),
        db.from("contenus").select("id,compte,numero,jour,creneau,format,titre,sujet,etape,historique,plateformes,fichiers,legende,duree_s,publications,publie_le,mesures,echec,note,maj_le")
          .or(`jour.gte.${jourParis(new Date(Date.now() - 21 * 864e5))},jour.is.null`).order("jour", { ascending: false }).order("numero", { ascending: false, nullsFirst: false }).limit(600),
        db.from("analyste_compte").select("projet,plateforme,pseudo,releve_le,abonnes,likes,videos").gte("releve_le", ilya(9)).order("releve_le"),
        db.from("analyste_notes").select("id,projet,sorte,titre,verdict,recommandations,cree_le").gte("cree_le", ilya(14)).order("cree_le", { ascending: false }).limit(200),
      ]);
      for (const r of [cp, ct, st, no]) if (r.error) throw r.error;
      const auj = jourParis();
      const comptes = (cp.data ?? []).map((f: any) => {
        const contenus = (ct.data ?? []).filter((c: any) => c.compte === f.slug);
        // Un jour peut avoir deux lignes (l'idée de l'agenda ET la vidéo fabriquée) : on montre la plus avancée.
        const RANG = ["echec", "idee", "script", "rendu", "controle", "pret", "envoye", "publie", "mesure", "analyse"];
        const du_jour = contenus.filter((c: any) => c.jour === auj && c.etape !== "abandonne").sort((a: any, b: any) => RANG.indexOf(b.etape) - RANG.indexOf(a.etape))[0] ?? null;
        const fait = (jour: string) => contenus.some((c: any) => c.jour === jour && RANG.indexOf(c.etape) >= 5);
        // Chiffres : dernier relevé par plateforme, et l'écart sur 7 jours.
        const stats = Object.values((st.data ?? []).filter((s: any) => s.projet === f.slug).reduce((acc: any, s: any) => {
          const a = acc[s.plateforme] ??= { plateforme: s.plateforme, pseudo: s.pseudo, points: [], dernier: null };
          a.points.push(s); a.dernier = s; return acc;
        }, {})).map((a: any) => ({
          plateforme: a.plateforme, pseudo: a.pseudo, abonnes: a.dernier?.abonnes ?? null, likes: a.dernier?.likes ?? null, videos: a.dernier?.videos ?? null,
          abonnes_7j: gainSur(a.points, 7), abonnes_depuis: gainSur(a.points, 7) == null ? gainDepuisDebut(a.points) : null, releve_le: a.dernier?.releve_le,
        }));
        const note = (no.data ?? []).find((n: any) => n.projet === f.slug && Array.isArray(n.recommandations) && n.recommandations.length);
        const reco = note ? { titre: note.titre, verdict: note.verdict, le: note.cree_le, quoi: note.recommandations[0]?.quoi, action: note.recommandations[0]?.action, preuve: note.recommandations[0]?.preuve } : null;
        const alertes: string[] = [];
        for (const c of contenus) if (c.etape === "echec" && c.jour >= jourParis(new Date(Date.now() - 864e5)) && !fait(c.jour)) alertes.push(`Échec ${c.jour} : ${(c.echec ?? "").slice(0, 160)}`);
        const hier = jourParis(new Date(Date.now() - 864e5));
        for (const c of contenus) if (c.etape === "envoye" && c.jour && c.jour <= hier && c.jour >= jourParis(new Date(Date.now() - 3 * 864e5)))
          alertes.push(`${c.numero ? `Jour ${String(c.numero).padStart(2, "0")}` : c.jour} envoyé mais pas marqué « publié »`);
        // La vidéo du jour arrive vers 9 h : avant 10 h (heure de Paris), « rien de prévu » serait une fausse alerte.
        const heureParis = Number(new Date().toLocaleString("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hour12: false }));
        if (f.statut === "actif" && !du_jour && heureParis >= 10) alertes.push("Rien de prévu aujourd'hui");
        if (f.statut !== "arrete" && !(Array.isArray(f.reseaux) && f.reseaux.some((r: any) => r?.pseudo || r?.url)))
          alertes.push("Aucun réseau renseigné : l'analyste ne peut pas suivre ce compte (ajoute-le dans « reseaux »)");
        const sept = jourParis(new Date(Date.now() - 7 * 864e5));
        const chiffres = {
          // Un post = une fois, même s'il a deux lignes (vidéo marquée « publié » + mesure « iris:… » créée pour chaque post lu).
          publies_7j: new Set(contenus.filter((c: any) => ["publie", "mesure", "analyse"].includes(c.etape) && (c.publie_le ? jourParis(new Date(c.publie_le)) : c.jour) >= sept)
            .map((c: any) => { const u = Object.values(c.publications ?? {}).map((x: any) => String(x?.post_id || (x?.url ?? "").match(/(\d{12,}|\/p\/[\w-]+|\/reel\/[\w-]+)/)?.[1] || "")).find(Boolean); return u || c.id; })).size,
          a_venir: contenus.filter((c: any) => c.jour && c.jour > auj && !["abandonne", "echec"].includes(c.etape)).length,
          en_cours: contenus.filter((c: any) => ["idee", "script", "rendu", "controle", "pret", "envoye"].includes(c.etape) && (!c.jour || c.jour <= auj)).length,
        };
        return { fiche: f, du_jour, contenus: contenus.slice(0, 40), stats, reco, alertes, chiffres };
      });
      return json({ maj: new Date().toISOString(), qui, comptes });
    }

    const b = await req.json().catch(() => ({}));
    if (b.action === "etape") {
      if (!ETAPES.includes(String(b.etape))) return json({ erreur: "étape inconnue" }, 400);
      const { data: c, error: e1 } = await db.from("contenus").select("id,plateformes,publications").eq("id", b.id).single();
      if (e1 || !c) return json({ erreur: "contenu introuvable" }, 404);
      const maj: Record<string, unknown> = { etape: b.etape };
      if (b.url) {
        const url = String(b.url).trim();
        if (!/^https:\/\/(www\.|vm\.|m\.)?(tiktok|instagram|youtube|linkedin)\.com\//i.test(url)) return json({ erreur: "lien de publication non reconnu" }, 400);
        const plat = /tiktok/i.test(url) ? "tiktok" : /instagram/i.test(url) ? "instagram" : /youtube/i.test(url) ? "youtube" : "linkedin";
        maj.publications = { ...(c.publications ?? {}), [plat]: { url, le: new Date().toISOString(), par: qui } };
      }
      if (b.etape === "publie") maj.publie_le = new Date().toISOString();
      const { data, error } = await db.from("contenus").update(maj).eq("id", b.id).select().single();
      if (error) throw error;
      return json(data);
    }
    if (b.action === "fiche") {
      const champs = ficheValide(b.champs ?? {});
      if (!Object.keys(champs).length) return json({ erreur: "rien à modifier" }, 400);
      const { data, error } = await db.from("comptes").update(champs).eq("slug", String(b.slug)).select().single();
      if (error) throw error;
      return json(data);
    }
    if (b.action === "creer") {
      const f = b.fiche ?? {};
      const slug = String(f.slug || f.nom || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (!slug || !f.nom) return json({ erreur: "il faut au moins un identifiant et un nom" }, 400);
      const champs = ficheValide({ statut: "projet", ...f });
      const { data, error } = await db.from("comptes").insert({ ...champs, slug }).select().single();
      if (error) return json({ erreur: error.code === "23505" ? "ce compte existe déjà" : error.message }, 400);
      return json(data);
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) {
    return json({ erreur: (e as Error).message ?? String(e) }, 400);
  }
});
