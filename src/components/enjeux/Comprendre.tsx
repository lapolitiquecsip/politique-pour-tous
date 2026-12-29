"use client";

import { Fragment, useState, type ReactNode } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { mesurerAction } from "@/lib/mesure";
import { fond } from "@/lib/enjeux/couleurs";
import { phrases, relief } from "./Relief";
import type { DossierSujet } from "@/lib/enjeux/dossier";

/**
 * Les briques du dossier « tout comprendre » (29/12/2026). Tout le texte est dans le HTML, même replié (<details>) :
 * lisible sans JavaScript, retrouvé par les moteurs de recherche et par la recherche du navigateur.
 */
export const H2 = "font-staatliches text-[34px] uppercase leading-[0.95] tracking-tight text-foreground md:text-6xl titre-sujet";
export const H3 = "scroll-mt-36 mb-3 mt-10 text-[24px] font-black leading-tight text-foreground";
const LIRE = "text-[17px] leading-[1.7] text-foreground";

export function Source({ d, s }: { d: Pick<DossierSujet, "sources">; s: number }) {
  const x = d.sources[s]; if (!x) return null;
  return <a href={x.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] items-center gap-1 text-[13px] text-muted-foreground underline decoration-muted-foreground/40 underline-offset-4">Source : {x.nom} <ExternalLink size={12} className="shrink-0" /></a>;
}

