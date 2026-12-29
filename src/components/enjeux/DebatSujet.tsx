"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { vignetteWikimedia } from "@/lib/wikimedia";
import { mesurerAction } from "@/lib/mesure";
import { type CandidatQuiz, type PositionQuiz, type QuestionQuiz } from "@/lib/quiz";
import Avis from "@/components/quiz/Avis";
import { avis, CONTRE, POUR } from "@/lib/enjeux/accord";
import { REPERES } from "@/lib/enjeux/domaines";
import type { ArgumentsDebat } from "@/lib/enjeux/dossier";
import { enTexte, evolution, type Chiffre } from "@/lib/enjeux/chiffres";

/**
 * Une affirmation du débat : les chiffres officiels qui l'éclairent, puis qui est pour, qui est contre, avec la source
 * de chaque position. Le site ne dit jamais qui a raison : il met les deux côte à côte, au lecteur de juger.
 */
const TYPE = { programme: "Son programme", vote: "Son vote", declaration: "Sa déclaration" } as const;
const sansNote = (t: string | null) => (t ?? "").replace(/\s*\[Auteur\s*:[^\]]*\]?\s*$/i, "").trim();
export const nomSeul = (n: string) => n.split(" ").slice(1).join(" ") || n;
export function Tete({ c, taille = 40 }: { c: { nom: string; photo: string | null }; taille?: number }) {
  const [ko, setKo] = useState(false), src = vignetteWikimedia(c.photo, taille);
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-[12px] font-black text-muted-foreground" style={{ width: taille, height: taille }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && !ko ? <img src={src} alt="" width={taille} height={taille} loading="lazy" decoding="async" onError={() => setKo(true)} className="h-full w-full object-cover object-[50%_18%]" /> : c.nom.split(/[ -]/).map((m) => m[0]).slice(0, 2).join("")}
    </span>
  );
}

type Ligne = { c: CandidatQuiz; p: PositionQuiz };
export default function DebatSujet({ q, candidats, chiffres, dansLaPage, args, deplie }: { args?: ArgumentsDebat; deplie?: boolean; q: QuestionQuiz; candidats: CandidatQuiz[]; chiffres: Map<string, Chiffre>; dansLaPage: string[] }) {
  const [o, setO] = useState(false);
  const L: Ligne[] = candidats.flatMap((c) => { const p = c.positions.find((x) => x.q === q.num); return p ? [{ c, p }] : []; }).sort((a, b) => nomSeul(a.c.nom).localeCompare(nomSeul(b.c.nom), "fr"));
  if (!L.length) return null;
  const pour = L.filter((l) => l.p.p > 0), contre = L.filter((l) => l.p.p < 0);
  const reperes = (REPERES[q.num] ?? []).map((k) => chiffres.get(k)).filter((c): c is Chiffre => !!c);
  const camp = (titre: string, M: Ligne[], couleur: string) => (
    <div className="min-w-0">
      <div className="flex items-center gap-2"><span className={`rounded-full px-3 py-1 text-[15px] font-black ${couleur}`}>{titre} {M.length}</span><span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><i className={`barre block h-full rounded-full ${couleur}`} style={{ width: `${(M.length / L.length) * 100}%` }} /></span></div>
      {M.length ? <ul className="mt-3 flex flex-wrap gap-x-1 gap-y-3">{M.map(({ c, p }) => <li key={c.id} className="flex w-[68px] flex-col items-center gap-1.5 text-center text-[12px] font-semibold leading-tight text-foreground"><span className={`rounded-full ring-[3px] ${avis(p.p).anneau}`}><Tete c={c} taille={52} /></span><span className="w-full break-words">{nomSeul(c.nom)}</span></li>)}</ul> : <p className="mt-2 text-[14px] leading-snug text-muted-foreground">Aucune position publique trouvée</p>}
    </div>
  );
  const argumentaire = (titre: string, A: ArgumentsDebat["pour"], bord: string) => (
    <div>
      <h4 className="text-[14px] font-black text-foreground">{titre}</h4>
      <ul className="mt-2 space-y-3">{A.map((a, i) => <li key={i} className={`border-l-[3px] pl-3 text-[15px] leading-relaxed text-foreground ${bord}`}>{a.texte} <a href={a.url} target="_blank" rel="noopener noreferrer" className="py-2 text-[13px] text-muted-foreground underline underline-offset-4">{a.qui}</a></li>)}</ul>
    </div>
  );
  return (
    <li className="rounded-3xl border border-border bg-card p-4 md:p-5">
      <h3 className="text-[21px] font-black leading-tight text-foreground">{q.affirmation}</h3>
      {q.explication && <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{q.explication}</p>}
      {reperes.length > 0 && (
        <div className="mt-3 rounded-2xl bg-[color-mix(in_srgb,var(--sujet)_9%,var(--card))] p-3.5">
          <div className="text-[14px] font-black text-[var(--sujet)]">Ce que disent les chiffres</div>
          <ul className="mt-1.5 space-y-2">{reperes.map((c) => <li key={c.code} className="text-[14px] leading-snug text-foreground">{dansLaPage.includes(c.code) ? <a href={`#${c.code}`} className="underline decoration-muted-foreground/50 underline-offset-4">{c.label}</a> : c.label} : <b>{enTexte(c, c.value)}</b><span className="text-muted-foreground">{(() => { const e = evolution(c); return e ? `, ${e.texte}` : ""; })()}</span></li>)}</ul>
        </div>
      )}
      {args && (
        <details open={deplie} className="group mt-3 rounded-xl border border-border">
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-2 px-3 text-[15px] font-bold text-foreground [&::-webkit-details-marker]:hidden">Les arguments des deux côtés <ChevronDown size={17} className="shrink-0 group-open:rotate-180" /></summary>
          <div className="grid gap-5 px-3 pb-4 md:grid-cols-2">{argumentaire("Ceux qui sont pour disent", args.pour, "border-[#0d8739]")}{argumentaire("Ceux qui sont contre disent", args.contre, "border-[#e01020]")}</div>
        </details>
      )}
      <div className="mt-4 text-[14px] font-bold text-muted-foreground">Les candidats</div>
      <div className="mt-2 grid gap-5">{camp("Pour", pour, POUR)}{camp("Contre", contre, CONTRE)}</div>
      <button type="button" aria-expanded={o} onClick={() => { if (!o) void mesurerAction("enjeu_positions"); setO(!o); }} className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-xl border border-border text-[14px] font-bold text-foreground">
        {o ? "Refermer" : "Lire ce qu'ils disent, avec la source"} <ChevronDown size={16} className={o ? "rotate-180" : ""} />
      </button>
      {o && (
        <ul className="mt-2 divide-y divide-border">
          {[...pour, ...contre].map(({ c, p }) => (
            <li key={c.id} className="flex gap-3 py-3">
              <Tete c={c} />
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-black leading-tight text-foreground">{c.nom}</div>
                <Avis p={p.p} className="mt-1.5" />
                <p className="mt-2 text-[15px] leading-relaxed text-foreground">{sansNote(p.e) || `« ${p.x} »`}</p>
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[36px] items-center gap-1 text-[13px] font-bold text-foreground underline underline-offset-2">{TYPE[p.t]} <ExternalLink size={12} /></a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
