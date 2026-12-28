"use client";

import Link from "next/link";
import { ArrowRight, BellRing, FileDown, Globe2, Users } from "lucide-react";
import { usePremium } from "@/lib/hooks/usePremium";
import { PastillePremium, useEssaiPremium } from "@/components/premium/useEssaiPremium";

/** Ce que Premium ouvre ICI, dit par l'usage. Seulement des fonctions qui existent. Un abonné y trouve ses accès directs. */
export default function PremiumSujet({ sujet, faceAFace }: { sujet: string; faceAFace: boolean }) {
  const { isPremium, loading } = usePremium(), { ouvrir } = useEssaiPremium();
  if (loading) return null;
  const L = [
    ...(faceAFace ? [{ I: Users, t: "Comparer deux candidats point par point sur ce sujet", href: "#face-a-face" }] : []),
    { I: FileDown, t: "Composer votre dossier avant le vote et le garder en PDF", href: "/presidentielles-2027/dossier/" },
    { I: BellRing, t: "Recevoir un e-mail quand un candidat que vous suivez annonce une mesure", href: "/presidentielles-2027/" },
    { I: Globe2, t: "Situer la France parmi les 27 pays, chiffre par chiffre", href: "#chiffres" },
  ];
  return (
    <section className="mt-12 rounded-3xl border border-amber-400/60 bg-card p-5 md:p-7" aria-label="Avec Premium">
      <PastillePremium />
      <h2 className="mt-2 font-staatliches text-[30px] uppercase leading-[0.95] tracking-tight text-foreground">{isPremium ? "Vos outils pour ce sujet" : "Allez au bout du sujet"}</h2>
      <ul className="mt-3 divide-y divide-border">
        {L.map(({ I, t, href }) => {
          const dedans = <><I size={20} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" /><span className="flex-1">{t}</span>{isPremium && <ArrowRight size={17} className="mt-0.5 shrink-0" />}</>;
          const cls = "flex min-h-[48px] w-full items-start gap-3 py-3 text-left text-[15px] font-semibold leading-snug text-foreground";
          return <li key={t}>{isPremium ? <Link href={href} className={cls}>{dedans}</Link> : <div className={cls}>{dedans}</div>}</li>;
        })}
      </ul>
      {!isPremium && <>
        <button type="button" onClick={() => ouvrir("enjeu")} className="mt-3 flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-amber-300 to-yellow-500 px-5 text-[16px] font-black text-amber-950 md:w-auto">Essayer 7 jours gratuits</button>
        <p className="mt-2 text-[13px] leading-snug text-muted-foreground">Avec carte, puis 3,99 € par mois. Sans engagement. Les chiffres et les positions de « {sujet} » restent gratuits.</p>
      </>}
    </section>
  );
}
