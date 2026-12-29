"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, ChevronDown, Share2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { mesurerAction } from "@/lib/mesure";
import { calculer } from "@/lib/quiz";
import { DOMAINES, GROUPES, domaineDe } from "@/lib/enjeux/domaines";
import { COLONNES, evolution, valeur, type Chiffre } from "@/lib/enjeux/chiffres";
import { fond, teintes } from "@/lib/enjeux/couleurs";
import type { ArgumentsDebat, DossierSujet } from "@/lib/enjeux/dossier";
import type { Debat, LoiCourte, ParCandidat } from "@/lib/enjeux/donnees";
import FaceAFace from "@/components/quiz/FaceAFace";
import CarteChiffre from "./CarteChiffre";
import { Ailleurs, Avenir, Comprendre, Essentiel, H2, Questions, Sommaire } from "./Comprendre";
import DebatSujet from "./DebatSujet";
import Europe from "./Europe";
import { Expert, TestNiveau, VraiFaux } from "./Expert";
import IconeSujet from "./IconeSujet";
import PremiumSujet from "./PremiumSujet";
import PropositionsSujet from "./PropositionsSujet";
import { collee, Objet, unite } from "./TuileSujet";

/**
 * Une page par sujet (28/12/2026) : les chiffres officiels, puis ce que disent les candidats, puis les lois votées.
 * Depuis le 29/12/2026, elle s'ouvre par le dossier « tout comprendre » (fonctionnement, histoire, causes, questions).
 * Tout est dans le HTML construit ; les chiffres sont relus à l'ouverture pour ne jamais avoir un jour de retard.
 */
const jour = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");

