import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import Stripe from "https://esm.sh/stripe@14.16.0?target=deno"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { compteDeLAcheteur, resolveTier } from "../_shared/paiement.ts"

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') as string, {
  apiVersion: '2023-10-16',
  httpClient: Stripe.createFetchHttpClient(),
})

/**
 * Ce que l'acheteur doit, en euros, quelle que soit la devise dans laquelle il a payé : les liens
 * de paiement proposent la conversion automatique (Adaptive Pricing, non désactivable sur eux), et
 * `amount_total` serait alors en bahts, dollars… Le prix de l'offre, lui, reste en euros.
 */
async function offreEnEuros(session: any): Promise<{ montant: number; annuel: boolean }> {
  try {
    const items = await stripe.checkout.sessions.listLineItems(session.id, { limit: 10 })
    const lignes = items.data.filter(i => i.price?.currency === 'eur')
    if (lignes.length) {
      const montant = lignes.reduce((t, i) => t + (i.price?.unit_amount ?? 0) * (i.quantity ?? 1), 0) / 100
      return { montant, annuel: lignes.some(i => i.price?.recurring?.interval === 'year') }
    }
  } catch (e) { console.warn(`Prix de l'offre illisible (${e.message}) — repli sur le montant payé.`) }
  const montant = (session.amount_total ?? 0) / 100
  return { montant, annuel: montant >= 200 }
}

const admin = () => createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
)

/** Le membre qui correspond à un client Stripe, mémorisé lors de son premier achat. */
async function profilDuClient(supabase: any, customer: string | null): Promise<string | null> {
  if (!customer) return null
  const { data } = await supabase.from('profiles').select('id').eq('stripe_customer_id', customer).maybeSingle()
  return data?.id ?? null
}

/**
 * Commission de parrainage sur un paiement. Toute la règle (taux, durée, filleul
 * sans parrain) est dans la fonction SQL ; la facture sert de clé, si bien qu'un
 * même paiement vu deux fois (achat + facture) ne compte qu'une fois.
 */
async function commissionner(supabase: any, filleul: string, facture: string, montant: number) {
  const { data, error } = await supabase.rpc('enregistrer_commission', {
    p_filleul: filleul, p_facture: facture, p_montant: montant,
  })
  if (error) console.error(`Commission non enregistrée (${facture}) : ${error.message}`)
  else if (data?.commission) console.log(`Commission enregistrée sur ${facture} (${montant} €).`)
}

/**
 * Confirmation du contrat sur support durable (C. conso. L221-13) : l'offre, le prix,
 * la reconduction, la résiliation, et l'exécution immédiate demandée avant la fin du
 * délai de rétractation (L221-25 : rétractation possible, au prorata du temps écoulé).
 */
