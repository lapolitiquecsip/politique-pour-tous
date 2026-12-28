"use client";

import { useMemo, useState } from "react";
import { ExternalLink, Lock } from "lucide-react";
import { libelle, type PositionQuiz, type QuestionQuiz, type Reponse, type Resultat } from "@/lib/quiz";
import { usePremium } from "@/lib/hooks/usePremium";
import { PastillePremium, useEssaiPremium } from "@/components/premium/useEssaiPremium";
import { mesurerAction } from "@/lib/mesure";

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
  const [ids, setIds] = useState(depart);
  const a = classes.find((r) => r.candidat.id === ids[0]), b = classes.find((r) => r.candidat.id === ids[1]);
  if (!a || !b || loading) return null;
  const { contre, accord, seul } = comparer(questions, a, b, reponses, importantes);
  const total = contre.length + accord.length + seul.length;
  const montrees = isPremium ? contre : contre.slice(0, GRATUITES);
  const cachees = total - montrees.length;
  const choix = (k: 0 | 1) => (
    <label className="min-w-0 sm:flex-1">
      <span className="sr-only">{k ? "Second candidat" : "Premier candidat"}</span>
      <select value={ids[k]} onChange={(x) => { setIds(k ? [ids[0], x.target.value] : [x.target.value, ids[1]]); void mesurerAction("face_a_face_choix"); }}
        className="min-h-[48px] w-full truncate rounded-xl border border-border bg-background px-3 text-[16px] font-bold text-foreground">
        {classes.filter((r) => r.candidat.id !== ids[k ? 0 : 1]).map((r) => <option key={r.candidat.id} value={r.candidat.id}>{r.candidat.nom}</option>)}
      </select>
    </label>
  );
  const position = (nom: string, x?: PositionQuiz) => (
    <div className="rounded-2xl bg-muted p-3">
      <div className="text-[13px] font-black text-foreground">{nom}</div>
      {x ? (
        <>
          <div className="mt-0.5 text-[13px] font-bold text-foreground">{libelle(x.p)}</div>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{sansNote(x.e) || `« ${x.x} »`}</p>
          <a href={x.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] items-center gap-1 text-[13px] font-bold text-foreground underline">{TYPE[x.t]} <ExternalLink size={11} /></a>
        </>
      ) : <div className="mt-0.5 text-[13px] text-muted-foreground">Aucune position publique trouvée</div>}
    </div>
  );
  const bloc = (titre: string, L: Ligne[]) => L.length > 0 && (
    <section className="mt-5">
      <h3 className="text-[15px] font-black text-foreground">{titre}</h3>
      <ul className="mt-2 divide-y divide-border">
        {L.map((l) => (
          <li key={l.q.num} className="py-4 first:pt-1">
            <div className="text-[15px] font-bold leading-snug text-foreground">{l.q.affirmation}</div>
            {reponses[l.q.num] != null && <div className="mt-1 text-[13px] text-muted-foreground">Vous : <b className="text-foreground">{libelle(reponses[l.q.num])}</b></div>}
            <div className="mt-2 grid gap-2 sm:grid-cols-2">{position(a.candidat.nom, l.a)}{position(b.candidat.nom, l.b)}</div>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <section className="mx-auto mt-8 max-w-2xl scroll-mt-32 rounded-3xl border border-border bg-card p-5 shadow-sm md:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-staatliches text-3xl uppercase leading-[0.95] tracking-tight text-foreground">Face-à-face</h2>
        <PastillePremium className="mt-1 shrink-0" />
      </div>
      <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{sujet ? <>Choisissez deux candidats et comparez-les sur ce sujet, sources à l&apos;appui.</> : <>Choisissez deux candidats et voyez ce qui les sépare vraiment, sources à l&apos;appui.</>}</p>
      <div className="mt-4 flex flex-col items-stretch gap-1.5 text-center sm:flex-row sm:items-center sm:gap-2">{choix(0)}<span className="font-staatliches text-xl leading-none text-muted-foreground">vs</span>{choix(1)}</div>
      <p className="mt-3 text-[14px] text-foreground"><b>{contre.length}</b> {contre.length > 1 ? "désaccords" : "désaccord"}, <b>{accord.length}</b> {accord.length > 1 ? "points communs" : "point commun"}, <b>{seul.length}</b> {seul.length > 1 ? "sujets" : "sujet"} où un seul s&apos;est prononcé.</p>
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
