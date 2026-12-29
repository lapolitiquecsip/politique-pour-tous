"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { mesurerAction } from "@/lib/mesure";
import type { DossierSujet, IdeeRecue } from "@/lib/enjeux/dossier";
import { H2, H3, Lecture, Source, Texte, Volet } from "./Comprendre";

/**
 * Le niveau avancé d'un sujet (29/12/2026) : idées reçues vérifiées, mécanismes de spécialiste, état des connaissances,
 * questions à poser à tout candidat, puis un test. Les réponses au test restent dans la page : rien n'est envoyé.
 */
const VERDICTS: Record<IdeeRecue["verdict"], [string, string]> = {
  faux: ["Faux", "bg-red-700"], trompeur: ["Trompeur", "bg-orange-700"], incomplet: ["Incomplet", "bg-indigo-700"], vrai: ["Vrai", "bg-green-700"],
};

export function VraiFaux({ d }: { d: DossierSujet }) {
  const [tout, setTout] = useState(false), L = d.idees ?? [], n = 3;
  return (
    <>
      <h2 className={H2}>Vrai ou faux&nbsp;?</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">Ce qu&apos;on entend partout sur ce sujet, vérifié à la source. Avec le piège à repérer, pour ne plus se faire avoir.</p>
      <ul className="mt-4 grid gap-4">{L.map((x, i) => {
        const [nom, fond] = VERDICTS[x.verdict];
        return (
          <li key={i} className={`overflow-hidden rounded-3xl border border-border bg-card ${!tout && i >= n ? "hidden" : ""}`}>
            <div className="p-5 pb-3">
              <span className={`inline-block rounded-lg px-2.5 pb-1 pt-1.5 font-staatliches text-[22px] uppercase leading-none text-white ${fond}`}>{nom}</span>
              <h3 className="mt-3 text-[20px] font-black leading-tight text-foreground">«&nbsp;{x.dit}&nbsp;»</h3>
              <Texte mots={d.mots} className="mt-2.5 text-[16px] leading-[1.65] text-foreground">{x.reponse}</Texte>
              <Source d={d} s={x.s} />
            </div>
            <p className="border-t border-border bg-muted px-5 py-4 text-[15px] leading-relaxed text-foreground"><b>{x.verdict === "vrai" ? "À retenir" : "Le piège"}&nbsp;:</b> {x.piege}</p>
          </li>
        );
      })}</ul>
      {!tout && L.length > n && <button type="button" onClick={() => { void mesurerAction("enjeu_vrai_faux"); setTout(true); }} className="mt-3 flex min-h-[50px] w-full items-center justify-center rounded-2xl border border-border bg-card text-[15px] font-bold text-foreground">Voir les {L.length - n} autres idées vérifiées</button>}
    </>
  );
}

const ETATS = [["etabli", "Ce qui est établi", "border-green-600"], ["debattu", "Ce qui fait débat entre spécialistes", "border-orange-500"], ["inconnu", "Ce qu'on ne sait pas", "border-indigo-500"]] as const;

