"use client";

import Link from "next/link";
import { ArrowRight, BellRing } from "lucide-react";
import { usePremium } from "@/lib/hooks/usePremium";
import { PastillePremium, useEssaiPremium } from "@/components/premium/useEssaiPremium";

/** Sous les lois votées (29/12/2026) : l'e-mail du soir sur ses thématiques, déjà compris dans Premium. Un abonné y trouve le réglage. */
export default function AlerteDomaine({ domaine }: { domaine: string | null }) {
  const { isPremium, loading } = usePremium(), { ouvrir } = useEssaiPremium();
  if (loading) return null;
  const quoi = domaine ? `« ${domaine} »` : "vos sujets";
  if (isPremium) return (
    <Link href="/premium/#alertes" className="mt-3 flex min-h-[56px] items-center gap-3 rounded-2xl border border-amber-400/60 px-4 py-3 text-[15px] font-bold leading-snug text-foreground">
      <BellRing size={19} className="shrink-0 text-amber-600 dark:text-amber-400" /><span className="flex-1">Régler vos alertes sur les textes votés</span>{" "}<ArrowRight size={18} className="shrink-0" />
    </Link>
  );
  return (
    <div className="mt-3 rounded-2xl border border-amber-400/60 bg-card p-4 md:flex md:items-center md:gap-5">
      <div className="flex-1">
        <PastillePremium />
        <p className="mt-1.5 text-[16px] font-bold leading-snug text-foreground">Un e-mail le soir quand un texte est voté sur {quoi}</p>{" "}
        <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">Avec l&apos;analyse détaillée de chaque loi : ce qui change, pour qui, qui a voté quoi.</p>
      </div>{" "}
      <button type="button" onClick={() => ouvrir("lois_domaine")} className="mt-3 min-h-[48px] w-full rounded-xl bg-gradient-to-r from-amber-300 to-yellow-500 px-5 text-[15px] font-black text-amber-950 md:mt-0 md:w-auto">Essayer 7 jours gratuits</button>
    </div>
  );
}
