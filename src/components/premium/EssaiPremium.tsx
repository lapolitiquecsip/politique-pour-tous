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

  const demarrerEssai = async (code: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("essai-pro", { body: { code, userId } });
      if (error || !data?.url) throw new Error(error?.message ?? data?.erreur ?? "sans lien");
      await mesurerPuisPartir("clic_paiement", data.url);
    } catch {
      alert("L'essai n'a pas pu démarrer. Réessayez dans un instant, ou écrivez-nous depuis la page Contact.");
    }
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
      onContinuer={() => { if (essai) void demarrerEssai(essai.code); else void mesurerPuisPartir("clic_paiement", lienPaiementStripe(userId, "pro", "monthly")); }} />
  );
  if (!ouverte) return null;
  return (
    <AccordAchat cle="elite" offre={PLANS.elite.name} prix={`${PLANS.elite.monthly.toFixed(2).replace(".", ",")} €`} periode="mois" userId={userId}
      onFermer={() => setOuverte(false)}
      onContinuer={() => { void mesurerPuisPartir("clic_paiement", lienPaiementStripe(userId, "elite", "monthly")); }} />
  );
}
