"use client";

import { useEffect, useRef, useState } from "react";
import AccordAchat from "@/components/premium/AccordAchat";
import { usePremium } from "@/lib/hooks/usePremium";
import { PLANS, SALES_OPEN } from "@/lib/constants";
import { lienPaiementStripe } from "@/lib/utils";
import { mesurerAction, mesurerPuisPartir } from "@/lib/mesure";
import { EVENEMENT_ESSAI, lienVersOffres } from "@/lib/essai-premium";
import { supabase } from "@/lib/supabase";

/** Les codes d'essai Pro ouverts par un lien (?essai=…) ; mêmes codes que la fonction Edge essai-pro. */
const ESSAIS_PRO: Record<string, number> = { pro14: 14 };

/**
 * La fenêtre « Essai gratuit Premium », une pour tout le site (voir src/lib/essai-premium.ts).
 *
 * Tout bouton qui mène à l'abonnement Premium l'ouvre au lieu de la page des offres : un clic sur un
 * lien « /premium » est intercepté ici, en phase de capture, avant que Next ne change de page.
 * Un membre déjà abonné, la vente fermée : rien n'est intercepté, le lien fait ce qu'il faisait.
 *
 * Pro (02/12/2026) : un lien de l'offre Pro (data-offre-lien="pro" : verrous du Journal officiel, des
 * commissions, des amendements, des Dynamiques…) ouvre la fenêtre Pro, sauf pour un membre déjà Pro.
 * Le lien « Premium » du menu (data-offre-lien="page") mène toujours à la page des offres.
 *
 * Essai Pro par lien (07/12/2026, post LinkedIn d'Hippolyte) : ?essai=pro14 sur n'importe quelle page ouvre la fenêtre Pro
 * en version « 14 jours offerts » ; le paiement passe par la fonction essai-pro (session Stripe avec l'essai).
 */
export default function EssaiPremium() {
  const { userId, isPremium, loading, tier } = usePremium();
  const [ouverte, setOuverte] = useState(false);
  const [pro, setPro] = useState(false);
  const [essai, setEssai] = useState<{ code: string; jours: number } | null>(null);
  const actif = SALES_OPEN && !loading && !isPremium;
  const actifRef = useRef(actif);
  actifRef.current = actif;
  const proActif = SALES_OPEN && !loading && tier !== "pro";
  const proRef = useRef(proActif);
  proRef.current = proActif;

  // Le lien d'essai Pro : la fenêtre s'ouvre seule, une fois la session lue (un membre déjà Pro n'a rien à essayer).
  useEffect(() => {
    if (loading || typeof window === "undefined") return;
    const code = new URLSearchParams(window.location.search).get("essai") ?? "";
    const jours = ESSAIS_PRO[code];
    if (!jours || tier === "pro") return;
    setEssai({ code, jours });
    setPro(true);
    void mesurerAction(`essai_pro_${code}`);
  }, [loading, tier]);

  // 08/12/2026 : l'essai sans carte est créé côté serveur (plus de page Stripe, qui annonçait à tort
  // « Puis 24,99 € par mois »). Connecté : on recharge son espace ; sinon : « ouvrez votre e-mail ».
  // Une chaîne renvoyée = message à afficher dans la fenêtre (essai déjà utilisé, déjà Pro…).
  const demarrerEssai = async (code: string, email?: string): Promise<string | void> => {
    const { data, error } = await supabase.functions.invoke("essai-pro", { body: { code, userId, email } });
    if (error || !data?.ok) {
      let motif = data?.erreur as string | undefined;
      try { motif ??= (await (error as any)?.context?.json?.())?.erreur; } catch { /* corps illisible */ }
      if (motif === "essai_deja_utilise") return "Cette adresse a déjà profité de l'essai gratuit. Pour continuer, choisissez l'abonnement Pro.";
      if (motif === "deja_pro") return "Cette adresse a déjà l'offre Pro. Connectez-vous pour en profiter.";
      if (motif === "adresse e-mail invalide") return "Cette adresse e-mail n'est pas valide.";
      return "L'essai n'a pas pu démarrer. Réessayez dans un instant, ou écrivez-nous depuis la page Contact.";
    }
    void mesurerAction("clic_paiement");
    if (data.connecte) { window.location.href = "/premium/?bienvenue=1"; return; }
    try { sessionStorage.setItem("lpcs.essai.email", String(email ?? "")); } catch { /* navigation privée */ }
    window.location.href = `/success/?essai=pro&e=${encodeURIComponent(data.email_masque ?? "")}`;
  };

  useEffect(() => {
    const ouvrir = (origine: string) => {
      void mesurerAction("achat_choix_elite");
      void mesurerAction(`essai_premium_${origine}`);
      setOuverte(true);
    };
    const clic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      // Un bouton de l'offre Pro : la fenêtre Pro.
      if (a && a.target !== "_blank" && a.closest('[data-offre-lien="pro"]') && lienVersOffres(a.href)) {
        if (!proRef.current) return;
        e.preventDefault();
        e.stopPropagation();
        void mesurerAction("achat_choix_pro");
        void mesurerAction("essai_pro_lien");
        setPro(true);
        return;
      }
      if (!actifRef.current) return;
      // data-offre-lien : lien qui gère lui-même son clic ou mène ailleurs ; data-offre="pro" : encart de l'offre Pro.
      if (!a || a.target === "_blank" || a.closest('[data-offre-lien], [data-offre="pro"]') || !lienVersOffres(a.href)) return;
      e.preventDefault();
      e.stopPropagation();
      ouvrir("lien");
    };
    const appel = () => {
      // Abonné ou vente fermée : la redirection demandée par le code a lieu normalement.
      if (actifRef.current) ouvrir("code");
      else window.location.href = "/premium";
    };
    document.addEventListener("click", clic, true);
    window.addEventListener(EVENEMENT_ESSAI, appel);
    return () => { document.removeEventListener("click", clic, true); window.removeEventListener(EVENEMENT_ESSAI, appel); };
  }, []);

  if (pro) return (
    <AccordAchat cle="pro" offre={PLANS.pro.name} prix={`${PLANS.pro.monthly.toFixed(2).replace(".", ",")} €`} periode="mois" userId={userId}
      essai={essai?.jours}
      onFermer={() => setPro(false)}
      onContinuer={(email?: string) => { if (essai) return demarrerEssai(essai.code, email); void mesurerPuisPartir("clic_paiement", lienPaiementStripe(userId, "pro", "monthly")); }} />
  );
  if (!ouverte) return null;
  return (
    <AccordAchat cle="elite" offre={PLANS.elite.name} prix={`${PLANS.elite.monthly.toFixed(2).replace(".", ",")} €`} periode="mois" userId={userId}
      onFermer={() => setOuverte(false)}
      onContinuer={() => { void mesurerPuisPartir("clic_paiement", lienPaiementStripe(userId, "elite", "monthly")); }} />
  );
}