async function confirmerCommande(session: any, tier: 'elite' | 'pro', offre: { montant: number; annuel: boolean }, finEssai: number | null = null, sansCarte = false) {
  const cle = Deno.env.get('RESEND_API_KEY')
  const to = session.customer_details?.email
  if (!cle || !to) return
  const montant = offre.montant.toFixed(2).replace('.', ',') + ' €'
  const annuel = offre.annuel
  const nom = tier === 'pro' ? 'Pro' : 'Premium'
  // La page de retour du paiement : elle reconnecte l'acheteur s'il l'a quittée trop tôt.
  const acces = `https://lapolitiquecestsimple.fr/success/?session_id=${session.id}`
  const jour = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })
  // Essai gratuit (Premium, 7 jours) : rien n'est prélevé avant sa fin, il faut le dire.
  const finEssaiTexte = finEssai ? new Date(finEssai * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' }) : null
  const points = [
    `Offre : ${nom}, ${montant} TTC par ${annuel ? 'an' : 'mois'}, souscrite le ${jour}.`,
    ...(finEssaiTexte ? [sansCarte
      ? `Essai gratuit jusqu'au ${finEssaiTexte}, sans carte bancaire : rien ne vous sera jamais prélevé. L'accès s'arrête ce jour-là, sauf si vous choisissez de vous abonner (${montant} TTC par ${annuel ? 'an' : 'mois'}) : https://lapolitiquecestsimple.fr/premium/?commande=${tier}`
      : `Essai gratuit : aucun prélèvement jusqu'au ${finEssaiTexte}. Le premier paiement de ${montant} aura lieu ce jour-là, sauf si vous résiliez avant ; dans ce cas, rien ne vous sera prélevé.`] : []),
    `Reconduction : l'abonnement se renouvelle automatiquement chaque ${annuel ? 'année' : 'mois'} au même prix, sauf résiliation.`,
    `Résiliation : à tout moment, en un clic : https://lapolitiquecestsimple.fr/dashboard/?resilier=1 (ou depuis votre espace, « Résilier mon abonnement ») ; elle prend effet à la fin de la période payée${finEssaiTexte ? `, et pendant l'essai rien n'est prélevé` : ''}.`,
    finEssaiTexte ? `Rétractation : pendant l'essai, il suffit de résilier, sans frais. Après le premier paiement, vous pouvez encore vous rétracter dans les 14 jours suivant la souscription, en nous écrivant via la page Contact ; vous serez remboursé, déduction faite du montant correspondant aux jours payés déjà écoulés.` : `Rétractation : vous avez demandé à accéder à l'offre immédiatement. Vous pouvez toutefois vous rétracter dans les 14 jours suivant la souscription, en nous écrivant via la page Contact ; vous serez remboursé, déduction faite du montant correspondant aux jours déjà écoulés.`,
  ]
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: "La Politique C'est Simple <contact@lapolitiquecestsimple.fr>",
        to: [to],
        subject: `Bienvenue dans l'offre ${nom} — confirmation de votre abonnement`,
        text: `Bonjour,\n\nMerci ! Votre abonnement est actif.\n\nRégler mes alertes : ${acces}\n\n${points.join('\n\n')}\n\nConditions générales de vente : https://lapolitiquecestsimple.fr/cgv\n\nLa Politique C'est Simple`,
        html: `<div style="font-family:Arial,sans-serif;max-width:600px;color:#0f172a;line-height:1.6">
  <h2 style="margin:0 0 12px">Votre abonnement ${nom} est actif</h2>
  <p style="margin:0 0 20px"><a href="${acces}" style="display:inline-block;padding:14px 26px;background:#0f172a;color:#ffffff;border-radius:12px;font-weight:bold;text-decoration:none">Régler mes alertes</a></p>
  ${points.map(p => `<p style="margin:0 0 10px">${p}</p>`).join('')}
  <p style="font-size:12px;color:#64748b">Conditions générales de vente : <a href="https://lapolitiquecestsimple.fr/cgv">lapolitiquecestsimple.fr/cgv</a>. Conservez cet e-mail : il confirme votre contrat.</p>
</div>`,
      }),
    })
    if (!r.ok) console.error(`Confirmation de commande non envoyée : HTTP ${r.status}`)
  } catch (e) {
    // Jamais bloquant : l'accès est déjà ouvert, Stripe ne doit pas rejouer l'événement pour un e-mail.
    console.error(`Confirmation de commande non envoyée : ${(e as Error).message}`)
  }
}

