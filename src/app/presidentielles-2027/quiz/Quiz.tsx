"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ChevronDown, ExternalLink, HelpCircle, Lock, RotateCcw, Share2, Star } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { vignetteWikimedia } from "@/lib/wikimedia";
import { mesurerAction } from "@/lib/mesure";
import { calculer, libelle, LIBELLES, minCommunes, questionsDuQuiz, SEUIL_COUVERTURE, type DonneesQuiz, type Reponse, type Resultat } from "@/lib/quiz";

/**
 * Quiz présidentielle 2027 (22/12/2026). Une affirmation par écran, 5 réponses + « je ne sais pas », une étoile pour
 * « important pour moi » (compte double). Les réponses restent dans le navigateur (localStorage, pour reprendre plus
 * tard) : rien n'est envoyé, seul le nombre de quiz commencés / terminés est compté, sans les réponses ni le résultat.
 */
type Format = 30 | 100;
type Etat = { format: Format; i: number; reponses: Record<number, Reponse>; importantes: number[]; fini: boolean };
const CLE = "lpcs.quiz-presidentielle.v1";
const TITRE = "font-staatliches uppercase leading-[0.95] tracking-tight text-foreground";

const lire = (): Etat | null => { try { const e = JSON.parse(localStorage.getItem(CLE) || "null"); return e && (e.format === 30 || e.format === 100) ? e : null; } catch { return null; } };
const ecrire = (e: Etat | null) => { try { if (e) localStorage.setItem(CLE, JSON.stringify(e)); else localStorage.removeItem(CLE); } catch { /* navigation privée */ } };

export default function Quiz() {
  const [d, setD] = useState<DonneesQuiz | null | undefined>(undefined);
  const [e, setE] = useState<Etat | null>(null);
  // lu au premier rendu côté navigateur (sur le serveur : rien) ; affiché seulement une fois le quiz chargé
  const [reprise, setReprise] = useState<Etat | null>(() => (typeof window === "undefined" ? null : lire()));

  useEffect(() => {
    supabase.rpc("quiz_public").then(({ data, error }) => setD(error ? null : (data as DonneesQuiz)));
  }, []);
  useEffect(() => { if (e) ecrire(e); }, [e]);

  const format = e?.format;
  const questions = useMemo(() => (d && format ? questionsDuQuiz(d.questions, format) : []), [d, format]);

  if (d === undefined) return <div className="mx-auto mt-10 h-96 max-w-3xl animate-pulse rounded-3xl bg-muted" />;
  if (d === null) return <Cadre><p className="text-center text-muted-foreground">Le quiz n&apos;a pas pu être chargé. Réessayez dans un instant.</p></Cadre>;

  const commencer = (format: Format) => {
    const n: Etat = { format, i: 0, reponses: {}, importantes: [], fini: false };
    setE(n); setReprise(null); void mesurerAction(`quiz_commence_${format}`); window.scrollTo({ top: 0 });
  };
  if (!e) return <Accueil d={d} reprise={reprise} onReprendre={() => { setE(reprise); setReprise(null); }} onCommencer={commencer} />;
  if (e.fini) return <Resultats d={d} e={e} questions={questions} onRecommencer={() => { ecrire(null); setE(null); setReprise(null); window.scrollTo({ top: 0 }); }}
    onRevoir={(i) => setE({ ...e, i, fini: false })} />;
  return <Question e={e} setE={setE} questions={questions} />;
}

function Cadre({ children }: { children: React.ReactNode }) {
  return <main className="px-4 pb-20 pt-8 md:pt-12"><div className="mx-auto max-w-3xl">{children}</div></main>;
}