export default function PageEnjeu({ slug, initiaux, debat, propositions, lois, dossier, maj, args }: { dossier: DossierSujet | null; maj: string | null; args: Record<number, ArgumentsDebat>; slug: string; initiaux: Chiffre[]; debat: Debat; propositions: ParCandidat[]; lois: LoiCourte[] }) {
  const d = domaineDe(slug)!, router = useRouter();
  const [chiffres, setChiffres] = useState(initiaux), [actif, setActif] = useState(dossier ? "comprendre" : "chiffres"), [ouverte, setOuverte] = useState<number | null>(null), [tous, setTous] = useState(false), [toutes, setToutes] = useState(false), [copie, setCopie] = useState(false);
  useEffect(() => {
    let vivant = true;
    supabase.from("indicators").select(COLONNES).in("code", initiaux.map((c) => c.code)).then(({ data }) => {
      if (!vivant || !data?.length) return;
      const M = new Map((data as unknown as Chiffre[]).map((c) => [c.code, c]));
      setChiffres(initiaux.map((c) => M.get(c.code) ?? c));
    });
    return () => { vivant = false; };
  }, [initiaux]);
  const M = useMemo(() => new Map(chiffres.map((c) => [c.code, c])), [chiffres]);
  const liste = d.codes.map((k) => M.get(k)).filter((c): c is Chiffre => !!c);
  const questions = debat.questions.filter((q) => debat.candidats.some((c) => c.positions.some((p) => p.q === q.num)));
  const classes = useMemo(() => calculer(debat.questions, debat.candidats, {}, new Set()), [debat]);
  const opposition = questions.some((q) => { const P = debat.candidats.flatMap((c) => c.positions.filter((p) => p.q === q.num)); return P.some((p) => p.p > 0) && P.some((p) => p.p < 0); });
  const rubriques = [...(dossier ? [["comprendre", "Comprendre"]] : []), ["chiffres", "Chiffres"], ...(dossier?.idees?.length ? [["vrai-faux", "Vrai ou faux"]] : []), ...(questions.length || propositions.length ? [["candidats", "Débats"]] : []), ...(dossier?.expert?.length ? [["expert", "Expert"]] : []), ...(dossier ? [["questions", "Questions"]] : []), ...(lois.length ? [["lois", "Lois"]] : [])];
  const cles = rubriques.map((r) => r[0]).join();
  useEffect(() => {
    const suivre = () => { let a = cles.split(",")[0]; for (const k of cles.split(",")) { const e = document.getElementById(k); if (e && e.getBoundingClientRect().top < 200) a = k; } setActif(a); };
    suivre(); window.addEventListener("scroll", suivre, { passive: true });
    return () => window.removeEventListener("scroll", suivre);
  }, [cles]);
  // « Ce que disent les chiffres » mène à une carte qui peut être repliée sous « Voir tous les chiffres ».
  useEffect(() => {
    const aller = () => { const k = window.location.hash.slice(1), n = /^question-(\d+)$/.exec(k); if (n) { setOuverte(Number(n[1]) - 1); for (const t of [80, 700]) setTimeout(() => document.getElementById(k)?.scrollIntoView({ block: "start", behavior: "instant" }), t); } if (d.codes.includes(k)) { setTous(true); setTimeout(() => document.getElementById(k)?.scrollIntoView({ block: "start" }), 60); } };
    aller(); window.addEventListener("hashchange", aller); return () => window.removeEventListener("hashchange", aller);
  }, [d.codes]);
  // Sur téléphone, la barre des rubriques défile : celle qu'on lit reste visible.
  useEffect(() => { const e = document.getElementById(`onglet-${actif}`), b = e?.parentElement; if (e && b) b.scrollTo({ left: e.offsetLeft - (b.clientWidth - e.offsetWidth) / 2, behavior: "smooth" }); }, [actif]);
  const partager = async () => {
    void mesurerAction("enjeu_partage");
    const url = `${window.location.origin}/presidentielles-2027/enjeux/${slug}/?via=partage`;
    try { if (navigator.share) await navigator.share({ title: `${d.nom} : tout comprendre`, url }); else { await navigator.clipboard.writeText(url); setCopie(true); setTimeout(() => setCopie(false), 2500); } } catch { /* partage refermé */ }
  };
  const i = DOMAINES.indexOf(d), avant = DOMAINES[(i - 1 + DOMAINES.length) % DOMAINES.length], apres = DOMAINES[(i + 1) % DOMAINES.length];
  const VUS = dossier ? 3 : 6, montres = tous ? liste : liste.slice(0, VUS);
  const tete = liste[0], bouge = tete && evolution(tete), europe = liste.filter((c) => (c.ue?.pays.length ?? 0) > 3);
  const page = (
    <div className={`mx-auto w-full max-w-3xl px-4 pb-20 pt-4 md:pt-10 ${dossier ? "lg:mx-0" : ""}`}>
      <Link href="/presidentielles-2027/enjeux/" className="inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-bold text-muted-foreground"><ArrowLeft size={16} /> Tous les sujets</Link>
      <header className="mt-1">
        <div className={`relative isolate flex min-h-[330px] flex-col overflow-hidden rounded-3xl bg-gradient-to-br p-5 text-white shadow-lg md:min-h-[380px] md:p-8 ${fond(slug)}`}>
          <div className="flex items-start justify-between gap-3">
            <h1 className="font-staatliches min-w-0 text-[43px] uppercase leading-[0.88] min-[390px]:text-[50px] tracking-tight md:text-[88px]">{d.nom}</h1>
            <button type="button" onClick={partager} aria-label="Partager cette page" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur"><Share2 size={18} /></button>
          </div>
          <p className="mt-2 max-w-[34ch] text-[18px] font-semibold leading-snug md:text-[21px]">{collee(d.accroche)}</p>
          <Objet slug={slug} vite className="ha-float absolute -bottom-2 -right-2 -z-10 h-[164px] w-[164px] min-[390px]:h-[190px] min-[390px]:w-[190px] md:bottom-1 md:right-3 md:h-[280px] md:w-[280px]" />
          {tete && <a href={`#${tete.code}`} className="mt-auto block max-w-[52%] pt-6"><span className="flex flex-wrap items-baseline gap-x-1.5"><span className={`font-staatliches leading-[0.85] tabular-nums ${valeur(tete, tete.value).n.length > 5 ? "text-[50px] md:text-[84px]" : "text-[68px] md:text-[104px]"}`}>{valeur(tete, tete.value).n}</span><span className="text-[19px] font-extrabold md:text-[24px]">{unite(tete, valeur(tete, tete.value).u)}</span></span>
            <span className="mt-1.5 block text-[14px] font-semibold leading-snug md:text-[16px]">{collee(`${tete.label}${bouge ? `, ${bouge.texte.replace(/ \(.*\)$/, "")}` : ""}`)}</span></a>}
        </div>
        {copie && <p role="status" className="mt-1 text-right text-[13px] font-bold text-foreground">Lien copié</p>}
        <label className="relative mt-3 block">
          <span className="sr-only">Changer de sujet</span>
          <select value={slug} onChange={(e) => router.push(`/presidentielles-2027/enjeux/${e.target.value}/`)} className="min-h-[50px] w-full appearance-none rounded-2xl border border-border bg-card pl-4 pr-10 text-[16px] font-bold text-foreground">
            {GROUPES.map((g) => <optgroup key={g} label={g}>{DOMAINES.filter((x) => x.groupe === g).map((x) => <option key={x.slug} value={x.slug}>{x.nom}</option>)}</optgroup>)}
          </select>
          <ChevronDown size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-foreground" />
        </label>
      </header>

      {dossier && <Essentiel d={dossier} slug={slug} />}
      {rubriques.length > 1 && (
        <nav aria-label="Dans cette page" className={`sticky top-16 z-20 -mx-4 mt-4 border-b border-border bg-background/95 px-4 backdrop-blur ${dossier ? "lg:hidden" : ""}`}>
          <div className="scrollbar-hide relative -mx-4 flex overflow-x-auto px-4">{rubriques.map(([k, t]) => <a key={k} id={`onglet-${k}`} href={`#${k}`} aria-current={actif === k ? "true" : undefined} className={`flex min-h-[48px] flex-auto items-center justify-center whitespace-nowrap border-b-[3px] px-2 text-center text-[14px] min-[400px]:text-[15px] font-bold ${actif === k ? "border-[var(--sujet)] text-foreground" : "border-transparent text-muted-foreground"}`}>{t}</a>)}</div>
          <i aria-hidden className="barre-lecture absolute inset-x-0 -bottom-px block h-[3px] bg-[var(--sujet)] opacity-60" />
        </nav>
      )}

      {dossier && <section id="comprendre" className="scroll-mt-32 pt-7"><Comprendre d={dossier} /></section>}

      <section id="chiffres" className={`scroll-mt-32 ${dossier ? "pt-14" : "pt-7"}`}>
        <h2 className={H2}>Les vrais chiffres</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">Uniquement des sources officielles, datées et vérifiables. Touchez un chiffre pour voir son évolution et la comparaison avec nos voisins.</p>
        <ul className="mt-4 grid gap-3">{montres.map((c, k) => <CarteChiffre key={c.code} c={c} ouvert={k === 0} />)}</ul>
        {!tous && liste.length > VUS && <button type="button" onClick={() => setTous(true)} className="mt-3 flex min-h-[50px] w-full items-center justify-center rounded-2xl border border-border bg-card text-[15px] font-bold text-foreground">Voir les {liste.length - VUS} autres chiffres</button>}
        {europe.length > 0 && <Europe key={slug} L={europe} />}
        {dossier && <Ailleurs d={dossier} />}
      </section>

      {dossier?.idees?.length ? <section id="vrai-faux" className="scroll-mt-32 pt-14"><VraiFaux d={dossier} /></section> : null}

      {(questions.length > 0 || propositions.length > 0) && (
        <section id="candidats" className="scroll-mt-32 pt-12">
          <h2 className={H2}>{dossier ? "Le débat" : "Ce que disent les candidats"}</h2>
          {questions.length > 0 && <>
            <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">Pour chaque idée : les chiffres, les arguments des deux côtés et la position des candidats. À vous de juger. Un candidat absent n&apos;a pas pris de position publique que nous ayons pu vérifier.</p>
            <ul className="mt-4 grid gap-4">{(toutes ? questions : questions.slice(0, 2)).map((q, k) => <DebatSujet key={q.num} args={args[q.num]} deplie={k === 0} q={q} candidats={debat.candidats} chiffres={M} dansLaPage={d.codes} />)}</ul>
            {!toutes && questions.length > 2 && <button type="button" onClick={() => setToutes(true)} className="mt-3 flex min-h-[50px] w-full items-center justify-center rounded-2xl border border-border bg-card text-[15px] font-bold text-foreground">Voir {questions.length > 3 ? `les ${questions.length - 2} autres débats` : "l'autre débat"}</button>}
          </>}
          {propositions.length > 0 && <><h3 className="mb-3 mt-9 text-[20px] font-black leading-tight text-foreground">Dans leurs programmes</h3><PropositionsSujet candidats={propositions} sujet={d.nom} /></>}
          {opposition && classes.length > 1 && <div id="face-a-face" className="scroll-mt-32"><FaceAFace key={slug} questions={debat.questions} classes={classes} reponses={{}} importantes={[]} sujet={d.nom} /></div>}
        </section>
      )}

      {dossier?.expert?.length ? <section id="expert" className="scroll-mt-32 pt-14"><Expert d={dossier} /></section> : null}

      {dossier && dossier.questions.length > 0 && <section id="questions" className="scroll-mt-32 pt-14"><Questions d={dossier} ouverte={ouverte} /><TestNiveau d={dossier} sujet={d.nom} /></section>}

      {lois.length > 0 && (
        <section id="lois" className="scroll-mt-32 pt-12">
          <h2 className={H2}>Ce qui a été voté</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">Les dernières lois entrées en vigueur sur ce sujet, expliquées simplement.</p>
          <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card">
            {lois.map((l) => <li key={l.id}><Link href={`/lois/texte/${l.id}/`} onClick={() => void mesurerAction("enjeu_loi")} className="flex min-h-[64px] items-center gap-3 p-4"><span className="min-w-0 flex-1"><span className="block text-[16px] font-bold leading-snug text-foreground">{l.titre}</span><span className="mt-0.5 block text-[13px] text-muted-foreground">{jour(l.date)}</span></span><ArrowRight size={18} className="shrink-0 text-muted-foreground" /></Link></li>)}
          </ul>
          <Link href={`/lois/?theme=${d.lois.categories[0]}`} className="mt-2 inline-flex min-h-[46px] items-center gap-1.5 text-[15px] font-bold text-foreground underline underline-offset-4">Voir toutes les lois <ArrowRight size={16} /></Link>
          {dossier && <Avenir d={dossier} />}
        </section>
      )}

      <PremiumSujet sujet={d.nom} faceAFace={opposition && classes.length > 1} />

      <Link href="/presidentielles-2027/quiz/" className="mt-6 flex min-h-[60px] items-center justify-between gap-3 rounded-2xl bg-primary px-5 py-3 text-[16px] font-bold leading-snug text-primary-foreground">Et vous, de quel candidat êtes-vous le plus proche&nbsp;? <ArrowRight size={18} className="shrink-0" /></Link>
      <nav aria-label="Autres sujets" className="mt-4 grid grid-cols-2 gap-3">
        {[[avant, "Sujet précédent"], [apres, "Sujet suivant"]].map(([x, t]) => { const y = x as typeof d; return <Link key={t as string} href={`/presidentielles-2027/enjeux/${y.slug}/`} className="rounded-2xl border border-border bg-card p-4"><span className="block text-[13px] text-muted-foreground">{t as string}</span><span className="mt-1 flex items-center gap-2 text-[15px] font-bold leading-tight text-foreground"><IconeSujet nom={y.icone} size={18} className="shrink-0" />{y.nom}</span></Link>; })}
      </nav>
      <p className="mt-6 text-[13px] leading-relaxed text-muted-foreground">Même méthode pour tous les sujets et tous les candidats : chaque explication renvoie à sa source{maj ? ` (dossier relu le ${jour(maj)})` : ""}, chaque chiffre vient d&apos;un organisme public, les évolutions sont calculées automatiquement, et chaque position renvoie à un programme, un vote ou une déclaration. Une erreur ? <Link href="/contact/" className="underline">Écrivez-nous</Link>.</p>
    </div>
  );
  return dossier ? <div style={teintes(slug)} className="sujet mx-auto max-w-[1080px] lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-10 lg:px-6"><Sommaire d={dossier} rubriques={rubriques} actif={actif} europe={europe.length > 0} />{page}</div> : <div style={teintes(slug)} className="sujet">{page}</div>;
}
