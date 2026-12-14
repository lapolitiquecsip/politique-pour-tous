"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Landmark, MapPin, ScrollText, Sparkles } from "lucide-react";
import { mesurerAction } from "@/lib/mesure";
import { usePremium } from "@/lib/hooks/usePremium";
import VotreDepute from "@/components/deputies/VotreDepute";
import { useEssaiPremium } from "@/components/premium/useEssaiPremium";

/**
 * Ponts de la page Présidentielle 2027 (14/12/2026). Le lien de la bio TikTok (/tt) arrive ici :
 * le visiteur vient pour un candidat, on le laisse d'abord en voir quelques-uns, puis on ouvre
 * deux portes dans le fil même de la liste, sans fenêtre :
 * - PontAssemblee (après la 6e carte) : des promesses aux lois réellement votées, et son député ;
 * - OffreCampagne (fin de liste) : le Premium présenté par ce qu'il apporte pendant la campagne.
 * N'y promettre que ce qui existe (suivi des candidats, analyses des lois, e-mail par texte voté).
 */
export function PontAssemblee() {
  const [ouvert, setOuvert] = useState(false);
  // Code postal déjà donné ailleurs sur le site : son député s'affiche d'office.
  useEffect(() => { try { if (localStorage.getItem("lpcs.code-postal")) setOuvert(true); } catch { /* rien */ } }, []);

  return (
    <div className="col-span-full my-2 overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 p-5 text-white shadow-xl md:p-7">
      <p className="text-[11px] font-black uppercase tracking-[0.2em] text-blue-300">Pendant ce temps, à l&apos;Assemblée</p>
      <h2 className="mt-1.5 text-[26px] font-staatliches uppercase leading-[1.05] md:text-4xl">
        Les candidats promettent. <span className="text-amber-300">Vos députés votent déjà.</span>
      </h2>
      <p className="mt-2 max-w-2xl text-[14px] leading-snug text-slate-300">
        Retraites, impôts, sécurité : les lois qui vous concernent se votent maintenant. Voyez qui vous représente et ce qu&apos;il a voté.
      </p>
      {ouvert ? (
        <div className="mt-4 max-w-xl text-foreground"><VotreDepute source="presidentielle" titre="Votre député en un code postal" /></div>
      ) : (
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 md:max-w-2xl">
          <button type="button" onClick={() => { setOuvert(true); void mesurerAction("pont_presidentielle_depute"); }}
            className="flex min-h-[56px] items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left text-slate-900 shadow-md transition active:scale-[0.98]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white"><MapPin size={17} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-black leading-tight">Qui est mon député ?</span>
              <span className="block text-[12px] font-semibold text-slate-500">En un code postal, et ses votes</span>
            </span>
            <ArrowRight size={17} className="shrink-0 text-slate-400" />
          </button>
          <Link href="/deputes/#adoptes" onClick={() => void mesurerAction("pont_presidentielle_lois")}
            className="flex min-h-[56px] items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 text-left ring-1 ring-white/20 transition hover:bg-white/15 active:scale-[0.98]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white"><ScrollText size={17} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-black leading-tight">Les dernières lois votées</span>
              <span className="block text-[12px] font-semibold text-slate-300">Expliquées, avec le vote de chaque parti</span>
            </span>
            <ArrowRight size={17} className="shrink-0 text-slate-400" />
          </Link>
        </div>
      )}
    </div>
  );
}

export function OffreCampagne() {
  const { isPremium, loading } = (usePremium() as any) || { isPremium: false, loading: true };
  const { ouvrir } = useEssaiPremium();
  if (loading || isPremium) return null;
  const atouts = [
    { Icone: Bell, texte: "Suivez vos candidats : leur actualité réunie dans votre espace" },
    { Icone: Sparkles, texte: "Chaque loi analysée mesure par mesure : avant, après, qui est concerné" },
    { Icone: Landmark, texte: "Un e-mail à chaque texte voté, avec le vote de chaque parti" },
  ];
  return (
    <section className="mt-10 overflow-hidden rounded-3xl border border-amber-300/40 bg-gradient-to-br from-slate-950 via-slate-900 to-amber-950/60 p-5 text-white shadow-xl md:p-8">
      <p className="text-[11px] font-black uppercase tracking-[0.2em] text-amber-300">★ Premium · pour la campagne</p>
      <h2 className="mt-1.5 text-[28px] font-staatliches uppercase leading-[1.05] md:text-4xl">Ne ratez rien jusqu&apos;en 2027</h2>
      <ul className="mt-4 space-y-2.5">
        {atouts.map(({ Icone, texte }) => (
          <li key={texte} className="flex items-start gap-3 text-[14.5px] font-semibold leading-snug text-slate-100">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300"><Icone size={15} /></span>{texte}
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => ouvrir("presidentielle_fin_liste")}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 to-yellow-500 px-5 py-3.5 text-[16px] font-black text-amber-950 shadow-lg shadow-amber-500/20 transition active:scale-[0.98] md:w-auto">
        Essayer 7 jours gratuits <ArrowRight size={18} />
      </button>
      <p className="mt-2 text-[12px] text-slate-400">Puis 3,99 € / mois · sans engagement · résiliable à tout moment</p>
    </section>
  );
}
