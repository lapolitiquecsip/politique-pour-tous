"use client";

import { useCallback } from "react";
import { mesurerAction } from "@/lib/mesure";
import { ouvrirEssaiPremium } from "@/lib/essai-premium";

/**
 * Ouvrir l'essai Premium (7 jours offerts) depuis un « verrou » du parcours (14/12/2026).
 *
 * Passe par LA fenêtre d'essai unique du site (components/premium/EssaiPremium, montée dans la mise en
 * page) : vitrine, film, accord. On ajoute seulement la mesure de provenance (`essai_ouvert:<source>`)
 * pour savoir quel verrou convertit : analyse d'une loi, alerte sur un député, barre d'invitation…
 * `fenetre` reste à null (compatibilité : la fenêtre est déjà dans la page).
 */
export function useEssaiPremium() {
  const ouvrir = useCallback((source: string) => {
    void mesurerAction(`essai_ouvert:${source}`);
    ouvrirEssaiPremium(source);
  }, []);
  return { ouvrir, fenetre: null as React.ReactNode };
}

/** La pastille Premium, toujours la même partout : le visiteur apprend à la reconnaître. */
export function PastillePremium({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-r from-amber-300 to-yellow-500 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-950 shadow-sm ${className}`}>
      ★ Premium
    </span>
  );
}
