import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.16.0?target=deno";

/**
 * Essai gratuit de l'offre Pro, réservé au lien du post LinkedIn d'Hippolyte (07/12/2026) :
 * lapolitiquecestsimple.fr/premium/?essai=pro14 → fenêtre Pro « 14 jours offerts » → ici.
 *
 * Les liens de paiement Stripe du site n'ont pas d'essai pour le Pro (le prix est dû à la souscription) :
 * on crée donc une session Checkout d'abonnement au prix Pro mensuel, avec l'essai inscrit dans
 * l'abonnement. AUCUNE carte n'est demandée (07/12) : à la fin de l'essai, sans moyen de paiement,
 * l'abonnement est annulé et l'accès s'arrête ; pour continuer, on s'abonne normalement. Le webhook (stripe-webhook) active le Pro comme pour un
 * achat (prix Pro dans les lignes, statut « trialing » annoncé dans la confirmation), et /success relie
 * le compte (session-paiement accepte « no_payment_required »).
 *
 * POST { code: "pro14", userId?: string } → { url }
 * Déploiement : supabase functions deploy essai-pro --no-verify-jwt --use-api
 */
const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") as string, {
  apiVersion: "2023-10-16",
  httpClient: Stripe.createFetchHttpClient(),
});
const SITE = "https://lapolitiquecestsimple.fr";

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

/** Le prix Pro mensuel (24,99 €) : d'après STRIPE_PRICE_PRO s'il donne des price_…, sinon parmi les prix actifs. */
let prixPro: string | null = null;
async function trouverPrixPro(): Promise<string> {
  if (prixPro) return prixPro;
  const ids = (Deno.env.get("STRIPE_PRICE_PRO") ?? "").split(",").map(s => s.trim()).filter(s => s.startsWith("price_"));
  for (const id of ids) {
    const p: any = await stripe.prices.retrieve(id).catch(() => null);
    if (p?.active && p.recurring?.interval === "month") return (prixPro = p.id);
  }
  const liste = await stripe.prices.list({ active: true, type: "recurring", currency: "eur", limit: 100 });
  const p = liste.data.find((x: any) => x.unit_amount === 2499 && x.recurring?.interval === "month");
  if (!p) throw new Error("prix Pro mensuel (24,99 €) introuvable dans Stripe");
  return (prixPro = p.id);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const { code, userId } = await req.json().catch(() => ({}));
    const essai = ESSAIS[String(code ?? "")];
    if (!essai) return json({ erreur: "code d'essai inconnu" }, 400);
    if (new Date() > new Date(`${essai.jusqu}T23:59:59+01:00`)) return json({ erreur: "cette offre d'essai est terminée" }, 410);
    const reference = typeof userId === "string" && /^[0-9a-f-]{36}$/i.test(userId) ? userId : undefined;

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: await trouverPrixPro(), quantity: 1 }],
      subscription_data: {
        trial_period_days: essai.jours,
        trial_settings: { end_behavior: { missing_payment_method: "cancel" } },
        metadata: { essai: String(code) },
      },
      // SANS carte (choix d'Hippolyte du 07/12 : « je recherche des testeurs ») : à la fin de l'essai, sans moyen
      // de paiement, l'abonnement est annulé (end_behavior) et le webhook retire l'accès. Rien n'est jamais prélevé.
      payment_method_collection: "if_required",
      // Stripe écrit d'office « Puis 24,99 € par mois à partir du … » : on précise que, sans carte, rien n'est prélevé.
      custom_text: { submit: { message: `Aucune carte demandée : rien ne vous sera prélevé. À la fin des ${essai.jours} jours, l'accès Pro s'arrête de lui-même, sauf si vous choisissez de vous abonner.` } },
      client_reference_id: reference,
      metadata: { essai: String(code) },
      locale: "fr",
      success_url: `${SITE}/success/?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${SITE}/premium/?essai=${encodeURIComponent(String(code))}`,
    });
    return json({ url: session.url });
  } catch (e) {
    console.error(`essai-pro : ${(e as Error).message}`);
    return json({ erreur: "session non créée" }, 500);
  }
});
