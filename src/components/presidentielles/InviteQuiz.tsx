"use client";

import Link from "next/link";
import { ArrowRight, ListChecks } from "lucide-react";
import { mesurerAction } from "@/lib/mesure";

/** Invitation au quiz présidentielle (23/12/2026), même famille visuelle que « Qui est votre député ? ». */
export default function InviteQuiz({ source }: { source: string }) {
  return (
    <Link href="/presidentielles-2027/quiz/" onClick={() => void mesurerAction(`quiz_cta:${source}`)}
      className="group block rounded-3xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-fuchsia-50 p-4 shadow-sm transition hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 dark:border-violet-500/25 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/40 sm:p-5">
      <span className="flex items-center gap-2 text-[17px] font-black leading-snug text-foreground dark:text-white">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white"><ListChecks size={16} /></span>
        <span className="flex-1">De quel candidat êtes-vous le plus proche ?</span>{" "}
        <span className="shrink-0 rounded-full bg-violet-600 px-2 py-0.5 text-[10.5px] font-black uppercase tracking-wide text-white">Nouveau</span>
      </span>{" "}
      <span className="mt-3 flex items-center justify-between gap-3">
        <span className="text-[13.5px] leading-snug text-muted-foreground dark:text-slate-300">Le quiz de la présidentielle 2027 : 30 questions, 5 minutes, gratuit.</span>{" "}
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-3 text-[15px] font-bold text-white shadow-md transition group-active:scale-[0.98]">
          Faire le quiz <ArrowRight size={16} className="transition group-hover:translate-x-0.5" />
        </span>
      </span>
    </Link>
  );
}
