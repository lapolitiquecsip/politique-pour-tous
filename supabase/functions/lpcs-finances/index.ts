import Stripe from "https://esm.sh/stripe@14.16.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "https://esm.sh/jose@5.9.6";

/**
 * Les chiffres d'argent de LPCS pour l'app interne DAEDALUS (09/12/2026, demande d'Hippolyte : « mets tous les chiffres
 * d'argent, mes abonnés en temps réel, sur DAEDALUS dans La Politique c'est Simple »).
 *
 * ACCÈS : uniquement Hippolyte et Gabriel, connectés à DAEDALUS avec Google. L'app envoie son jeton Firebase
 * (Authorization: Bearer <idToken>) ; il est vérifié ici avec les clés publiques de Google (projet « daedalus-interne »)
 * et l'adresse doit être l'une des deux de l'équipe (mêmes que les règles Firestore). Aucun secret partagé.
 *
 * GET → { maj_le, abonnes (payants, essais, offerts, liste), revenu (mensuel, annuel projeté, encaissé ce mois et
 *         les 6 derniers mois, prochains prélèvements), comptes (inscrits, nouveaux), essais (fins à venir), test }.
 * Stripe est relu à chaque appel (synchro « abonnements » d'abord). Déploiement : --no-verify-jwt (jeton Firebase).
 */
const EQUIPE = ["hippolytebelyaev74@gmail.com", "gabrielkenabruno@gmail.com"];
const PROJET = "daedalus-interne";
const CLES = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") as string, { apiVersion: "2023-10-16", httpClient: Stripe.createFetchHttpClient() });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  // 1. Qui demande : un membre de l'équipe, connecté à DAEDALUS.
  try {
    const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (jeton && jeton === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) throw "service";   // contrôle interne (clé service)
    const { payload } = await jwtVerify(jeton, CLES, { issuer: `https://securetoken.google.com/${PROJET}`, audience: PROJET });
    const email = String(payload.email ?? "").toLowerCase();
    if (!payload.email_verified || !EQUIPE.includes(email)) return json({ erreur: "réservé à l'équipe" }, 403);
  } catch (e) {
    if (e !== "service") return json({ erreur: "connexion DAEDALUS requise" }, 401);
  }
  const url = Deno.env.get("SUPABASE_URL") ?? "", cle = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const db = createClient(url, cle, { auth: { persistSession: false } });
  try {
    // 2. Stripe d'abord : l'état exact de chaque abonnement.
    await fetch(`${url}/functions/v1/abonnements`, { method: "POST", headers: { Authorization: `Bearer ${cle}` } }).catch(() => null);
    const [{ data: profils }, { data: users }] = await Promise.all([
      db.from("profiles").select("id, subscription_tier, niveau_offert, abonnement"),
      db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);
    const emailDe = new Map((users?.users ?? []).map((u: any) => [u.id, u.email]));
    const inscrits = users?.users ?? [];
    const liste = (profils ?? []).filter((p: any) => p.abonnement?.statut && p.abonnement.statut !== "aucun" || (p.subscription_tier ?? "free") !== "free").map((p: any) => {
      const a = p.abonnement ?? {};
      const etat = ["active", "past_due"].includes(a.statut) ? "paye" : a.statut === "trialing" ? "essai" : (p.subscription_tier ?? "free") !== "free" ? (p.niveau_offert ? "offert" : "sans_abonnement") : "termine";
      return { email: emailDe.get(p.id) ?? "?", niveau: p.subscription_tier, etat, offre: a.offre ?? null, statut: a.statut ?? null, mensuel: a.mensuel ?? null, montant: a.montant ?? null,
        intervalle: a.intervalle ?? null, fin_essai: a.fin_essai ?? null, periode_fin: a.periode_fin ?? null, resilie: !!a.annule_fin_periode, test: a.livemode === false };
    }).filter((x: any) => x.etat !== "termine");
    const payes = liste.filter((x: any) => x.etat === "paye");
    const mensuel = Math.round(payes.reduce((t: number, x: any) => t + (x.mensuel ?? 0), 0) * 100) / 100;
    // 3. Ce qui a vraiment été encaissé (factures payées), mois par mois.
    const factures: any[] = [];
    let apres: string | undefined;
    for (let i = 0; i < 5; i++) {
      const r: any = await stripe.invoices.list({ status: "paid", limit: 100, starting_after: apres, created: { gte: Math.floor(Date.now() / 1000) - 190 * 86400 } });
      factures.push(...r.data);
      if (!r.has_more) break;
      apres = r.data[r.data.length - 1].id;
    }
    const mois = (t: number) => new Date(t * 1000).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }).slice(0, 7);
    const parMois = new Map<string, number>();
    for (const f of factures) if ((f.amount_paid ?? 0) > 0) parMois.set(mois(f.status_transitions?.paid_at ?? f.created), (parMois.get(mois(f.status_transitions?.paid_at ?? f.created)) ?? 0) + f.amount_paid / 100);
    const ceMois = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }).slice(0, 7);
    const derniers = factures.filter((f) => (f.amount_paid ?? 0) > 0).slice(0, 10).map((f) => ({ le: new Date((f.status_transitions?.paid_at ?? f.created) * 1000).toISOString(), montant: f.amount_paid / 100, email: f.customer_email ?? null }));
    const prochains = payes.filter((x: any) => x.periode_fin && !x.resilie).map((x: any) => ({ le: x.periode_fin, montant: x.montant, email: x.email })).sort((a: any, b: any) => a.le.localeCompare(b.le)).slice(0, 10);
    const essais = liste.filter((x: any) => x.etat === "essai").sort((a: any, b: any) => String(a.fin_essai).localeCompare(String(b.fin_essai)));
    return json({
      maj_le: new Date().toISOString(),
      test: liste.some((x: any) => x.test),
      abonnes: {
        payants: payes.length, payants_premium: payes.filter((x: any) => x.offre === "premium").length, payants_pro: payes.filter((x: any) => x.offre === "pro").length,
        essais: essais.length, offerts: liste.filter((x: any) => x.etat === "offert").length, sans_abonnement: liste.filter((x: any) => x.etat === "sans_abonnement").length,
        liste: liste.sort((a: any, b: any) => ["paye", "essai", "sans_abonnement", "offert"].indexOf(a.etat) - ["paye", "essai", "sans_abonnement", "offert"].indexOf(b.etat)),
      },
      revenu: {
        mensuel, annuel_projete: Math.round(mensuel * 12 * 100) / 100,
        potentiel_essais: Math.round(essais.reduce((t: number, x: any) => t + (x.mensuel ?? 0), 0) * 100) / 100,
        encaisse_ce_mois: Math.round((parMois.get(ceMois) ?? 0) * 100) / 100,
        encaisse_par_mois: [...parMois].sort().map(([m, v]) => ({ mois: m, montant: Math.round(v * 100) / 100 })),
        derniers_paiements: derniers, prochains_prelevements: prochains,
      },
      comptes: {
        inscrits: inscrits.length,
        nouveaux_7j: inscrits.filter((u: any) => Date.now() - Date.parse(u.created_at) < 7 * 864e5).length,
        nouveaux_30j: inscrits.filter((u: any) => Date.now() - Date.parse(u.created_at) < 30 * 864e5).length,
      },
      essais,
    });
  } catch (e) {
    console.error(`lpcs-finances : ${(e as Error).message}`);
    return json({ erreur: "chiffres indisponibles" }, 500);
  }
});
