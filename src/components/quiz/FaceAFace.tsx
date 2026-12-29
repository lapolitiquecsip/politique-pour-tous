"use client";

import { useMemo, useState } from "react";
import { ExternalLink, Lock, X } from "lucide-react";
import { type PositionQuiz, type QuestionQuiz, type Reponse, type Resultat } from "@/lib/quiz";
import { usePremium } from "@/lib/hooks/usePremium";
import { PastillePremium, useEssaiPremium } from "@/components/premium/useEssaiPremium";
import { mesurerAction } from "@/lib/mesure";
import { cadragePortrait, vignetteWikimedia } from "@/lib/wikimedia";
import { avis, CONTRE, POUR } from "@/lib/enjeux/accord";
import { nomSeul, Tete } from "@/components/enjeux/DebatSujet";
import Avis from "./Avis";

/**
 * Face-à-face de deux candidats (28/12/2026, étude de conversion) : la fonction Premium des gens venus pour la
 * présidentielle. Tout est calculé dans le navigateur, comme le quiz : ni les réponses, ni les candidats comparés
 * ne sont envoyés ou mesurés (opinions politiques). Deux désaccords complets sont montrés à tous, le reste est Premium.
 */
type Ligne = { q: QuestionQuiz; a?: PositionQuiz; b?: PositionQuiz };
const GRATUITES = 2;
const oppose = (l: Ligne) => !!l.a && !!l.b && l.a.p > 0 !== l.b.p > 0;
/** Les notes de relecture « [Auteur : …] » en fin d'explication ne sont pas destinées au lecteur. */
const sansNote = (t: string | null) => (t ?? "").replace(/\s*\[Auteur\s*:[^\]]*\]?\s*$/i, "").trim();
const TYPE = { programme: "Programme", vote: "Vote", declaration: "Déclaration" } as const;

function comparer(questions: QuestionQuiz[], a: Resultat, b: Resultat, reponses: Record<number, Reponse>, importantes: number[]) {
  const A = new Map(a.candidat.positions.map((x) => [x.q, x])), B = new Map(b.candidat.positions.map((x) => [x.q, x]));
  const poids = (l: Ligne) => (importantes.includes(l.q.num) ? 10 : 0) + (reponses[l.q.num] != null ? 5 : 0) + (l.a && l.b ? Math.abs(l.a.p - l.b.p) : 0);
  const L: Ligne[] = questions.map((q) => ({ q, a: A.get(q.num), b: B.get(q.num) })).filter((l) => l.a || l.b).sort((x, y) => poids(y) - poids(x) || x.q.num - y.q.num);
  return { contre: L.filter(oppose), accord: L.filter((l) => l.a && l.b && !oppose(l)), seul: L.filter((l) => !l.a || !l.b) };
}

