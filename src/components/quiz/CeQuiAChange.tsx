"use client";

import { useMemo, useState } from "react";
import { Lock } from "lucide-react";
import { usePremium } from "@/lib/hooks/usePremium";
import { PastillePremium, useEssaiPremium } from "@/components/premium/useEssaiPremium";
import { libelle, type CandidatQuiz, type QuestionQuiz } from "@/lib/quiz";

/**
 * « Ce qui a changé » (28/12/2026) : les positions des candidats bougent pendant la campagne. On garde dans le
 * navigateur la photo des positions vues au dernier résultat et on dit ce qui a bougé depuis. Rien n'est envoyé.
 */
const CLE = "lpcs.quiz-positions.v1";
type Photo = { le: string; pos: Record<string, Record<number, number>> };
const photo = (C: CandidatQuiz[]): Photo => ({ le: new Date().toISOString(), pos: Object.fromEntries(C.map((c) => [c.id, Object.fromEntries(c.positions.map((p) => [p.q, p.p]))])) });
const ecrire = (p: Photo) => { try { localStorage.setItem(CLE, JSON.stringify(p)); } catch { /* navigation privée */ } };

export default function CeQuiAChange({ candidats, questions }: { candidats: CandidatQuiz[]; questions: QuestionQuiz[] }) {
  const { isPremium, loading } = usePremium(), { ouvrir } = useEssaiPremium();
  const [avant, setAvant] = useState<Photo | null>(() => {
    try { const p = JSON.parse(localStorage.getItem(CLE) || "null"); if (p?.pos && p.le) return p; } catch { /* photo illisible : on en refait une */ }
    ecrire(photo(candidats)); return null;
  });
  const L = useMemo(() => !avant ? [] : candidats.flatMap((c) => c.positions.flatMap((p) => {
    const q = questions.find((x) => x.num === p.q), v = avant.pos[c.id]?.[p.q];
    return !q || v === p.p ? [] : [{ c, q, p, v }];
  })), [avant, candidats, questions]);
  if (!avant || loading || !L.length) return null;
  const vus = isPremium ? L : L.slice(0, 1);
  return (
    <section className="mx-auto mt-8 max-w-2xl rounded-3xl border border-border bg-card p-5 md:p-6">
      <div className="flex items-start justify-between gap-3"><h2 className="font-staatliches text-3xl uppercase leading-[0.95] tracking-tight text-foreground">Ce qui a changé</h2><PastillePremium className="mt-1 shrink-0" /></div>
      <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{L.length} position{L.length > 1 ? "s ont" : " a"} bougé depuis le {new Date(avant.le).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}. Votre résultat en tient déjà compte.</p>
      <ul className="mt-2 divide-y divide-border">
        {vus.map(({ c, q, p, v }) => <li key={`${c.id}${q.num}`} className="py-3 text-[14px] leading-relaxed text-foreground"><b>{c.nom}</b>, « {q.affirmation} » : {v == null ? <>position désormais connue, <b>{libelle(p.p).toLowerCase()}</b></> : <>de {libelle(v).toLowerCase()} à <b>{libelle(p.p).toLowerCase()}</b></>}. <a href={p.url} target="_blank" rel="noopener noreferrer" className="font-bold underline">Source</a></li>)}
      </ul>
      {!isPremium && L.length > 1 ? <button type="button" onClick={() => ouvrir("ce_qui_a_change")} className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 to-yellow-500 px-4 text-[15px] font-black text-amber-950"><Lock size={15} /> Voir les {L.length - 1} autres</button>
        : <button type="button" onClick={() => { ecrire(photo(candidats)); setAvant(null); }} className="mt-2 min-h-[44px] rounded-xl border border-border px-4 text-[14px] font-bold text-foreground">J&apos;ai vu</button>}
    </section>
  );
}