serve(async (req) => {
  const signature = req.headers.get('Stripe-Signature')

  if (!signature) {
    return new Response("Pas de signature", { status: 400 })
  }

  try {
    const body = await req.text()
    const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET') as string

    // Vérification de l'authenticité
    const event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret)

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object
      const userId = session.client_reference_id
      const customerEmail = session.customer_details?.email
      const tier = await resolveTier(stripe, session)

      console.log(`Traitement du paiement - ID: ${userId} / Email: ${customerEmail} / Formule: ${tier}`)

      const supabase = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
      )

      // STRATÉGIE D'IDENTIFICATION :
      // 1. client_reference_id, posé par le site quand l'acheteur est connecté (le plus sûr) ;
      // 2. sinon, l'adresse saisie au paiement, et le compte est créé s'il n'existe pas : les
      //    liens de paiement s'ouvrent sans être connecté, et un paiement encaissé doit donner accès.
      const targetId: string | null = userId
        ?? (customerEmail ? (await compteDeLAcheteur(supabase, customerEmail, session.id)).id : null)

      if (!targetId) {
        // Sans identifiant ni adresse : Stripe exige l'adresse, ce cas ne devrait pas se produire.
        console.error("PAIEMENT NON RATTACHÉ — aucun compte identifié. À traiter manuellement.")
        return new Response(JSON.stringify({ received: true, matched: false }), { status: 200 })
      }

      // is_premium reste à true dans tous les cas : il commande les accès premium
      // historiques. subscription_tier distingue Elite de Pro.
      let { error } = await supabase
        .from('profiles')
        .update({ is_premium: true, subscription_tier: tier, niveau_offert: false })   // payé : plus « offert »
        .eq('id', targetId)

      // Repli si la migration ajoutant subscription_tier n'est pas encore appliquée.
      if (error && /subscription_tier/.test(error.message ?? '')) {
        console.warn("Colonne subscription_tier absente — activation en premium simple.")
        error = (await supabase.from('profiles').update({ is_premium: true }).eq('id', targetId)).error
      }
      if (error) throw error
      console.log(`Succès ! Accès ${tier} activé pour ${targetId}`)

      // Le client Stripe, pour reconnaître ce membre dans les événements suivants
      // (renouvellements, résiliation), qui ne portent plus client_reference_id.
      if (session.customer) {
        await supabase.from('profiles').update({ stripe_customer_id: session.customer }).eq('id', targetId)
      }
      // Parrainage : commission sur ce premier paiement (une seule par facture).
      // Essai gratuit (0 € encaissé) : rien ici ; le premier vrai prélèvement passe par invoice.paid (07/12/2026 :
      // avant, le parrain touchait sa commission sur un essai, même résilié sans avoir rien payé).
      const offre = await offreEnEuros(session)
      if ((session.amount_total ?? 0) > 0) await commissionner(supabase, targetId, session.invoice ?? session.id, offre.montant)
      // Fin de l'essai gratuit, s'il y en a un (statut « trialing ») : annoncée dans la confirmation.
      let finEssai: number | null = null, sansCarte = false
      try {
        if (session.subscription) {
          const sub: any = await stripe.subscriptions.retrieve(session.subscription)
          if (sub.status === 'trialing' && sub.trial_end) { finEssai = sub.trial_end; sansCarte = !sub.default_payment_method }
        }
      } catch (e) { console.warn(`Essai non lu : ${(e as Error).message}`) }
      await confirmerCommande(session, tier, offre, finEssai, sansCarte)
    }

    // Renouvellement (et tout paiement d'abonnement) : commission du parrain.
    else if (event.type === 'invoice.paid') {
      const invoice: any = event.data.object
      const supabase = admin()
      const profil = await profilDuClient(supabase, invoice.customer)
      if (profil && (invoice.amount_paid ?? 0) > 0) {
        let euros = invoice.amount_paid / 100
        if ((invoice.currency ?? 'eur') !== 'eur') {
          // Payée dans une autre devise : on retient le prix en euros des lignes, pas le montant converti.
          const lignes = (invoice.lines?.data ?? []).filter((l: any) => l.price?.currency === 'eur')
          euros = lignes.reduce((t: number, l: any) => t + (l.price?.unit_amount ?? 0) * (l.quantity ?? 1), 0) / 100
        }
        if (euros > 0) await commissionner(supabase, profil, invoice.id, euros)
        else console.warn(`Commission non calculée (${invoice.id}) : prix en euros introuvable, facture en ${invoice.currency}.`)
      }
    }

    // Résiliation effective : l'accès s'arrête — sauf s'il reste un autre abonnement
    // actif (passage d'Elite à Pro). Jusqu'ici rien ne retirait jamais l'accès.
    else if (event.type === 'customer.subscription.deleted') {
      const sub: any = event.data.object
      const supabase = admin()
      const profil = await profilDuClient(supabase, sub.customer)
      if (profil) {
        // « all » puis filtre : un abonnement encore en essai gratuit (trialing) garde aussi l'accès.
        const actifs = await stripe.subscriptions.list({ customer: sub.customer, status: 'all', limit: 10 })
        const montants = actifs.data.filter((s: any) => s.id !== sub.id && ['active', 'trialing', 'past_due'].includes(s.status)).flatMap((s: any) => s.items.data.map((i: any) => i.price?.unit_amount ?? 0))
        const reste: 'free' | 'elite' | 'pro' = !montants.length ? 'free' : Math.max(...montants) >= 1500 ? 'pro' : 'elite'
        await supabase.from('profiles')
          .update({ subscription_tier: reste, is_premium: reste !== 'free' })
          .eq('id', profil)
        console.log(`Résiliation : ${profil} passe en « ${reste} ».`)
      }
    }

    // Remboursement : la commission de la facture tombe (si pas encore versée).
    else if (event.type === 'charge.refunded') {
      const charge: any = event.data.object
      // Depuis 2025, les événements Stripe (version d'API de l'endpoint : dahlia) ne
      // portent plus la facture sur le paiement. Relu par la bibliothèque, épinglée sur
      // une version plus ancienne, le paiement la donne encore.
      let facture: string | null = typeof charge.invoice === 'string' ? charge.invoice : charge.invoice?.id ?? null
      if (!facture) {
        try {
          const relu: any = await stripe.charges.retrieve(charge.id)
          facture = typeof relu.invoice === 'string' ? relu.invoice : relu.invoice?.id ?? null
        } catch (e) { console.warn(`Facture du remboursement introuvable : ${e.message}`) }
      }
      if (facture) {
        // Commission déjà reversée au parrain : le transfert est repris (versement automatique).
        const { data: transfert } = await admin().rpc('annuler_commission', { p_facture: facture })
        if (typeof transfert === 'string' && transfert.startsWith('tr_')) {
          try { await stripe.transfers.createReversal(transfert) }
          catch (e) { console.error(`Reprise du transfert ${transfert} impossible : ${e.message}`) }
        }
      }
    }

    return new Response(JSON.stringify({ received: true }), { status: 200 })

  } catch (err) {
    console.error(`Erreur Webhook : ${err.message}`)
    return new Response(`Erreur : ${err.message}`, { status: 400 })
  }
})