export default function FaceAFace({ questions, classes, reponses, importantes, sujet }: { questions: QuestionQuiz[]; classes: Resultat[]; reponses: Record<number, Reponse>; importantes: number[]; /** Page d'un sujet : « Santé ». Part des deux candidats que ce sujet oppose le plus. */ sujet?: string }) {
  const { isPremium, loading } = usePremium();
  const { ouvrir } = useEssaiPremium();
  // Par défaut : le premier du classement et le mieux classé des autres avec qui il a de vrais désaccords.
  const depart = useMemo(() => {
    if (sujet) {
      let mieux: [string | undefined, string | undefined] = [undefined, undefined], max = 0;
      classes.forEach((x, i) => classes.slice(i + 1).forEach((y) => {
        const { contre, accord } = comparer(questions, x, y, reponses, importantes), n = contre.length * 10 + accord.length;
        if (contre.length && n > max) { max = n; mieux = [x.candidat.id, y.candidat.id]; }
      }));
      return mieux;
    }
    const tete = classes.find((r) => r.fiable) ?? classes[0], autres = classes.filter((r) => r !== tete);
    const face = autres.find((r) => comparer(questions, tete, r, reponses, importantes).contre.length >= 3) ?? autres[0];
    return [tete?.candidat.id, face?.candidat.id];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [ids, setIds] = useState(depart), [cote, setCote] = useState<0 | 1 | null>(null);
  const a = classes.find((r) => r.candidat.id === ids[0]), b = classes.find((r) => r.candidat.id === ids[1]);
  if (!a || !b || loading) return null;
  const { contre, accord, seul } = comparer(questions, a, b, reponses, importantes);
  const total = contre.length + accord.length + seul.length;
  const montrees = isPremium ? contre : contre.slice(0, GRATUITES);
  const cachees = total - montrees.length;
  const choisir = (id: string) => { if (cote === null) return; setIds(cote ? [ids[0], id] : [id, ids[1]]); setCote(null); void mesurerAction("face_a_face_choix"); };
  const portrait = (k: 0 | 1) => {
    const c = (k ? b : a).candidat, src = vignetteWikimedia(c.photo, 165), actif = cote === k;
    return (
      <button type="button" aria-expanded={actif} aria-label={`${c.nom}. Changer ${k ? "le second" : "le premier"} candidat`} onClick={() => setCote(actif ? null : k)}
        className={`group relative block min-w-0 flex-1 overflow-hidden rounded-3xl bg-muted outline-offset-4 transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-foreground ${actif ? "ring-4 ring-[var(--sujet)]" : ""}`}>
        <span className="flex aspect-[4/5] max-h-[330px] w-full items-center justify-center font-staatliches text-[56px] text-muted-foreground">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {src ? <img key={src} src={src} alt="" decoding="async" loading="lazy" style={{ objectPosition: cadragePortrait(c.photo) ?? "50% 15%" }} className="h-full w-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-105" /> : c.nom.split(/[ -]/).map((m) => m[0]).slice(0, 2).join("")}
        </span>
        <span className="absolute inset-x-0 bottom-0 flex flex-col items-center bg-gradient-to-t from-black/85 via-black/55 to-transparent px-2 pb-3 pt-12 text-white">
          <span className="font-staatliches text-[24px] uppercase leading-[0.95] sm:text-[30px]">{nomSeul(c.nom)}</span>
          <span className="mt-1.5 rounded-full bg-white px-3 py-1 text-[13px] font-black text-black">Changer</span>
        </span>
      </button>
    );
  };
  const visages = cote !== null && (
    <div className="mt-3 rounded-3xl bg-muted p-3">
      <div className="flex items-center justify-between gap-2 pl-1"><p className="text-[15px] font-black text-foreground">Touchez un visage</p><button type="button" aria-label="Refermer" onClick={() => setCote(null)} className="flex h-11 w-11 items-center justify-center rounded-full text-foreground"><X size={20} /></button></div>
      <ul className="grid grid-cols-4 gap-1 min-[400px]:grid-cols-5 sm:grid-cols-7">
        {classes.filter((r) => r.candidat.id !== ids[cote ? 0 : 1]).map((r) => { const la = r.candidat.id === ids[cote]; return (
          <li key={r.candidat.id}><button type="button" aria-pressed={la} aria-label={r.candidat.nom} onClick={() => choisir(r.candidat.id)} className="flex w-full flex-col items-center gap-1.5 rounded-2xl px-0.5 py-2 hover:bg-card">
            <span className={`rounded-full ring-offset-2 ring-offset-muted ${la ? "ring-4 ring-[var(--sujet)]" : ""}`}><Tete c={r.candidat} taille={58} /></span>
            <span className="-mx-1 whitespace-nowrap text-center text-[12px] font-semibold leading-tight tracking-tight text-foreground">{nomSeul(r.candidat.nom)}</span></button></li>); })}
      </ul>
    </div>
  );
  const position = (c: Resultat["candidat"], x?: PositionQuiz) => (
    <div className={`rounded-2xl border-2 p-3.5 ${x ? avis(x.p).carte : "border-dashed border-border"}`}>
      <div className="flex items-center gap-2.5">
        <span className={`rounded-full ring-[3px] ${x ? avis(x.p).anneau : "opacity-60 ring-border grayscale"}`}><Tete c={c} taille={52} /></span>
        <span className="sr-only">{c.nom} : </span>
        {x ? <Avis p={x.p} /> : <span className="text-[14px] leading-snug text-muted-foreground">Aucune position publique trouvée</span>}
      </div>
      {x && <>
        <p className="mt-2.5 text-[15px] leading-relaxed text-foreground">{sansNote(x.e) || `« ${x.x} »`}</p>
        <a href={x.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] items-center gap-1 text-[13px] font-bold text-foreground underline underline-offset-4">{TYPE[x.t]} <ExternalLink size={12} /></a>
      </>}
    </div>
  );
  const parts = ([[contre.length, contre.length > 1 ? "désaccords" : "désaccord", CONTRE], [accord.length, accord.length > 1 ? "points communs" : "point commun", POUR], [seul.length, "où un seul parle", "bg-muted text-foreground"]] as [number, string, string][]).filter((x) => x[0]);
  const bloc = (titre: string, L: Ligne[]) => L.length > 0 && (
    <section className="mt-5">
      <h3 className="font-staatliches text-[26px] uppercase leading-none text-foreground">{titre}</h3>
      <ul className="mt-2 divide-y divide-border">
        {L.map((l) => (
          <li key={l.q.num} className="py-4 first:pt-1">
            <div className="text-[18px] font-black leading-snug text-foreground">{l.q.affirmation}</div>
            {reponses[l.q.num] != null && <div className="mt-2 flex items-center gap-2 text-[14px] font-bold text-foreground">Vous <Avis p={reponses[l.q.num]} /></div>}
            <div className="mt-2 grid gap-2 sm:grid-cols-2">{position(a.candidat, l.a)}{position(b.candidat, l.b)}</div>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <section className="mx-auto mt-8 max-w-2xl scroll-mt-32 rounded-3xl border border-border bg-card p-5 shadow-sm md:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-staatliches text-[40px] uppercase leading-[0.95] tracking-tight text-foreground">Face-à-face</h2>
        <PastillePremium className="mt-1 shrink-0" />
      </div>
      <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{sujet ? <>Touchez un visage pour changer de candidat. Chaque position a sa source.</> : <>Touchez un visage pour changer de candidat et voyez ce qui les sépare vraiment, sources à l&apos;appui.</>}</p>
      <div className="relative mt-4 flex gap-2.5">{portrait(0)}{portrait(1)}<span aria-hidden className="pointer-events-none absolute left-1/2 top-[38%] flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 -rotate-6 items-center justify-center rounded-full bg-[#e01020] font-staatliches text-[28px] leading-none text-white ring-4 ring-card">VS</span></div>
      {visages}
      <ul className="mt-4 flex gap-1.5">{parts.map(([n, t, f]) => <li key={t} style={{ flexGrow: n }} className={`min-w-0 basis-0 rounded-2xl px-2 py-2.5 text-center min-[360px]:min-w-[92px] ${f}`}><span className="block font-staatliches text-[30px] leading-none">{n}</span><span className="mt-0.5 block text-[13px] font-bold leading-tight">{t}</span></li>)}</ul>
      {bloc("Là où ils s'opposent", montrees)}
      {isPremium && bloc("Là où ils sont d'accord", accord)}
      {isPremium && bloc("Un seul s'est prononcé", seul)}
      {!isPremium && cachees > 0 && (
        <button onClick={() => ouvrir(sujet ? "face_a_face_enjeu" : "face_a_face")} className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 to-yellow-500 px-4 text-center text-[15px] font-black text-amber-950 transition hover:brightness-105">
          <Lock size={16} className="shrink-0" /> Voir tout le face-à-face
        </button>
      )}
      {!isPremium && cachees > 0 && <p className="mt-2 text-center text-[13px] text-muted-foreground">7 jours gratuits avec carte, puis 3,99 € par mois, sans engagement.</p>}
    </section>
  );
}