export function Expert({ d }: { d: DossierSujet }) {
  const savoir = d.savoir ?? [], reflexes = d.reflexes ?? [];
  return (
    <>
      <h2 className={H2}>Niveau expert</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">Ce que les spécialistes regardent, et que les slogans oublient.</p>
      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-card">{(d.expert ?? []).map((x, i) => <Volet key={i} titre={x.titre} ouvert={i === 0} onOuvrir={() => void mesurerAction("enjeu_expert")}><Lecture mots={d.mots}>{x.texte}</Lecture><Source d={d} s={x.s} /></Volet>)}</div>
      {savoir.length > 0 && <><h3 id="savoir" className={H3}>Ce qu&apos;on sait vraiment</h3>
        <div className="space-y-6">{ETATS.map(([k, titre, trait]) => { const L = savoir.filter((x) => x.statut === k); return L.length > 0 && (
          <div key={k}><h4 className="text-[17px] font-black text-foreground">{titre}</h4>
            <ul className="mt-2 space-y-3">{L.map((x, i) => <li key={i} className={`border-l-4 pl-4 ${trait}`}><Texte mots={d.mots} className="text-[15.5px] leading-relaxed text-foreground">{x.texte}</Texte><Source d={d} s={x.s} /></li>)}</ul></div>); })}</div></>}
      {reflexes.length > 0 && <><h3 id="reflexes" className={H3}>Les questions à poser à n&apos;importe quel candidat</h3>
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card">{reflexes.map((x, i) => <li key={i} className="p-4"><p className="text-[17px] font-black leading-snug text-foreground">{x.q}</p><Texte mots={d.mots} className="mt-1.5 text-[15.5px] leading-relaxed text-foreground">{x.pourquoi}</Texte><Source d={d} s={x.s} /></li>)}</ul></>}
    </>
  );
}

const niveau = (p: number) => (p >= 0.9 ? ["Niveau expert", "Vous pouvez débattre de ce sujet avec n'importe qui."] : p >= 0.6 ? ["Niveau avancé", "Vous repérez déjà la plupart des raccourcis."] : ["Bonne base", "Relisez « Vrai ou faux » et « Niveau expert », puis retentez."]);

export function TestNiveau({ d, sujet }: { d: DossierSujet; sujet: string }) {
  const Q = d.quiz ?? [], [i, setI] = useState(0), [choix, setChoix] = useState<number | null>(null), [juste, setJuste] = useState(0);
  if (!Q.length) return null;
  const x = Q[i], [nom, mot] = niveau(juste / Q.length), bouton = "mt-4 flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-white px-5 text-[16px] font-black text-indigo-900";
  return (
    <div id="test" className="scroll-mt-36 mt-12 rounded-3xl bg-gradient-to-br from-indigo-700 to-violet-900 p-5 text-white md:p-7">
      <h3 className="font-staatliches text-[32px] uppercase leading-none md:text-[40px]">Testez votre niveau</h3>
      {!x ? (
        <div role="status"><p className="mt-5 font-staatliches text-[64px] leading-none">{juste} / {Q.length}</p><p className="mt-2 text-[20px] font-black">{nom}</p><p className="mt-1 text-[16px] leading-relaxed">{mot}</p>
          <button type="button" className={bouton} onClick={() => { setI(0); setJuste(0); setChoix(null); }}>Recommencer</button></div>
      ) : (
        <>
          <p className="mt-1.5 text-[14px]">{sujet}, question {i + 1} sur {Q.length}. Vos réponses ne sont pas enregistrées.</p>
          <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/25"><i className="block h-full rounded-full bg-white transition-[width] duration-300" style={{ width: `${((i + (choix === null ? 0 : 1)) / Q.length) * 100}%` }} /></div>
          <p className="mt-5 text-[19px] font-black leading-snug">{x.q}</p>
          <div className="mt-3 grid gap-2.5">{x.choix.map((c, k) => {
            const fini = choix !== null, bon = k === x.bonne;
            return <button key={k} type="button" disabled={fini} onClick={() => { if (!i) void mesurerAction("enjeu_test"); setChoix(k); if (bon) setJuste(juste + 1); }} className={`flex min-h-[52px] items-center gap-3 rounded-2xl border-2 px-4 py-2.5 text-left text-[16px] font-bold leading-snug ${fini && bon ? "border-green-300 bg-green-700" : fini && k === choix ? "border-red-300 bg-red-700" : fini ? "border-white/20 opacity-60" : "border-white/45 hover:bg-white/15"}`}><span className="flex-1">{c}</span>{fini && bon && <Check size={20} aria-label="Bonne réponse" className="shrink-0" />}{fini && !bon && k === choix && <X size={20} aria-label="Votre réponse, fausse" className="shrink-0" />}</button>;
          })}</div>
          {choix !== null && <div role="status" className="mt-4 text-[16px] leading-relaxed"><p><b>{choix === x.bonne ? "Exact." : "Raté."}</b> {x.explication}</p>
            {d.sources[x.s] && <a href={d.sources[x.s].url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] items-center text-[13px] underline underline-offset-4">Source : {d.sources[x.s].nom}</a>}
            <button type="button" className={bouton} onClick={() => { setI(i + 1); setChoix(null); }}>{i + 1 < Q.length ? "Question suivante" : "Voir mon niveau"}</button></div>}
        </>
      )}
    </div>
  );
}