/* ───────── Accueil ───────── */
function Accueil({ d, reprise, onReprendre, onCommencer }: { d: DonneesQuiz; reprise: Etat | null; onReprendre: () => void; onCommencer: (f: Format) => void }) {
  const ouvert = d.candidats.length >= 2;
  return (
    <Cadre>
      <Link href="/presidentielles-2027/" className="inline-flex items-center gap-1 text-[13px] font-bold text-muted-foreground hover:text-foreground"><ArrowLeft size={14} /> Présidentielle 2027</Link>
      <h1 className={`${TITRE} mt-4 text-center text-5xl md:text-7xl`}>De quel candidat<br /><span className="text-accent">êtes-vous le plus proche&nbsp;?</span></h1>
      <p className="mx-auto mt-4 max-w-xl text-center text-[16px] leading-relaxed text-muted-foreground">
        Dites si vous êtes d&apos;accord avec des affirmations sur les grands sujets de 2027. Nous comparons vos réponses aux positions des candidats, <b className="text-foreground">chacune tirée de leur programme, de leurs votes ou de leurs déclarations, avec la source</b>.
      </p>
      {reprise && !reprise.fini && ouvert && (
        <button onClick={onReprendre} className="mx-auto mt-6 flex w-full max-w-md items-center justify-center gap-2 rounded-2xl border border-border bg-card px-5 py-3 text-[15px] font-bold text-foreground shadow-sm hover:bg-muted">
          Reprendre mon quiz ({Object.keys(reprise.reponses).length} réponses) <ArrowRight size={16} />
        </button>
      )}
      {ouvert ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {([[30, "Express", "≈ 5 minutes", "Les 30 questions qui départagent le plus les candidats."], [100, "Complet", "≈ 15 minutes", "Les 100 questions, sur 13 thèmes, pour un résultat plus fin."]] as const).map(([f, nom, duree, txt]) => (
            <button key={f} onClick={() => onCommencer(f)} className="group rounded-3xl border border-border bg-card p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-baseline justify-between"><span className={`${TITRE} text-4xl`}>{f} questions</span><span className="text-[12px] font-bold text-muted-foreground">{duree}</span></div>
              <div className="mt-1 text-[13px] font-black uppercase tracking-wide text-accent">{nom}</div>
              <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">{txt}</p>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-[14px] font-bold text-primary-foreground">Commencer <ArrowRight size={15} className="transition group-hover:translate-x-0.5" /></span>
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-8 rounded-3xl border border-border bg-card p-6 text-center shadow-sm">
          <div className={`${TITRE} text-3xl`}>Le quiz ouvre très bientôt</div>
          <p className="mx-auto mt-2 max-w-lg text-[15px] leading-relaxed text-muted-foreground">Nous vérifions une par une les positions des candidats, avec leurs sources. Le quiz s&apos;ouvrira dès que plusieurs candidats seront prêts.</p>
        </div>
      )}
      <ul className="mx-auto mt-8 grid max-w-2xl gap-3 text-[14px] leading-relaxed text-muted-foreground sm:grid-cols-3">
        <li className="rounded-2xl bg-muted/60 p-4"><Lock size={16} className="mb-1 text-foreground" /><b className="text-foreground">Vos réponses restent sur votre appareil.</b> Rien n&apos;est envoyé ni enregistré chez nous.</li>
        <li className="rounded-2xl bg-muted/60 p-4"><ExternalLink size={16} className="mb-1 text-foreground" /><b className="text-foreground">Tout est sourcé.</b> Chaque position renvoie à un texte que vous pouvez lire.</li>
        <li className="rounded-2xl bg-muted/60 p-4"><HelpCircle size={16} className="mb-1 text-foreground" /><b className="text-foreground">Neutre.</b> Une position inconnue n&apos;est jamais devinée : elle ne compte pas.</li>
      </ul>
      {ouvert && <p className="mt-6 text-center text-[13px] text-muted-foreground">{d.candidats.length} candidats dans le quiz pour l&apos;instant ; les autres arrivent dès que leurs positions sont vérifiées.</p>}
      <Methode />
    </Cadre>
  );
}

/* ───────── Une question ───────── */
function Question({ e, setE, questions }: { e: Etat; setE: (e: Etat) => void; questions: DonneesQuiz["questions"] }) {
  const [aide, setAide] = useState(false);
  const q = questions[Math.min(e.i, questions.length - 1)];
  useEffect(() => setAide(false), [e.i]);
  if (!q) return null;
  const imp = e.importantes.includes(q.num);
  const r = e.reponses[q.num];
  const suivant = (reponses: Record<number, Reponse>, importantes = e.importantes) => {
    const fini = e.i + 1 >= questions.length;
    if (fini) void mesurerAction(`quiz_termine_${e.format}`);
    setE({ ...e, reponses, importantes, i: fini ? e.i : e.i + 1, fini });
    window.scrollTo({ top: 0 });
  };
  const repondre = (v: Reponse) => suivant({ ...e.reponses, [q.num]: v });
  const etoile = () => setE({ ...e, importantes: imp ? e.importantes.filter((n) => n !== q.num) : [...e.importantes, q.num] });
  const pct = Math.round((e.i / questions.length) * 100);
  return (
    <Cadre>
      <div className="flex items-center justify-between text-[13px] font-bold text-muted-foreground">
        <button onClick={() => e.i > 0 ? setE({ ...e, i: e.i - 1 }) : setE({ ...e, i: 0 })} disabled={e.i === 0} className="inline-flex items-center gap-1 disabled:opacity-30"><ArrowLeft size={14} /> Précédente</button>
        <span>{e.i + 1} / {questions.length}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} /></div>
      <div className="mt-8 rounded-3xl border border-border bg-card p-6 shadow-sm md:p-10">
        <div className="text-[12px] font-black uppercase tracking-wider text-accent">{q.theme}</div>
        <h1 className="mt-3 text-[24px] font-black leading-snug text-foreground md:text-[30px]">{q.affirmation}</h1>
        {q.explication && (
          <button onClick={() => setAide(!aide)} className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold text-muted-foreground hover:text-foreground"><HelpCircle size={14} /> {aide ? "Masquer l'explication" : "C'est quoi ?"}</button>
        )}
        {aide && q.explication && <p className="mt-2 rounded-2xl bg-muted/70 p-4 text-[14px] leading-relaxed text-foreground">{q.explication}</p>}
        <div className="mt-6 grid gap-2.5">
          {LIBELLES.map((l) => (
            <button key={l.v} onClick={() => repondre(l.v)}
              className={`flex min-h-[52px] items-center justify-between rounded-2xl border px-5 text-left text-[16px] font-bold transition ${r === l.v ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:border-primary/60 hover:bg-muted"}`}>
              {l.long}<span aria-hidden className="flex gap-0.5">{[0, 1].map((k) => <span key={k} className={`h-2.5 w-2.5 rounded-full ${l.v > k ? "bg-emerald-500" : -l.v > k ? "bg-rose-500" : "bg-transparent"} ${l.v === 0 && k === 0 ? "!bg-slate-400" : ""}`} />)}</span>
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button onClick={etoile} aria-pressed={imp} className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[14px] font-bold transition ${imp ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200" : "text-muted-foreground hover:bg-muted"}`}>
            <Star size={16} className={imp ? "fill-amber-500 text-amber-500" : ""} /> {imp ? "Important pour moi (compte double)" : "Important pour moi ?"}
          </button>
          <button onClick={() => repondre(null)} className={`rounded-xl px-3 py-2 text-[14px] font-bold ${r === null ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted"}`}>Je ne sais pas / passer</button>
        </div>
      </div>
      {e.i > 0 && Object.keys(e.reponses).length >= questions.length && (
        <button onClick={() => setE({ ...e, fini: true })} className="mx-auto mt-6 flex items-center gap-1.5 text-[14px] font-bold text-foreground underline">Voir mon résultat</button>
      )}
    </Cadre>
  );
}

/* ───────── Résultats ───────── */
function Resultats({ d, e, questions, onRecommencer, onRevoir }: { d: DonneesQuiz; e: Etat; questions: DonneesQuiz["questions"]; onRecommencer: () => void; onRevoir: (i: number) => void }) {
  const res = useMemo(() => calculer(questions, d.candidats, e.reponses, new Set(e.importantes)), [questions, d.candidats, e]);
  const classes = res.filter((r) => r.classe), aPart = res.filter((r) => !r.classe);
  const repondues = questions.filter((q) => e.reponses[q.num] !== null && e.reponses[q.num] !== undefined).length;
  const [ouvert, setOuvert] = useState<string | null>(classes[0]?.candidat.id ?? null);
  const partager = async () => {
    const texte = classes[0] ? `J'ai fait le quiz présidentielle 2027 de La politique, c'est simple : ${classes.length} candidats comparés à mes idées, avec les sources. Et vous ?` : "Le quiz présidentielle 2027 de La politique, c'est simple";
    const url = `${window.location.origin}/presidentielles-2027/quiz/`;
    void mesurerAction("quiz_partage");
    try { if (navigator.share) await navigator.share({ title: "Quiz présidentielle 2027", text: texte, url }); else { await navigator.clipboard.writeText(`${texte} ${url}`); alert("Lien copié !"); } } catch { /* partage annulé */ }
  };
  return (
    <Cadre>
      <h1 className={`${TITRE} text-center text-5xl md:text-6xl`}>Votre <span className="text-accent">résultat</span></h1>
      <p className="mx-auto mt-3 max-w-xl text-center text-[15px] leading-relaxed text-muted-foreground">
        Sur {repondues} réponses données ({e.format === 30 ? "quiz express" : "quiz complet"}), voici votre proximité avec chaque candidat, sur les questions où sa position est connue. Ce n&apos;est pas une consigne de vote : ouvrez le détail pour voir les sources.
      </p>
      {repondues < minCommunes(questions.length) && (
        <p className="mx-auto mt-4 max-w-xl rounded-2xl bg-amber-50 p-4 text-center text-[14px] text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Vous avez répondu « je ne sais pas » à beaucoup de questions : il faut au moins {minCommunes(questions.length)} réponses communes avec un candidat pour le classer.</p>
      )}
      <ol className="mt-8 grid gap-3">
        {classes.map((r, i) => <Ligne key={r.candidat.id} r={r} rang={i + 1} ouvert={ouvert === r.candidat.id} onOuvrir={() => setOuvert(ouvert === r.candidat.id ? null : r.candidat.id)} questions={questions} e={e} />)}
      </ol>
      {aPart.length > 0 && (
        <section className="mt-8 rounded-3xl border border-border bg-card p-5">
          <h2 className={`${TITRE} text-2xl`}>Non classés</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">Leur position publique et sourcée est connue sur moins de {Math.round(SEUIL_COUVERTURE * 100)} % des questions de ce quiz, ou trop peu de vos réponses les concernent : un score serait trompeur.</p>
          <ul className="mt-3 flex flex-wrap gap-2">{aPart.map((r) => <li key={r.candidat.id} className="rounded-xl bg-muted px-3 py-1.5 text-[13px] font-bold text-foreground">{r.candidat.nom} <span className="font-normal text-muted-foreground">· {Math.round(r.couverture * 100)} % connues</span></li>)}</ul>
        </section>
      )}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button onClick={partager} className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-[14px] font-bold text-primary-foreground"><Share2 size={15} /> Partager le quiz</button>
        {e.format === 30 && <button onClick={() => { onRecommencer(); }} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2.5 text-[14px] font-bold text-foreground">Faire le quiz complet (100)</button>}
        <button onClick={() => onRevoir(0)} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2.5 text-[14px] font-bold text-foreground">Revoir mes réponses</button>
        <button onClick={onRecommencer} className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-[14px] font-bold text-muted-foreground hover:text-foreground"><RotateCcw size={15} /> Recommencer</button>
      </div>
      <p className="mt-6 text-center text-[13px] text-muted-foreground">Une position vous semble fausse ? <Link href="/contact/?sujet=quiz" className="font-bold text-foreground underline">Signalez-la</Link> : nous vérifions et corrigeons.</p>
      <Methode />
    </Cadre>
  );
}

function Ligne({ r, rang, ouvert, onOuvrir, questions, e }: { r: Resultat; rang: number; ouvert: boolean; onOuvrir: () => void; questions: DonneesQuiz["questions"]; e: Etat }) {
  const c = r.candidat, photo = vignetteWikimedia(c.photo, 96);
  const P = new Map(c.positions.map((x) => [x.q, x]));
  const detail = questions.filter((q) => P.has(q.num) && e.reponses[q.num] !== null && e.reponses[q.num] !== undefined);
  return (
    <li className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
      <button onClick={onOuvrir} className="flex w-full items-center gap-4 p-4 text-left md:p-5">
        <span className={`${TITRE} w-8 shrink-0 text-center text-3xl text-muted-foreground`}>{rang}</span>
        {photo ? <img src={photo} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" /> : <span className="h-14 w-14 shrink-0 rounded-full bg-muted" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-black text-foreground">{c.nom}</span>
          <span className="block truncate text-[13px] text-muted-foreground">{c.parti}</span>
          <span className="mt-2 block h-2.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-accent" style={{ width: `${r.score ?? 0}%` }} /></span>
        </span>
        <span className="shrink-0 text-right"><span className={`${TITRE} block text-4xl`}>{r.score}%</span><span className="block text-[11px] text-muted-foreground">sur {r.communes} questions</span></span>
        <ChevronDown size={18} className={`shrink-0 text-muted-foreground transition ${ouvert ? "rotate-180" : ""}`} />
      </button>
      {ouvert && (
        <div className="border-t border-border p-4 md:p-5">
          {r.parTheme.length > 0 && (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {r.parTheme.map((t) => (
                <div key={t.theme} className="flex items-center gap-2 text-[13px]"><span className="w-40 shrink-0 truncate text-muted-foreground">{t.theme}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${t.score}%` }} /></span><span className="w-10 text-right font-bold text-foreground">{t.score}%</span></div>
              ))}
            </div>
          )}
          <ul className="mt-4 divide-y divide-border">
            {detail.map((q) => {
              const x = P.get(q.num)!; const u = e.reponses[q.num] as number; const ecart = Math.abs(u - x.p);
              return (
                <li key={q.num} className="py-3">
                  <div className="text-[14px] font-bold text-foreground">{q.affirmation}</div>
                  <div className="mt-1 flex flex-wrap gap-2 text-[12px]">
                    <span className="rounded-lg bg-muted px-2 py-0.5">Vous : <b>{libelle(u)}</b>{e.importantes.includes(q.num) ? " ★" : ""}</span>
                    <span className={`rounded-lg px-2 py-0.5 ${ecart <= 1 ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200" : ecart >= 3 ? "bg-rose-100 text-rose-900 dark:bg-rose-500/15 dark:text-rose-200" : "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"}`}>{c.nom.split(" ").slice(-1)[0]} : <b>{libelle(x.p)}</b></span>
                  </div>
                  <blockquote className="mt-2 border-l-2 border-accent pl-3 text-[13px] italic leading-relaxed text-muted-foreground">« {x.x} »</blockquote>
                  <a href={x.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[12px] font-bold text-foreground underline">{x.t === "programme" ? "Programme officiel" : x.t === "vote" ? "Vote officiel" : "Déclaration"} · {(() => { try { return new URL(x.url).hostname.replace(/^www\./, ""); } catch { return "source"; } })()} <ExternalLink size={11} /></a>
                </li>
              );
            })}
          </ul>
          <Link href={`/presidentielles-2027/?candidat=${c.slug}`} className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold text-foreground underline">Voir sa fiche et tout son programme <ArrowRight size={13} /></Link>
          {c.photo_credit && <div className="mt-2 text-[11px] text-muted-foreground">Photo : {c.photo_credit}</div>}
        </div>
      )}
    </li>
  );
}

/* ───────── Méthode ───────── */
function Methode() {
  return (
    <details id="methode" className="mt-12 rounded-3xl border border-border bg-card p-5 text-[14px] leading-relaxed text-muted-foreground">
      <summary className="cursor-pointer text-[15px] font-black text-foreground">Comment le résultat est calculé</summary>
      <ul className="mt-3 list-disc space-y-1.5 pl-5">
        <li><b className="text-foreground">Les positions des candidats</b> viennent de leur programme officiel, de leurs votes de parlementaires ou de leurs déclarations publiques. Chacune a une citation exacte et un lien. Une IA propose, un script vérifie que la citation figure mot pour mot dans la source, puis chaque candidat est relu par notre équipe avant d&apos;apparaître.</li>
        <li><b className="text-foreground">Rien n&apos;est deviné.</b> Sans source claire, la position est « inconnue » et la question ne compte pas pour ce candidat. On ne déduit jamais une position de la famille politique.</li>
        <li><b className="text-foreground">Le score</b> : sur chaque question, l&apos;écart entre votre réponse et la position du candidat donne une proximité de 0 à 100 % (même réponse = 100 %, opposés = 0 %). Le score est la moyenne sur les questions où vous et lui avez une position ; une question « importante pour moi » compte double.</li>
        <li><b className="text-foreground">Classement</b> : un candidat est classé si sa position est connue sur au moins {Math.round(SEUIL_COUVERTURE * 100)} % des questions du quiz. Les autres sont listés à part, sans score.</li>
        <li><b className="text-foreground">Vie privée</b> : le calcul se fait dans votre navigateur. Vos réponses ne sont ni envoyées ni enregistrées par le site (elles restent sur votre appareil pour reprendre le quiz plus tard ; « Recommencer » les efface).</li>
      </ul>
    </details>
  );
}
