"use client";

import Link from "next/link";
import { ArrowRight, BellRing, Mail } from "lucide-react";
import { INTEREST_DOMAINS } from "@/lib/data/interestDomains";
import { usePremium } from "@/lib/hooks/usePremium";
import { mesurerAction } from "@/lib/mesure";

const norm = (s: string) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Fiche d'un texte (audit conversion, 15/12/2026) : l'action proposée dépend de ce que le visiteur lit.
 * Texte en cours → savoir quand il sera adopté ; texte promulgué → les prochains textes du même sujet.
 * Gratuit : le brief du samedi (qui liste les textes adoptés de la semaine), sujet pré-coché.
 * Premium : l'alerte dès qu'un texte touche ses sujets (moteur d'alertes réel). Rien pour un abonné.
 */
export default function SuivreCeSujet({ titre, promulguee }: { titre: string; promulguee: boolean }) {
  const { tierAffiche } = usePremium();
  if (tierAffiche !== "free") return null;
  const t = norm(titre.replace(/s[ée]curit[ée] sociale/gi, "protection sociale"));
  const domaine = INTEREST_DOMAINS.find(d => d.keywords.some(k => t.includes(norm(k))));
  const sujet = domaine ? `« ${domaine.label} »` : "vos sujets";
  const titreBloc = promulguee ? `Les prochains textes sur ${sujet}` : "Savoir quand ce texte sera adopté";
  const texte = promulguee
    ? `Chaque samedi, votre brief gratuit liste les textes adoptés dans la semaine et les votes de votre député.`
    : `Quand il sera adopté, vous le lirez dans votre brief gratuit du samedi suivant.`;
  return (
    <aside className="rounded-2xl border border-blue-200 bg-blue-50/70 p-5 dark:border-blue-900/60 dark:bg-blue-950/30">
      <p className="flex items-center gap-2 text-[16px] font-bold text-foreground dark:text-white"><Mail size={18} className="text-blue-600" />{titreBloc}</p>
      <p className="mt-1.5 text-[14px] leading-relaxed text-slate-700 dark:text-slate-300">{texte}</p>
      <Link href={`/mon-brief/${domaine ? `?sujet=${domaine.code}` : ""}`} onClick={() => void mesurerAction(`brief_cta:loi_${promulguee ? "promulguee" : "en_cours"}`)}
        className="mt-3 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-[14px] font-bold text-white shadow-md transition active:scale-[0.98]">
        Recevoir mon brief gratuit <ArrowRight size={16} />
      </Link>
      <p className="mt-3 flex items-start gap-1.5 text-[12.5px] leading-snug text-muted-foreground">
        <BellRing size={14} className="mt-0.5 shrink-0 text-amber-600" />
        <span>Avec Premium, l&apos;alerte arrive le jour même, dès qu&apos;un texte touche {sujet}. <Link href="/premium/?via=loi_suivi" className="font-semibold underline">7 jours d&apos;essai</Link></span>
      </p>
    </aside>
  );
}
