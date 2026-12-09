import Stripe from "https://esm.sh/stripe@14.16.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * Synchro Stripe → comptes (09/12/2026, demande d'Hippolyte : « pas de confusion : des Pro sont notés alors que c'est
 * l'essai gratuit de 2 semaines ; le revenu mensuel doit être précis »).
 *
 * Stripe fait foi : pour chaque client, l'abonnement le plus pertinent (actif > en essai > impayé > autre, le plus récent)
 * est résumé dans profiles.abonnement = { statut, essai, fin_essai, offre, montant, intervalle, mensuel, periode_fin,
 * annule_fin_periode, livemode, sub_id, code_essai, maj_le }. La page Admin › Membres et membres_admin() s'en servent
 * (badge « essai jusqu'au… » / « payé », revenu = somme des abonnements payants, ramenés au mois).
 *
 * Appel : POST, jeton d'un administrateur du site (la page Membres l'appelle à l'ouverture) ou clé service (cron).
 * Déploiement : supabase functions deploy abonnements --no-verify-jwt
 */
const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") as string, { apiVersion: "2023-10-16", httpClient: Stripe.createFetchHttpClient() });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const RANG: Record<string, number> = { active: 0, trialing: 1, past_due: 2, unpaid: 3, incomplete: 4, paused: 5, canceled: 6, incomplete_expired: 7 };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
  // Accès : clé service, ou administrateur connecté.
  const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (jeton !== Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) {
    const { data: u } = await db.auth.getUser(jeton);
    if (!u?.user) return json({ erreur: "connexion requise" }, 401);
    const { data: a } = await db.from("administrateurs").select("user_id").eq("user_id", u.user.id).maybeSingle();
    if (!a) return json({ erreur: "réservé aux administrateurs" }, 403);
  }
  try {
    // 1. Tous les abonnements Stripe (5 pages de 100 au plus).
    const subs: any[] = [];
    let apres: string | undefined;
    for (let page = 0; page < 5; page++) {
      const r: any = await stripe.subscriptions.list({ status: "all", limit: 100, starting_after: apres, expand: ["data.customer"] });
      subs.push(...r.data);
      if (!r.has_more) break;
      apres = r.data[r.data.length - 1].id;
    }
    // 2. Le meilleur abonnement de chaque client.
    const parClient = new Map<string, any>();
    for (const s of subs) {
      const c = typeof s.customer === "string" ? s.customer : s.customer?.id;
      const prec = parClient.get(c);
      if (!prec || (RANG[s.status] ?? 9) < (RANG[prec.status] ?? 9) || ((RANG[s.status] ?? 9) === (RANG[prec.status] ?? 9) && s.created > prec.created)) parClient.set(c, s);
    }
    // 3. Les comptes : par client Stripe, sinon par adresse e-mail.
    const { data: profils } = await db.from("profiles").select("id, stripe_customer_id, subscription_tier, niveau_offert");
    const parCustomer = new Map((profils ?? []).filter((p: any) => p.stripe_customer_id).map((p: any) => [p.stripe_customer_id, p]));
    const emails = new Map<string, string>();
    for (let page = 1; page <= 10; page++) {
      const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
      for (const u of data?.users ?? []) if (u.email) emails.set(u.email.toLowerCase(), u.id);
      if ((data?.users ?? []).length < 1000) break;
    }
    const resume = (s: any) => {
      const it = s.items?.data?.[0];
      const prix = it?.price ?? {};
      const montant = ((prix.unit_amount ?? 0) * (it?.quantity ?? 1)) / 100;
      const intervalle = prix.recurring?.interval ?? "month";
      const nb = prix.recurring?.interval_count ?? 1;
      const mensuel = intervalle === "year" ? montant / (12 * nb) : intervalle === "week" ? (montant * 52) / (12 * nb) : intervalle === "day" ? (montant * 365) / (12 * nb) : montant / nb;
      const remise = s.discount?.coupon;
      const mensuelNet = remise?.percent_off ? mensuel * (1 - remise.percent_off / 100) : remise?.amount_off && intervalle === "month" ? Math.max(0, mensuel - remise.amount_off / 100) : mensuel;
      return {
        statut: s.status, essai: s.status === "trialing", fin_essai: s.trial_end ? new Date(s.trial_end * 1000).toISOString() : null,
        offre: montant >= 15 || (intervalle === "year" && montant >= 150) ? "pro" : "premium", montant, intervalle, mensuel: Math.round(mensuelNet * 100) / 100,
        periode_fin: s.current_period_end ? new Date(s.current_period_end * 1000).toISOString() : null, annule_fin_periode: !!s.cancel_at_period_end,
        livemode: !!s.livemode, sub_id: s.id, code_essai: s.metadata?.essai ?? null, remise: remise ? (remise.percent_off ? `${remise.percent_off} %` : `${(remise.amount_off ?? 0) / 100} €`) : null,
        maj_le: new Date().toISOString(),
      };
    };
    let maj = 0;
    const vus = new Set<string>();
    const incoherences: string[] = [];
    for (const [client, s] of parClient) {
      const email = String(s.customer?.email ?? "").toLowerCase();
      const profil: any = parCustomer.get(client) ?? (emails.get(email) ? (profils ?? []).find((p: any) => p.id === emails.get(email)) : null);
      if (!profil || vus.has(profil.id)) continue;
      vus.add(profil.id);
      const ab = resume(s);
      // Un abonnement PAYÉ (actif ou en relance, hors essai) n'est jamais un accès « offert » (cas du 09/12 : une abonnée
      // Premium payante marquée offerte, donc absente du revenu).
      const paye = ["active", "past_due"].includes(ab.statut);
      const { error } = await db.from("profiles").update({ abonnement: ab, ...(profil.stripe_customer_id ? {} : { stripe_customer_id: client }), ...(paye && profil.niveau_offert ? { niveau_offert: false } : {}) }).eq("id", profil.id);
      if (paye && profil.niveau_offert) incoherences.push(`${email} : marqué « offert » alors qu'il paie → corrigé`);
      if (!error) maj++;
      const actif = ["active", "trialing", "past_due"].includes(ab.statut);
      const tier = profil.subscription_tier ?? "free";
      if (actif && tier === "free") incoherences.push(`${email} : abonnement ${ab.statut} mais compte gratuit`);
      if (!actif && tier !== "free" && !profil.niveau_offert) incoherences.push(`${email} : compte ${tier} sans abonnement actif`);
    }
    // Comptes payants sur le site sans aucun abonnement Stripe retrouvé.
    for (const p of profils ?? []) {
      if (vus.has(p.id)) continue;
      if ((p.subscription_tier ?? "free") !== "free" && !p.niveau_offert) {
        await db.from("profiles").update({ abonnement: { statut: "aucun", maj_le: new Date().toISOString() } }).eq("id", p.id);
        incoherences.push(`${p.id} : compte ${p.subscription_tier} sans abonnement Stripe`);
      }
    }
    return json({ ok: true, abonnements: subs.length, comptes_mis_a_jour: maj, incoherences });
  } catch (e) {
    console.error(`abonnements : ${(e as Error).message}`);
    return json({ erreur: (e as Error).message }, 500);
  }
});