const plat = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Un texte qu'on a envie de lire : la première phrase en grand, la suite en courts paragraphes. */
export function Lecture({ children: t, mots }: { children: string; mots: DossierSujet["mots"] }) {
  const P = phrases(t), court = P[0].length <= 190 && P.length > 1, reste = court ? P.slice(1) : P, B: string[] = court ? [P[0]] : [];
  for (let i = 0; i < reste.length; i += 2) B.push(reste.slice(i, i + 2).join(" "));
  // Un mot expliqué ne l'est qu'une fois : à son premier passage.
  return <div className="space-y-3">{B.map((b, i) => { const lu = plat(B.slice(0, i).join(" ")); return <Texte key={i} mots={mots.filter((m) => !lu.includes(plat(m.mot.replace(/\s*\(.*\)$/, ""))))} className={court && !i ? "text-[19px] font-bold leading-[1.45] text-foreground" : LIRE}>{b}</Texte>; })}</div>;
}
/** Un texte où les mots compliqués se touchent : la définition s'ouvre juste dessous, sans quitter la lecture. */
export function Texte({ children: t, mots, className = LIRE }: { children: string; mots: DossierSujet["mots"]; className?: string }) {
  const [o, setO] = useState<number | null>(null), p = plat(t);
  // Même longueur avant et après nettoyage des accents, sinon les positions ne correspondent plus : on renonce.
  const vus = p.length !== t.length ? [] : mots.map((m, i) => {
    const cle = plat(m.mot.replace(/\s*\(.*\)$/, "")), de = cle.length < 3 ? -1 : p.search(new RegExp(`(?<![a-z0-9])${cle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?(?![a-z0-9])`));
    return { i, de, a: de + cle.length + (p[de + cle.length] === "s" && /[^a-z0-9]|$/.test(p[de + cle.length + 1] ?? "") ? 1 : 0) };
  }).filter((x) => x.de >= 0).sort((a, b) => a.de - b.de || b.a - a.a).filter((x, k, L) => k === 0 || L.slice(0, k).every((y) => y.a <= x.de || y.de === x.de && y.i === x.i));
  const bouts: ReactNode[] = []; let fin = 0;
  for (const v of vus) {
    if (v.de < fin) continue;
    bouts.push(<Fragment key={v.i}>{relief(t.slice(fin, v.de).replace(/(['’])$/, "$1\u2060"))}<button type="button" aria-expanded={o === v.i} onClick={() => { void mesurerAction("enjeu_mot"); setO(o === v.i ? null : v.i); }} className="inline rounded-sm text-left underline decoration-[var(--sujet)] decoration-dotted decoration-2 underline-offset-[5px]">{t.slice(v.de, v.a)}</button></Fragment>);
    fin = v.a;
  }
  return (
    <div className={className}>
      <p>{bouts}{relief(t.slice(fin))}</p>
      {o !== null && <p role="status" className="my-2 rounded-xl bg-muted px-3.5 py-3 text-[15px] leading-relaxed"><b>{mots[o].mot}</b> : {mots[o].def}</p>}
    </div>
  );
}

export function Volet({ id, titre, ouvert, children, onOuvrir }: { id?: string; titre: string; ouvert?: boolean; children: ReactNode; onOuvrir?: () => void }) {
  return (
    <details id={id} open={ouvert} onToggle={(e) => { if (e.currentTarget.open && !ouvert) onOuvrir?.(); }} className="group scroll-mt-36 border-b border-l-[5px] border-b-border border-l-transparent transition-colors last:border-b-0 open:border-l-[var(--sujet)]">
      <summary className="flex min-h-[60px] cursor-pointer list-none items-center gap-3 px-4 py-3.5 text-[18px] font-bold leading-snug text-foreground group-open:text-[var(--sujet)] [&::-webkit-details-marker]:hidden"><span className="flex-1">{titre}</span><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--sujet)_14%,transparent)] text-[var(--sujet)]"><ChevronDown size={19} className="transition-transform group-open:rotate-180 motion-reduce:transition-none" /></span></summary>
      <div className="px-4 pb-3">{children}</div>
    </details>
  );
}
const Cadre = ({ children, teinte }: { children: ReactNode; teinte?: boolean }) => <div className={`overflow-hidden rounded-3xl border ${teinte ? "border-[color-mix(in_srgb,var(--sujet)_35%,transparent)] bg-[color-mix(in_srgb,var(--sujet)_9%,var(--card))]" : "border-border bg-card"}`}>{children}</div>;

/** Quatre grandes cartes : à faire glisser sur téléphone, côte à côte sur ordinateur. */
export function Essentiel({ d, slug }: { d: DossierSujet; slug: string }) {
  return (
    <section id="essentiel" aria-label="L'essentiel" className="mt-7 scroll-mt-36">
      <h2 className="font-staatliches text-[32px] uppercase leading-none tracking-tight text-foreground md:text-[40px]">L&apos;essentiel en 30 secondes</h2>
      <ul tabIndex={0} aria-label="Quatre points à retenir" className="scrollbar-hide -mx-4 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scroll-padding:0_16px] md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0">{d.essentiel.map((x, i) => (
        <li key={i} className={`flex w-[84%] shrink-0 snap-start flex-col rounded-3xl bg-gradient-to-br p-5 text-white md:w-auto md:p-6 ${fond(slug)}`}>
          <p className="text-[21px] font-bold leading-[1.36] md:text-[22px]">{x.texte}</p>
          <a href={d.sources[x.s]?.url} target="_blank" rel="noopener noreferrer" className="mt-auto inline-flex min-h-[44px] items-end pt-4 text-[13px] text-white underline decoration-white/50 underline-offset-4">Source : {d.sources[x.s]?.nom}</a></li>
      ))}</ul>
    </section>
  );
}

export function Comprendre({ d }: { d: DossierSujet }) {
  const [tout, setTout] = useState(false), n = 3, H = tout ? d.histoire : d.histoire.slice(-n);
  return (
    <>
      <h2 className={H2}>Tout comprendre</h2>
      {d.mots.length > 0 && <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">Un mot souligné en pointillé ? Touchez-le, sa définition s&apos;ouvre juste dessous.</p>}
      {d.enjeux?.length ? <><h3 id="grands-enjeux" className={H3}>Les grands enjeux</h3>
        <ol className="space-y-7">{d.enjeux.map((x, i) => <li key={i} className="grid grid-cols-[42px_1fr] gap-x-2 md:grid-cols-[64px_1fr]"><span aria-hidden className="font-staatliches text-[58px] leading-[0.8] text-[var(--sujet)] md:text-[84px]">{i + 1}</span><div className="min-w-0"><h4 className="mb-2 text-[21px] font-black leading-tight text-foreground">{x.titre}</h4><Lecture mots={d.mots}>{x.texte}</Lecture><Source d={d} s={x.s} /></div></li>)}</ol></> : null}
      {d.fonctionnement.length > 0 && <><h3 id="fonctionnement" className={H3}>Comment ça marche</h3>
        <Cadre>{d.fonctionnement.map((x, i) => <Volet key={i} titre={x.titre} ouvert={i === 0} onOuvrir={() => void mesurerAction("enjeu_comprendre")}><Lecture mots={d.mots}>{x.texte}</Lecture><Source d={d} s={x.s} /></Volet>)}</Cadre></>}
      {d.concret?.length > 0 && <><h3 id="concret" className={H3}>Ce que ça change pour vous</h3>
        <Cadre teinte>{d.concret.map((x, i) => <Volet key={i} titre={x.titre} onOuvrir={() => void mesurerAction("enjeu_concret")}><Lecture mots={d.mots}>{x.texte}</Lecture><Source d={d} s={x.s} /></Volet>)}</Cadre></>}
      {d.acteurs.length > 0 && <><h3 id="acteurs" className={H3}>Qui décide quoi</h3>
        <Cadre>{d.acteurs.map((x, i) => <Volet key={i} titre={x.qui}><Lecture mots={d.mots}>{x.role}</Lecture><Source d={d} s={x.s} /></Volet>)}</Cadre></>}
      {d.causes.length > 0 && <><h3 id="causes" className={H3}>Pourquoi on en est là</h3>
        <Cadre>{d.causes.map((x, i) => <Volet key={i} titre={x.titre}><Lecture mots={d.mots}>{x.texte}</Lecture><Source d={d} s={x.s} /></Volet>)}</Cadre></>}
      {d.histoire.length > 0 && <><h3 id="histoire" className={H3}>Les dates qui ont tout changé</h3>
        {!tout && d.histoire.length > n && <button type="button" onClick={() => setTout(true)} className="mb-4 min-h-[48px] w-full rounded-2xl border border-border bg-card text-[15px] font-bold text-foreground">Remonter jusqu&apos;en {d.histoire[0].annee}</button>}
        <ol className="relative ml-1.5"><i aria-hidden className="absolute bottom-0 left-[-1.5px] top-2 w-[3px] rounded bg-border" /><i aria-hidden className="fil-temps absolute bottom-0 left-[-1.5px] top-2 w-[3px] rounded bg-[var(--sujet)]" />{H.map((x) => (
          <li key={`${x.annee}${x.titre}`} className="relative pb-8 pl-6 last:pb-0"><i aria-hidden className="absolute -left-[8px] top-[9px] h-4 w-4 rounded-full bg-[var(--sujet)] ring-4 ring-background" />
            <div className="font-staatliches text-[44px] leading-[0.85] text-[var(--sujet)]">{x.annee}</div><div className="mt-1.5 text-[19px] font-black leading-snug text-foreground">{x.titre}</div>
            <Texte mots={d.mots} className="mt-1 text-[16.5px] leading-[1.65] text-foreground">{x.texte}</Texte><Source d={d} s={x.s} /></li>
        ))}</ol></>}
    </>
  );
}

export function Ailleurs({ d }: { d: DossierSujet }) {
  if (!d.ailleurs.length && !d.monde?.length) return null;
  return <><h3 id="ailleurs" className={H3}>Comment font les autres pays</h3>
    <Cadre>{[...d.ailleurs, ...(d.monde ?? [])].map((x, i) => <Volet key={i} titre={x.pays}><Lecture mots={d.mots}>{x.texte}</Lecture><Source d={d} s={x.s} /></Volet>)}</Cadre></>;
}

/** Ce qui est déjà fixé pour la suite ; une échéance passée disparaît d'elle-même. */
export function Avenir({ d }: { d: DossierSujet }) {
  const [auj] = useState(() => new Date().toISOString().slice(0, 10)), L = d.avenir.filter((x) => !x.fin || x.fin >= auj);
  if (!L.length) return null;
  return <><h3 id="avenir" className={H3}>Ce qui est déjà prévu</h3>
    <ul className="divide-y divide-border rounded-2xl border border-border bg-card">{L.map((x, i) => <li key={i} suppressHydrationWarning className="p-4"><div className="text-[16px] font-black text-foreground">{x.quand}</div><Texte mots={d.mots} className="mt-1 text-[15.5px] leading-relaxed text-foreground">{x.texte}</Texte><Source d={d} s={x.s} /></li>)}</ul></>;
}

export function Questions({ d, ouverte }: { d: DossierSujet; ouverte: number | null }) {
  return (
    <>
      <h2 className={H2}>Vos questions</h2>
      <div className="mt-4"><Cadre>{d.questions.map((x, i) => <Volet key={`${i}${ouverte === i}`} id={`question-${i + 1}`} titre={x.q} ouvert={ouverte === i} onOuvrir={() => void mesurerAction("enjeu_question")}><Lecture mots={d.mots}>{x.r}</Lecture><Source d={d} s={x.s} /></Volet>)}</Cadre></div>
      {d.mots.length > 0 && <div id="mots" className="scroll-mt-36 mt-6"><Cadre><Volet titre={`Les ${d.mots.length} mots à connaître`}>
        <dl className="divide-y divide-border">{d.mots.map((x, i) => <div key={i} className="py-3"><dt className="text-[16px] font-black text-foreground">{x.mot}</dt><dd className="mt-0.5 text-[15.5px] leading-relaxed text-foreground">{x.def} <a href={d.sources[x.s]?.url} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap py-2 text-[13px] text-muted-foreground underline underline-offset-4">{d.sources[x.s]?.nom}</a></dd></div>)}</dl></Volet></Cadre></div>}
    </>
  );
}

/** Le sommaire complet, fixe à gauche sur ordinateur (sur téléphone, les onglets suffisent). */
export function Sommaire({ d, rubriques, actif, europe }: { europe: boolean; d: DossierSujet; rubriques: string[][]; actif: string }) {
  const [auj] = useState(() => new Date().toISOString().slice(0, 10));
  const sous: Record<string, string[][]> = {
    comprendre: [["grands-enjeux", "Les grands enjeux", d.enjeux?.length ?? 0], ["fonctionnement", "Comment ça marche", d.fonctionnement.length], ["concret", "Ce que ça change pour vous", d.concret?.length ?? 0], ["acteurs", "Qui décide quoi", d.acteurs.length], ["causes", "Pourquoi on en est là", d.causes.length], ["histoire", "Les dates", d.histoire.length]].filter((x) => x[2]) as string[][],
    chiffres: [["europe", "Face à l'Europe"], ...(d.ailleurs.length ? [["ailleurs", "Les autres pays"]] : [])].filter((x) => x[0] !== "europe" || europe), questions: [...(d.mots.length ? [["mots", "Les mots à connaître"]] : []), ...(d.quiz?.length ? [["test", "Testez votre niveau"]] : [])],
    expert: [...(d.savoir?.length ? [["savoir", "Ce qu'on sait vraiment"]] : []), ...(d.reflexes?.length ? [["reflexes", "Les questions à poser"]] : [])], lois: d.avenir.some((x) => !x.fin || x.fin >= auj) ? [["avenir", "Ce qui est déjà prévu"]] : [],
  };
  return (
    <nav aria-label="Sommaire" className="sticky top-24 hidden max-h-[calc(100vh-7rem)] self-start overflow-y-auto pt-16 lg:block">
      <a href="#essentiel" className="flex min-h-[40px] items-center text-[15px] font-bold text-foreground">L&apos;essentiel</a>
      {rubriques.map(([k, t]) => (
        <div key={k} className="mt-1"><a href={`#${k}`} aria-current={actif === k ? "true" : undefined} className={`flex min-h-[40px] items-center border-l-[3px] pl-3 text-[15px] font-bold ${actif === k ? "border-[var(--sujet)] text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>{t}</a>
          {(sous[k] ?? []).map(([a, b]) => <a key={a} href={`#${a}`} className="flex min-h-[32px] items-center border-l-[3px] border-border pl-6 text-[14px] text-muted-foreground hover:text-foreground">{b}</a>)}</div>
      ))}
    </nav>
  );
}
