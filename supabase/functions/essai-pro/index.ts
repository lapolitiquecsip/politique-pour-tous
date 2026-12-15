import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.16.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { compteDeLAcheteur } from "../_shared/paiement.ts";
import { confirmerCommande } from "../_shared/confirmation.ts";

/**
 * Essai gratuit de l'offre Pro, réservé au lien du post LinkedIn d'Hippolyte (07/12/2026) :
 * lapolitiquecestsimple.fr/premium/?essai=pro14 → fenêtre Pro « 14 jours offerts » → ici.
 *
 * 08/12/2026 : PLUS DE PAGE STRIPE. Stripe Checkout écrivait d'office « Puis 24,99 € par mois à partir du … »,
 * ce qui est faux pour un essai sans carte (et fait peur). L'essai est donc créé ICI, côté serveur :
 *   - un abonnement Stripe au prix Pro, en essai de N jours, SANS moyen de paiement ; à la fin, faute de carte,
 *     Stripe l'annule (trial_settings) et le webhook (customer.subscription.deleted) retire l'accès. Rien n'est
 *     jamais prélevé. Les rappels « 3 jours avant la fin » (fonction abonnement) et la résiliation marchent pareil ;
 *   - le compte (créé s'il n'existe pas), l'accès Pro, la confirmation par e-mail (support durable) ;
 *   - un lien de connexion envoyé à l'adresse, si le visiteur n'est pas connecté.
 * Un seul essai par adresse et par code.
 *
 * POST { code: "pro14", email: string } (+ jeton de session si connecté) → { ok, connecte, email_masque } | { erreur }
 * Déploiement : supabase functions deploy essai-pro --no-verify-jwt --use-api
 */
const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") as string, {
  apiVersion: "2023-10-16",
  httpClient: Stripe.createFetchHttpClient(),
});
const SITE = "https://lapolitiquecestsimple.fr";
const ESPACE = `${SITE}/premium/?bienvenue=1`;

/** Les codes d'essai valables : un par opération, avec sa durée et sa date de fin. */
const ESSAIS: Record<string, { jours: number; jusqu: string }> = {
  pro14: { jours: 14, jusqu: "2027-03-31" },
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const masquer = (e: string) => e.replace(/^(.)[^@]*(@.*)$/, "$1***$2");

/** Le prix Pro mensuel (24,99 €) : d'après STRIPE_PRICE_PRO s'il donne des price_…, sinon parmi les prix actifs. */
let prixPro: { id: string; montant: number } | null = null;
async function trouverPrixPro(): Promise<{ id: string; montant: number }> {
  if (prixPro) return prixPro;
  const ids = (Deno.env.get("STRIPE_PRICE_PRO") ?? "").split(",").map(s => s.trim()).filter(s => s.startsWith("price_"));
  for (const id of ids) {
    const p: any = await stripe.prices.retrieve(id).catch(() => null);
    if (p?.active && p.recurring?.interval === "month") return (prixPro = { id: p.id, montant: p.unit_amount / 100 });
  }
  const liste = await stripe.prices.list({ active: true, type: "recurring", currency: "eur", limit: 100 });
  const p: any = liste.data.find((x: any) => x.unit_amount === 2499 && x.recurring?.interval === "month");
  if (!p) throw new Error("prix Pro mensuel (24,99 €) introuvable dans Stripe");
  return (prixPro = { id: p.id, montant: p.unit_amount / 100 });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const { code, email: brut } = await req.json().catch(() => ({}));
    const essai = ESSAIS[String(code ?? "")];
    if (!essai) return json({ erreur: "code d'essai inconnu" }, 400);
    if (new Date() > new Date(`${essai.jusqu}T23:59:59+01:00`)) return json({ erreur: "cette offre d'essai est terminée" }, 410);
    const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    // Sécurité (15/12/2026) : le compte vient du jeton de session VÉRIFIÉ, jamais d'un identifiant envoyé dans la
    // requête (sinon n'importe qui passait n'importe quel compte en Pro). Connecté : l'essai suit l'adresse du compte.
    const jetonSession = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: session } = jetonSession ? await supabase.auth.getUser(jetonSession) : { data: { user: null } };
    const utilisateur = session?.user ?? null;
    const email = String(utilisateur?.email ?? brut ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) return json({ erreur: "adresse e-mail invalide" }, 400);
    if (utilisateur) {
      const { data: profil } = await supabase.from("profiles").select("subscription_tier").eq("id", utilisateur.id).maybeSingle();
      if (profil?.subscription_tier === "pro") return json({ erreur: "deja_pro" }, 409);
    }

    // 1) Le client Stripe de cette adresse (créé s'il n'existe pas), et un seul essai par adresse.
    const clients = await stripe.customers.list({ email, limit: 10 });
    for (const c of clients.data) {
      const subs = await stripe.subscriptions.list({ customer: c.id, status: "all", limit: 20 });
      if (subs.data.some((s: any) => s.metadata?.essai === String(code))) return json({ erreur: "essai_deja_utilise" }, 409);
      if (subs.data.some((s: any) => ["active", "trialing", "past_due"].includes(s.status) && s.items.data.some((i: any) => (i.price?.unit_amount ?? 0) >= 1500)))
        return json({ erreur: "deja_pro" }, 409);
    }
    const client = clients.data[0] ?? await stripe.customers.create({ email, metadata: { essai: String(code) } });
    const prix = await trouverPrixPro();

    // 2) L'abonnement en essai, SANS moyen de paiement : annulé de lui-même à la fin de l'essai.
    const sub: any = await stripe.subscriptions.create({
      customer: client.id,
      items: [{ price: prix.id }],
      trial_period_days: essai.jours,
      trial_settings: { end_behavior: { missing_payment_method: "cancel" } },
      metadata: { essai: String(code) },
    });

    // 3) Le compte et l'accès Pro (comme après un paiement : le webhook ne voit pas ce parcours).
    const reference = utilisateur?.id ?? null;
    const compte = reference ? { id: reference } : await compteDeLAcheteur(supabase, email, sub.id);
    const { error } = await supabase.from("profiles")
      .update({ is_premium: true, subscription_tier: "pro", niveau_offert: false, stripe_customer_id: client.id })
      .eq("id", compte.id);
    if (error) throw error;

    // 4) La confirmation (même e-mail que pour un abonnement), puis le lien de connexion si besoin.
    await confirmerCommande({ id: sub.id, customer_details: { email } }, "pro", { montant: prix.montant, annuel: false }, sub.trial_end, true, ESPACE);
    if (!reference) {
      const { error: lien } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: ESPACE } });
      if (lien) console.warn(`essai-pro : lien de connexion non envoyé (${lien.message})`);
    }
    console.log(`essai-pro : essai ${code} ouvert (abonnement ${sub.id}, fin ${new Date(sub.trial_end * 1000).toISOString().slice(0, 10)})`);
    return json({ ok: true, connecte: !!reference, email_masque: masquer(email) });
  } catch (e) {
    console.error(`essai-pro : ${(e as Error).message}`);
    return json({ erreur: "essai non créé" }, 500);
  }
});
