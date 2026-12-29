"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { vignetteWikimedia } from "@/lib/wikimedia";
import { mesurerAction } from "@/lib/mesure";
import { libelle, type CandidatQuiz, type PositionQuiz, type QuestionQuiz } from "@/lib/quiz";
import { REPERES } from "@/lib/enjeux/domaines";
import type { ArgumentsDebat } from "@/lib/enjeux/dossier";
import { enTexte, evolution, type Chiffre } from "@/lib/enjeux/chiffres";

/**
 * Une affirmation du débat : les chiffres officiels qui l'éclairent, puis qui est pour, qui est contre, avec la source
 * de chaque position. Le site ne dit jamais qui a raison : il met les deux côte à côte, au lecteur de juger.
 */
const TYPE = { programme: "Son programme", vote: "Son vote", declaration: "Sa déclaration" } as const;
const sansNote = (t: string | null) => (t ?? "").replace(/\s*\[Auteur\s*:[^\]]*\]?\s*$/i, "").trim();
const nomSeul = (n: string) => n.split(" ").slice(1).join(" ") || n;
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
  const camp = (titre: string, M: Ligne[], barre: string) => (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[14px] font-black text-foreground"><i className={`h-3 w-1.5 rounded-sm ${barre}`} />{titre} <span className="font-bold text-muted-foreground">{M.length}</span></div>
      {M.length ? <ul className="mt-2 space-y-1.5">{M.map(({ c }) => <li key={c.id} className="flex items-center gap-2 text-[13px] font-semibold leading-tight text-foreground"><Tete c={c} taille={30} /><span className="min-w-0">{nomSeul(c.nom)}</span></li>)}</ul> : <p className="mt-2 text-[13px] leading-snug text-muted-foreground">Aucune position publique trouvée</p>}
    </div>
  );
  const argumentaire = (titre: string, A: ArgumentsDebat["pour"], bord: string) => (
    <div>
      <h4 className="text-[14px] font-black text-foreground">{titre}</h4>
      <ul className="mt-2 space-y-3">{A.map((a, i) => <li key={i} className={`border-l-[3px] pl-3 text-[15px] leading-relaxed text-foreground ${bord}`}>{a.texte} <a href={a.url} target="_blank" rel="noopener noreferrer" className="py-2 text-[13px] text-muted-foreground underline underline-offset-4">{a.qui}</a></li>)}</ul>
    </div>
  );
  return (
    <li className="rounded-2xl border border-border bg-card p-4">
      <h3 className="text-[17px] font-black leading-snug text-foreground">{q.affirmation}</h3>
      {q.explication && <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{q.explication}</p>}
      {reperes.length > 0 && (
        <div className="mt-3 rounded-xl bg-muted p-3">
          <div className="text-[13px] font-bold text-muted-foreground">Ce que disent les chiffres</div>
          <ul className="mt-1.5 space-y-2">{reperes.map((c) => <li key={c.code} className="text-[14px] leading-snug text-foreground">{dansLaPage.includes(c.code) ? <a href={`#${c.code}`} className="underline decoration-muted-foreground/50 underline-offset-4">{c.label}</a> : c.label} : <b>{enTexte(c, c.value)}</b><span className="text-muted-foreground">{(() => { const e = evolution(c); return e ? `, ${e.texte}` : ""; })()}</span></li>)}</ul>
        </div>
      )}
      {args && (
        <details open={deplie} className="group mt-3 rounded-xl border border-border">
          <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-2 px-3 text-[15px] font-bold text-foreground [&::-webkit-details-marker]:hidden">Les arguments des deux côtés <ChevronDown size={17} className="shrink-0 group-open:rotate-180" /></summary>
          <div className="grid gap-5 px-3 pb-4 md:grid-cols-2">{argumentaire("Ceux qui sont pour disent", args.pour, "border-primary")}{argumentaire("Ceux qui sont contre disent", args.contre, "border-slate-400")}</div>
        </details>
      )}
      <div className="mt-4 text-[14px] font-bold text-muted-foreground">Les candidats</div>
      <div className="mt-2 grid grid-cols-2 gap-4">{camp("Pour", pour, "bg-primary")}{camp("Contre", contre, "bg-slate-400")}</div>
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
                <div className="text-[13px] font-bold text-muted-foreground">{libelle(p.p)}</div>
                <p className="mt-1 text-[14px] leading-relaxed text-foreground">{sansNote(p.e) || `« ${p.x} »`}</p>
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[36px] items-center gap-1 text-[13px] font-bold text-foreground underline underline-offset-2">{TYPE[p.t]} <ExternalLink size={12} /></a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
