"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { animate, AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, ExternalLink, HelpCircle, Loader2, Lock, Mail, RotateCcw, Share2, Sparkles, Star } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { vignetteWikimedia } from "@/lib/wikimedia";
import { codeParrain, mesurerAction } from "@/lib/mesure";
import Confettis from "@/components/ui/Confettis";
import FaceAFace from "@/components/quiz/FaceAFace";
import CeQuiAChange from "@/components/quiz/CeQuiAChange";
import BriefEnUnClic from "@/components/quiz/BriefEnUnClic";
import { BoutonFournisseur, useFournisseurs } from "@/components/auth/ConnexionSociale";
import { calculer, libelle, LIBELLES, minCommunes, questionsDuQuiz, type CandidatQuiz, type DonneesQuiz, type QuestionQuiz, type Reponse, type Resultat } from "@/lib/quiz";

/**
 * Quiz présidentielle 2027 (22/12/2026). Une affirmation par écran, 5 réponses + « je ne sais pas », une étoile pour
 * « important pour moi » (compte double). Le résultat s'affiche à la fin pour qui a un compte gratuit (choix d'Hippolyte,
 * 22/12) : le compte DÉBLOQUE l'affichage, rien n'est enregistré. Les réponses restent dans le navigateur (localStorage,
 * pour reprendre, et pour retrouver son résultat après avoir confirmé son adresse) ; seuls des compteurs anonymes
 * (quiz commencé, terminé, inscription, partage) sont mesurés, jamais les réponses ni le résultat.
 */
type Format = 30 | 100;
type Etat = { format: Format; i: number; reponses: Record<number, Reponse>; importantes: number[]; fini: boolean; /** résultat déjà découvert : pas de nouvelle fête à chaque visite */ vu?: boolean };
const CLE = "lpcs.quiz-presidentielle.v1";
const PAGE = "/presidentielles-2027/quiz/";
const TITRE = "font-staatliches uppercase leading-[0.95] tracking-tight text-foreground";
// Mode démo (développement SEULEMENT, jamais dans le site publié) : ?demo=accueil|question|porte|resultat, faux candidats.
const DEMO = process.env.NODE_ENV !== "production";

const lire = (): Etat | null => { try { const e = JSON.parse(localStorage.getItem(CLE) || "null"); return e && (e.format === 30 || e.format === 100) ? e : null; } catch { return null; } };
const ecrire = (e: Etat | null) => { try { if (e) localStorage.setItem(CLE, JSON.stringify(e)); else localStorage.removeItem(CLE); } catch { /* navigation privée */ } };
const domaine = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "source"; } };

export default function Quiz() {
  const [d, setD] = useState<DonneesQuiz | null | undefined>(undefined);
  const [declares, setDeclares] = useState<number | null>(null);
  const [connecte, setConnecte] = useState<boolean | null>(null);
  const [e, setE] = useState<Etat | null>(null);
  // lu au premier rendu côté navigateur (sur le serveur : rien) ; affiché seulement une fois le quiz chargé
  const [reprise, setReprise] = useState<Etat | null>(() => (typeof window === "undefined" ? null : lire()));

  useEffect(() => {
    const demo = DEMO ? new URLSearchParams(window.location.search).get("demo") : null;
    supabase.rpc("quiz_public").then(({ data, error }) => {
      if (error) { setD(null); return; }
      const donnees = data as DonneesQuiz;
      if (!demo) { setD(donnees); return; }
      const dd = donneesDemo(donnees.questions); setD(dd);
      if (demo === "question" || demo === "porte" || demo === "resultat") {
        const qs = questionsDuQuiz(dd.questions, 30), reponses: Record<number, Reponse> = {};
        qs.forEach((q, k) => { reponses[q.num] = (([2, 1, 0, -1, -2, 1, 2, null] as Reponse[])[k % 8]); });
        setE({ format: 30, i: demo === "question" ? 6 : 29, reponses: demo === "question" ? {} : reponses, importantes: [qs[1].num], fini: demo !== "question" });
      }
      if (demo === "resultat") setConnecte(true);
      if (demo === "porte") setConnecte(false);
    });
    supabase.from("presidential_candidates").select("id", { count: "exact", head: true }).eq("status", "declared")
      .then(({ count }) => setDeclares(count ?? null));
    if (demo === "resultat" || demo === "porte") return;
    supabase.auth.getSession().then(({ data }) => setConnecte(!!data.session));
    // Connexion dans cet onglet, ou adresse confirmée dans un autre onglet : le résultat s'affiche aussitôt.
    const { data: abonnement } = supabase.auth.onAuthStateChange((_evt, session) => setConnecte(!!session));
    return () => abonnement.subscription.unsubscribe();
  }, []);
  useEffect(() => { if (e && !(DEMO && window.location.search.includes("demo="))) ecrire(e); }, [e]);

  const format = (e ?? reprise)?.format;
  const questions = useMemo(() => (d && format ? questionsDuQuiz(d.questions, format) : []), [d, format]);

  if (d === undefined) return <Cadre><div className="mx-auto h-[70vh] max-w-3xl animate-pulse rounded-3xl bg-muted" /></Cadre>;
  if (d === null) return <Cadre><p className="py-20 text-center text-muted-foreground">Le quiz n&apos;a pas pu être chargé. Réessayez dans un instant.</p></Cadre>;

  const commencer = (f: Format) => {
    setE({ format: f, i: 0, reponses: {}, importantes: [], fini: false }); setReprise(null);
    void mesurerAction(`quiz_commence_${f}`); window.scrollTo({ top: 0 });
  };
  const recommencer = () => { ecrire(null); setE(null); setReprise(null); window.scrollTo({ top: 0 }); };

  // Quiz déjà terminé, retrouvé au chargement de la page : c'est le retour de Google, d'Apple ou du lien de confirmation
  // (la page a été quittée, `e` est vide). Une fois connecté, on ouvre le résultat, jamais l'accueil du quiz (23/12/2026).
  const enAttente = !e && !!reprise?.fini && d.candidats.length >= 2;
  const enCours = e ?? (enAttente && connecte !== false ? reprise : null);

  if (!enCours) return <Accueil d={d} declares={declares} reprise={reprise} onReprendre={() => { setE(reprise); setReprise(null); }} onCommencer={commencer} />;
  if (!enCours.fini) return <Question e={enCours} setE={setE} questions={questions} />;
  if (connecte === null) return <Cadre><div className="flex justify-center py-24"><Loader2 className="animate-spin text-muted-foreground" /></div></Cadre>;
  if (!connecte) return <Porte nbReponses={questions.filter((q) => enCours.reponses[q.num] != null).length} onRevoir={() => setE({ ...enCours, i: 0, fini: false })} />;
  return <Resultats d={d} declares={declares} e={enCours} questions={questions} onVu={() => { setE({ ...enCours, vu: true }); setReprise(null); }} onRecommencer={recommencer} onCommencer={commencer} onRevoir={(i) => setE({ ...enCours, i, fini: false })} />;
}

function Cadre({ children, large = false }: { children: React.ReactNode; large?: boolean }) {
  return <main className="px-4 pb-20 pt-6 md:pt-12"><div className={`mx-auto ${large ? "max-w-4xl" : "max-w-3xl"}`}>{children}</div></main>;
}

/* ───────── Accueil ───────── */
function Accueil({ d, declares, reprise, onReprendre, onCommencer }: { d: DonneesQuiz; declares: number | null; reprise: Etat | null; onReprendre: () => void; onCommencer: (f: Format) => void }) {
  const ouvert = d.candidats.length >= 2;
  return (
    <Cadre>
      <Link href="/presidentielles-2027/" className="inline-flex items-center gap-1 text-[13px] font-bold text-muted-foreground hover:text-foreground"><ArrowLeft size={14} /> Présidentielle 2027</Link>
      <div className="mt-5 text-center">
        <span className="inline-block rounded-full border border-border bg-card px-3 py-1 text-[11px] font-black uppercase tracking-[0.2em] text-muted-foreground shadow-sm">Quiz · gratuit</span>
        <h1 className={`${TITRE} mt-4 text-[44px] sm:text-6xl md:text-7xl`}>De quel candidat<br /><span className="text-accent">êtes-vous le plus proche&nbsp;?</span></h1>
        <p className="mx-auto mt-4 max-w-xl text-[16px] leading-relaxed text-muted-foreground">
          Dites si vous êtes d&apos;accord avec des affirmations sur les grands sujets de 2027. Nous comparons vos réponses aux positions des candidats, <b className="text-foreground">chacune tirée de leur programme, de leurs votes ou de leurs déclarations, avec la source</b>.
        </p>
      </div>
      {reprise && !reprise.fini && ouvert && Object.keys(reprise.reponses).length > 0 && (
        <button onClick={onReprendre} className="mx-auto mt-6 flex w-full max-w-md items-center justify-center gap-2 rounded-2xl border border-border bg-card px-5 py-3 text-[15px] font-bold text-foreground shadow-sm transition hover:bg-muted">
          Reprendre mon quiz ({Object.keys(reprise.reponses).length} réponses) <ArrowRight size={16} />
        </button>
      )}
      {reprise?.fini && ouvert && (
        <button onClick={onReprendre} className="mx-auto mt-6 flex w-full max-w-md items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-3.5 text-[15px] font-black text-primary-foreground shadow-sm transition hover:opacity-90">
          <Sparkles size={17} /> Voir le résultat de mon quiz <ArrowRight size={16} />
        </button>
      )}
      {ouvert ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {([[30, "Express", "≈ 5 minutes", "Les 30 questions qui départagent le plus les candidats."], [100, "Complet", "≈ 15 minutes", "Les 100 questions, sur 13 thèmes, pour un résultat plus fin."]] as const).map(([f, nom, duree, txt]) => (
            <button key={f} onClick={() => onCommencer(f)} className={`group rounded-3xl border bg-card p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${f === 30 ? "border-primary/40" : "border-border"}`}>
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
      <ul className="mx-auto mt-8 grid max-w-3xl gap-3 text-[14px] leading-relaxed text-muted-foreground sm:grid-cols-3">
        <li className="rounded-2xl bg-muted/60 p-4"><Lock size={16} className="mb-1 text-foreground" /><b className="text-foreground">Vos réponses restent sur votre appareil.</b> Rien n&apos;est envoyé ni enregistré chez nous.</li>
        <li className="rounded-2xl bg-muted/60 p-4"><ExternalLink size={16} className="mb-1 text-foreground" /><b className="text-foreground">Tout est sourcé.</b> Chaque position renvoie à un texte que vous pouvez lire.</li>
        <li className="rounded-2xl bg-muted/60 p-4"><HelpCircle size={16} className="mb-1 text-foreground" /><b className="text-foreground">Neutre.</b> Une position inconnue n&apos;est jamais devinée : elle ne compte pas.</li>
      </ul>
      {ouvert && (
        <p className="mt-6 text-center text-[13px] text-muted-foreground">
          {d.candidats.length} candidats dans le quiz{declares && declares > d.candidats.length ? ` sur ${declares} déclarés : les autres arrivent dès que leurs positions sont vérifiées` : ""}. Résultat affiché à la fin avec un compte gratuit.
        </p>
      )}
      <Methode />
    </Cadre>
  );
}

/* ───────── Une question ───────── */
function Question({ e, setE, questions }: { e: Etat; setE: (e: Etat) => void; questions: QuestionQuiz[] }) {
  const [aide, setAide] = useState<number | null>(null);
  const q = questions[Math.min(e.i, questions.length - 1)];
  const imp = !!q && e.importantes.includes(q.num);
  const r = q ? e.reponses[q.num] : undefined;
  const nbRepondues = questions.filter((x) => x.num in e.reponses).length;

  const repondre = (v: Reponse) => {
    if (!q) return;
    const reponses = { ...e.reponses, [q.num]: v };
    const fini = e.i + 1 >= questions.length;
    if (fini) void mesurerAction(`quiz_termine_${e.format}`);
    setE({ ...e, reponses, i: fini ? e.i : e.i + 1, fini, vu: fini ? false : e.vu });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const etoile = () => q && setE({ ...e, importantes: imp ? e.importantes.filter((n) => n !== q.num) : [...e.importantes, q.num] });
  const precedente = () => e.i > 0 && setE({ ...e, i: e.i - 1 });

  // Clavier : 1 à 5 = les réponses, 0 = je ne sais pas, I = important, flèche gauche = précédente.
  useEffect(() => {
    const touche = (ev: KeyboardEvent) => {
      if (ev.target instanceof HTMLInputElement || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const n = Number(ev.key);
      if (n >= 1 && n <= 5) repondre(LIBELLES[n - 1].v);
      else if (ev.key === "0") repondre(null);
      else if (ev.key.toLowerCase() === "i") etoile();
      else if (ev.key === "ArrowLeft") precedente();
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  });

  if (!q) return null;
  const pct = Math.round((nbRepondues / questions.length) * 100);
  return (
    <Cadre>
      <div className="flex items-center justify-between text-[13px] font-bold text-muted-foreground">
        <button onClick={precedente} disabled={e.i === 0} className="inline-flex min-h-[36px] items-center gap-1 rounded-lg pr-2 disabled:opacity-30"><ArrowLeft size={14} /> Précédente</button>
        <span><span className="text-foreground">{e.i + 1}</span> / {questions.length}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${Math.max(pct, 2)}%` }} />
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={q.num} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.18 }}
          className="mt-6 rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-8 md:p-10">
          <div className="text-[12px] font-black uppercase tracking-wider text-accent">{q.theme}</div>
          <h1 className="mt-3 text-[23px] font-black leading-snug text-foreground sm:text-[28px] md:text-[30px]">{q.affirmation}</h1>
          {q.explication && (
            <button onClick={() => setAide(aide === q.num ? null : q.num)} aria-expanded={aide === q.num} className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold text-muted-foreground hover:text-foreground">
              <HelpCircle size={14} /> {aide === q.num ? "Masquer l'explication" : "C'est quoi ?"}
            </button>
          )}
          {aide === q.num && q.explication && <p className="mt-2 rounded-2xl bg-muted/70 p-4 text-[14px] leading-relaxed text-foreground">{q.explication}</p>}
          <div className="mt-6 grid gap-2.5">
            {LIBELLES.map((l, k) => (
              <button key={l.v} onClick={() => repondre(l.v)}
                className={`group flex min-h-[54px] items-center gap-3 rounded-2xl border px-4 text-left text-[16px] font-bold transition active:scale-[0.99] ${r === l.v ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:border-primary/60 hover:bg-muted"}`}>
                <Pastille v={l.v} />
                <span className="flex-1">{l.long}</span>
                <kbd className={`hidden h-6 w-6 items-center justify-center rounded-md border text-[11px] font-bold md:flex ${r === l.v ? "border-primary-foreground/40" : "border-border text-muted-foreground"}`}>{k + 1}</kbd>
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <button onClick={etoile} aria-pressed={imp} className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-[14px] font-bold transition ${imp ? "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200" : "text-muted-foreground hover:bg-muted"}`}>
              <Star size={16} className={imp ? "fill-amber-500 text-amber-500" : ""} /> {imp ? "Important pour moi (compte double)" : "Important pour moi ?"}
            </button>
            <button onClick={() => repondre(null)} className={`min-h-[40px] rounded-xl px-3 text-[14px] font-bold ${r === null ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted"}`}>Je ne sais pas / passer</button>
          </div>
        </motion.div>
      </AnimatePresence>
      <p className="mt-4 hidden text-center text-[12px] text-muted-foreground md:block">Clavier : touches 1 à 5 pour répondre, 0 pour passer, I pour « important », ← pour revenir.</p>
      {nbRepondues >= questions.length && (
        <button onClick={() => setE({ ...e, fini: true })} className="mx-auto mt-4 flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-[14px] font-bold text-primary-foreground">Voir mon résultat <ArrowRight size={15} /></button>
      )}
    </Cadre>
  );
}

/** Repère visuel de la réponse : vert = d'accord, rouge = pas d'accord, gris = partagé. */
function Pastille({ v }: { v: number }) {
  const couleur = v > 0 ? "bg-emerald-500" : v < 0 ? "bg-rose-500" : "bg-slate-400";
  return (
    <span aria-hidden className="flex w-7 shrink-0 justify-center gap-0.5">
      {Array.from({ length: Math.max(1, Math.abs(v)) }, (_, k) => <span key={k} className={`h-2.5 w-2.5 rounded-full ${couleur}`} />)}
    </span>
  );
}

/* ───────── La fin : compte gratuit pour voir le résultat ───────── */
function Porte({ nbReponses, onRevoir }: { nbReponses: number; onRevoir: () => void }) {
  const sociaux = useFournisseurs();
  const [mode, setMode] = useState<"inscription" | "connexion">("inscription");
  const [email, setEmail] = useState(""), [mdp, setMdp] = useState("");
  const [envoi, setEnvoi] = useState(false), [erreur, setErreur] = useState(""), [envoye, setEnvoye] = useState(false), [renvoi, setRenvoi] = useState<"" | "ok" | "attendre">("");
  useEffect(() => { void mesurerAction("quiz_porte"); }, []);
  const retenirRetour = () => { try { localStorage.setItem("lpcs.quiz-inscription", JSON.stringify({ depuis: Date.now() })); } catch { /* rien */ } };
  const retour = () => `${window.location.origin}/auth/callback`;
  const traduire = (m: string) => {
    if (/email not confirmed/i.test(m)) return "Votre adresse n'est pas encore confirmée : cliquez sur le lien reçu par e-mail.";
    if (/invalid login credentials/i.test(m)) return "Adresse ou mot de passe incorrect.";
    if (/password should be at least|weak password/i.test(m)) return "Mot de passe trop court : 6 caractères au minimum.";
    if (/email rate limit exceeded/i.test(m)) return "Le service d'envoi des e-mails est momentanément saturé. Réessayez dans un moment.";
    if (/rate limit|too many|for security purposes/i.test(m)) return "Trop de tentatives rapprochées. Patientez une minute.";
    if (/invalid email|unable to validate email/i.test(m)) return "Cette adresse e-mail n'est pas valide.";
    return m || "Une erreur est survenue.";
  };
  const valider = async (ev: React.FormEvent) => {
    ev.preventDefault(); setEnvoi(true); setErreur("");
    try {
      if (mode === "connexion") {
        const { error } = await supabase.auth.signInWithPassword({ email, password: mdp });
        if (error) throw error;
        return; // la session déclenche l'affichage du résultat
      }
      retenirRetour();
      const { data, error } = await supabase.auth.signUp({ email, password: mdp, options: { emailRedirectTo: retour(), data: codeParrain() ? { parrain: codeParrain() } : {} } });
      if (error) throw error;
      if (data.user && (data.user.identities ?? []).length === 0) { setMode("connexion"); setErreur("Un compte existe déjà avec cette adresse : connectez-vous."); return; }
      void mesurerAction("inscription"); void mesurerAction("quiz_inscription");
      if (!data.session) setEnvoye(true);
    } catch (err) {
      setErreur(traduire(String((err as Error)?.message || "")));
    } finally { setEnvoi(false); }
  };
  const renvoyer = async () => {
    const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: retour() } });
    setRenvoi(error ? "attendre" : "ok");
  };
  const champ = "w-full rounded-2xl border border-border bg-background px-4 py-3.5 text-[15px] text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20";

  return (
    <Cadre>
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[12px] font-black uppercase tracking-wide text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200"><CheckCircle2 size={14} /> Quiz terminé · {nbReponses} réponses</span>
        <h1 className={`${TITRE} mt-4 text-5xl md:text-6xl`}>Votre résultat <span className="text-accent">est prêt</span></h1>
        <p className="mx-auto mt-3 max-w-lg text-[15px] leading-relaxed text-muted-foreground">Créez votre compte gratuit pour le découvrir : le candidat le plus proche de vos idées, votre score avec chacun, thème par thème, et toutes les sources.</p>
      </div>
      <div className="mx-auto mt-7 max-w-md">
        {/* aperçu flouté : des barres factices, pas le vrai résultat */}
        <div aria-hidden className="relative overflow-hidden rounded-3xl border border-border bg-card p-5 shadow-sm">
          <div className="space-y-3 blur-[6px]">
            {[86, 71, 64, 52].map((w, k) => (
              <div key={k} className="flex items-center gap-3"><span className="h-10 w-10 rounded-full bg-muted" /><span className="flex-1"><span className="block h-3 w-1/2 rounded bg-muted" /><span className="mt-2 block h-2.5 rounded-full bg-accent/70" style={{ width: `${w}%` }} /></span><span className="h-6 w-10 rounded bg-muted" /></div>
            ))}
          </div>
          <div className="absolute inset-0 flex items-center justify-center"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg"><Lock size={20} /></span></div>
        </div>

        {envoye ? (
          <div className="mt-5 rounded-3xl border border-border bg-card p-6 text-center shadow-sm">
            <Mail className="mx-auto text-primary" size={28} />
            <div className={`${TITRE} mt-2 text-3xl`}>Plus qu&apos;une étape</div>
            <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">Ouvrez l&apos;e-mail envoyé à <b className="text-foreground">{email}</b> et cliquez sur le lien <b className="text-foreground">sur cet appareil</b> : votre résultat s&apos;affichera aussitôt. Vos réponses vous attendent ici.</p>
            <button onClick={renvoyer} className="mt-4 text-[13px] font-bold text-foreground underline">Je n&apos;ai rien reçu : renvoyer l&apos;e-mail</button>
            {renvoi === "ok" && <p className="mt-1 text-[13px] text-emerald-700 dark:text-emerald-400">E-mail renvoyé.</p>}
            {renvoi === "attendre" && <p className="mt-1 text-[13px] text-muted-foreground">Patientez une minute avant un nouvel envoi.</p>}
          </div>
        ) : (
          <div className="mt-5 rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
            {sociaux.length > 0 && (
              <>
                <div className="grid gap-2.5">{sociaux.map((f) => <BoutonFournisseur key={f} fournisseur={f} suite={PAGE} source="quiz" avant={() => void mesurerAction("quiz_inscription")} />)}</div>
                <div className="my-4 flex items-center gap-3 text-[12px] font-bold uppercase tracking-wide text-muted-foreground"><span className="h-px flex-1 bg-border" />ou<span className="h-px flex-1 bg-border" /></div>
              </>
            )}
            <form onSubmit={valider} className="grid gap-3">
              <input type="email" required autoComplete="email" placeholder="Votre adresse e-mail" value={email} onChange={(x) => setEmail(x.target.value)} className={champ} />
              <input type="password" required minLength={6} autoComplete={mode === "inscription" ? "new-password" : "current-password"} placeholder={mode === "inscription" ? "Choisissez un mot de passe (6 caractères min.)" : "Votre mot de passe"} value={mdp} onChange={(x) => setMdp(x.target.value)} className={champ} />
              {erreur && <p className="rounded-xl bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{erreur}</p>}
              <button type="submit" disabled={envoi} className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-[15px] font-black text-primary-foreground shadow-sm transition hover:opacity-90 disabled:opacity-70">
                {envoi ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={17} />}
                {mode === "inscription" ? "Créer mon compte et voir mon résultat" : "Me connecter et voir mon résultat"}
              </button>
            </form>
            <div className="mt-4 text-center text-[14px] text-muted-foreground">
              {mode === "inscription"
                ? <>Déjà un compte ? <button onClick={() => { setMode("connexion"); setErreur(""); }} className="font-bold text-foreground underline">Se connecter</button></>
                : <>Pas encore de compte ? <button onClick={() => { setMode("inscription"); setErreur(""); }} className="font-bold text-foreground underline">Le créer gratuitement</button> · <Link href="/login/" className="underline">Mot de passe oublié</Link></>}
            </div>
          </div>
        )}
        <p className="mt-4 text-center text-[12px] leading-relaxed text-muted-foreground">Compte gratuit, sans carte bancaire. Votre résultat n&apos;est pas enregistré : il est calculé sur votre appareil, et vos réponses ne nous sont jamais envoyées.</p>
        <button onClick={onRevoir} className="mx-auto mt-3 flex items-center gap-1 text-[13px] font-bold text-muted-foreground hover:text-foreground"><ArrowLeft size={13} /> Revoir mes réponses</button>
      </div>
    </Cadre>
  );
}

/* ───────── Résultats ───────── */
function Resultats({ d, declares, e, questions, onVu, onRecommencer, onCommencer, onRevoir }: { d: DonneesQuiz; declares: number | null; e: Etat; questions: QuestionQuiz[]; onVu: () => void; onRecommencer: () => void; onCommencer: (f: Format) => void; onRevoir: (i: number) => void }) {
  const res = useMemo(() => calculer(questions, d.candidats, e.reponses, new Set(e.importantes)), [questions, d.candidats, e]);
  const classes = res.filter((r) => r.classe), aPart = res.filter((r) => !r.classe);
  const repondues = questions.filter((q) => e.reponses[q.num] != null).length;
  const [ouvert, setOuvert] = useState<string | null>(() => (DEMO && typeof window !== "undefined" && window.location.search.includes("ouvert") ? classes[0]?.candidat.id ?? null : null));
  // En tête : le plus proche parmi les résultats solides (assez de questions communes) ; sinon le plus proche tout court.
  const solides = classes.filter((r) => r.fiable);
  const premier = solides[0] ?? classes[0], second = (solides.length ? solides : classes).filter((r) => r !== premier)[0];
  const coude = premier && second && (premier.score ?? 0) - (second.score ?? 0) <= 2;
  // Première découverte du résultat : révélation animée et confettis. Aux visites suivantes, affichage direct.
  const [fete] = useState(() => !e.vu);
  const calme = useReducedMotion();
  const anime = fete && !calme;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!e.vu) onVu(); }, []);
  const partager = async () => {
    const texte = "J'ai fait le quiz présidentielle 2027 de La politique, c'est simple : mes idées comparées aux positions des candidats, toutes sourcées. Et vous, de qui êtes-vous le plus proche ?";
    const url = `${window.location.origin}${PAGE}`;
    void mesurerAction("quiz_partage");
    try { if (navigator.share) await navigator.share({ title: "Quiz présidentielle 2027", text: texte, url }); else { await navigator.clipboard.writeText(`${texte} ${url}`); alert("Lien copié !"); } } catch { /* partage annulé */ }
  };
  return (
    <Cadre large>
      {fete && premier && <Confettis delai={650} />}
      <h1 className={`${TITRE} text-center text-5xl md:text-6xl`}>Votre <span className="text-accent">résultat</span></h1>
      <p className="mx-auto mt-3 max-w-xl text-center text-[15px] leading-relaxed text-muted-foreground">
        {repondues} réponses ({e.format === 30 ? "quiz express" : "quiz complet"}) comparées aux positions sourcées de {`${d.candidats.length} candidats`}. Ce n&apos;est pas une consigne de vote : ouvrez le détail pour vérifier chaque source.
      </p>

      {premier ? (
        <motion.section initial={anime ? { opacity: 0, y: 28, scale: 0.92 } : false} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 190, damping: 18, delay: 0.25 }}
          className="mx-auto mt-8 max-w-2xl overflow-hidden rounded-3xl border border-primary/30 bg-card shadow-md">
          <div className="bg-primary px-5 py-2.5 text-center text-[12px] font-black uppercase tracking-[0.18em] text-primary-foreground">{coude ? "Au coude-à-coude en tête" : "Le candidat le plus proche de vos réponses"}</div>
          <div className="flex flex-col items-center gap-4 p-6 text-center sm:flex-row sm:text-left">
            <Portrait c={premier.candidat} taille={96} />
            <div className="min-w-0 flex-1">
              <div className={`${TITRE} text-4xl`}>{premier.candidat.nom}</div>
              <div className="text-[14px] text-muted-foreground">{premier.candidat.parti}</div>
              {coude && second && <div className="mt-1 text-[13px] font-bold text-foreground">à égalité ou presque avec {second.candidat.nom} ({second.score} %)</div>}
            </div>
            <div className="text-center"><div className={`${TITRE} text-6xl tabular-nums text-accent`}><Compteur valeur={premier.score ?? 0} anime={anime} />%</div><div className="text-[12px] text-muted-foreground">d&apos;accord, sur {premier.communes} questions</div>{!premier.fiable && <div className="mt-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">résultat fragile</div>}</div>
          </div>
        </motion.section>
      ) : (
        <p className="mx-auto mt-6 max-w-xl rounded-2xl bg-amber-50 p-4 text-center text-[14px] text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          Aucun candidat ne peut être classé : il faut au moins {minCommunes(questions.length)} réponses communes avec un candidat. Vous avez beaucoup répondu « je ne sais pas » ? <button onClick={() => onRevoir(0)} className="font-bold underline">Revoir mes réponses</button>
        </p>
      )}

      <CeQuiAChange candidats={d.candidats} questions={questions} />
      {classes.length > 1 && <FaceAFace questions={d.questions} classes={classes} reponses={e.reponses} importantes={e.importantes} />}

      {classes.length > 0 && <h2 className={`${TITRE} mt-10 text-3xl`}>Tous les candidats</h2>}
      {classes.some((r) => !r.fiable) && <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">Un score calculé sur peu de questions est marqué « fragile » : on connaît moins de positions publiques et sourcées de ce candidat.</p>}
      <ol className="mt-3 grid gap-3">
        {classes.map((r, i) => <Ligne key={r.candidat.id} r={r} rang={i + 1} anime={anime} ouvert={ouvert === r.candidat.id} onOuvrir={() => setOuvert(ouvert === r.candidat.id ? null : r.candidat.id)} questions={questions} e={e} />)}
      </ol>
      {aPart.length > 0 && (
        <section className="mt-8 rounded-3xl border border-border bg-card p-5">
          <h2 className={`${TITRE} text-2xl`}>Pas assez de positions connues</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">Moins de {minCommunes(questions.length)} de vos réponses portent sur une position publique et sourcée de ces candidats : aucun score possible pour l&apos;instant.</p>
          <ul className="mt-3 flex flex-wrap gap-2">{aPart.map((r) => <li key={r.candidat.id} className="rounded-xl bg-muted px-3 py-1.5 text-[13px] font-bold text-foreground">{r.candidat.nom} <span className="font-normal text-muted-foreground">· {Math.round(r.couverture * 100)} % connues</span></li>)}</ul>
        </section>
      )}
      {declares && declares > d.candidats.length && (
        <p className="mt-4 text-center text-[13px] text-muted-foreground">{declares - d.candidats.length} autres candidats déclarés ne sont pas encore dans le quiz : ils arrivent dès que leurs positions sont vérifiées.</p>
      )}
      <Link href="/presidentielles-2027/enjeux/" className="mx-auto mt-8 flex min-h-[60px] max-w-2xl items-center justify-between gap-3 rounded-2xl border border-border bg-card px-5 py-3 text-[16px] font-bold leading-snug text-foreground">Vérifiez vous-même : les vrais chiffres, sujet par sujet <ArrowRight size={18} className="shrink-0" /></Link>
      <BriefEnUnClic />
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button onClick={partager} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 text-[14px] font-bold text-primary-foreground"><Share2 size={15} /> Partager le quiz</button>
        {e.format === 30 && <button onClick={() => onCommencer(100)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-card px-4 text-[14px] font-bold text-foreground">Affiner avec le quiz complet (100)</button>}
        <button onClick={() => onRevoir(0)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-card px-4 text-[14px] font-bold text-foreground">Revoir mes réponses</button>
        <button onClick={onRecommencer} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-[14px] font-bold text-muted-foreground hover:text-foreground"><RotateCcw size={15} /> Recommencer</button>
      </div>
      <p className="mt-6 text-center text-[13px] text-muted-foreground">Une position vous semble fausse ? <Link href="/contact/" className="font-bold text-foreground underline">Signalez-la</Link> : nous vérifions et corrigeons.</p>
      <Methode />
    </Cadre>
  );
}

function Portrait({ c, taille }: { c: CandidatQuiz; taille: number }) {
  const photo = vignetteWikimedia(c.photo, taille * 2);
  const initiales = c.nom.split(/\s+/).map((m) => m[0]).slice(-2).join("");
  return photo
    ? <img src={photo} alt={c.nom} width={taille} height={taille} className="shrink-0 rounded-full object-cover ring-2 ring-border" style={{ width: taille, height: taille }} />
    : <span className="flex shrink-0 items-center justify-center rounded-full bg-muted font-staatliches text-xl text-muted-foreground" style={{ width: taille, height: taille }}>{initiales}</span>;
}

function Ligne({ r, rang, anime, ouvert, onOuvrir, questions, e }: { r: Resultat; rang: number; anime: boolean; ouvert: boolean; onOuvrir: () => void; questions: QuestionQuiz[]; e: Etat }) {
  const c = r.candidat;
  const P = new Map(c.positions.map((x) => [x.q, x]));
  const detail = questions.filter((q) => P.has(q.num) && e.reponses[q.num] != null);
  const nomCourt = c.nom.split(" ").slice(-1)[0];
  return (
    <motion.li initial={anime ? { opacity: 0, y: 16 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.7 + Math.min(rang, 8) * 0.07 }}
      className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
      <button onClick={onOuvrir} aria-expanded={ouvert} className="flex w-full items-center gap-3 p-4 text-left sm:gap-4 md:p-5">
        <span className={`${TITRE} w-7 shrink-0 text-center text-3xl text-muted-foreground`}>{rang}</span>
        <Portrait c={c} taille={52} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-black text-foreground sm:text-[17px]">{c.nom}</span>
          <span className="block truncate text-[13px] text-muted-foreground">{c.parti}</span>
          <span className="mt-2 block h-2.5 overflow-hidden rounded-full bg-muted"><motion.span className="block h-full rounded-full bg-accent" initial={anime ? { width: "0%" } : false} animate={{ width: `${r.score ?? 0}%` }} transition={{ duration: 0.7, ease: "easeOut", delay: 0.8 + Math.min(rang, 8) * 0.07 }} /></span>
        </span>
        <span className="shrink-0 text-right"><span className={`${TITRE} block text-4xl`}>{r.score}%</span><span className="block text-[11px] text-muted-foreground">{r.communes} questions</span>{!r.fiable && <span className="block text-[10px] font-bold text-amber-700 dark:text-amber-300">fragile</span>}</span>
        <ChevronDown size={18} className={`shrink-0 text-muted-foreground transition ${ouvert ? "rotate-180" : ""}`} />
      </button>
      {ouvert && (
        <div className="border-t border-border p-4 md:p-5">
          {r.parTheme.length > 0 && (
            <>
              <h3 className="text-[12px] font-black uppercase tracking-wider text-muted-foreground">Par thème</h3>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2 sm:gap-x-6">
                {r.parTheme.map((t) => (
                  <div key={t.theme} className="flex items-center gap-2 text-[13px]"><span className="w-[46%] shrink-0 leading-tight text-muted-foreground sm:w-44">{t.theme}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${t.score}%` }} /></span><span className="w-10 text-right font-bold text-foreground">{t.score}%</span></div>
                ))}
              </div>
            </>
          )}
          <h3 className="mt-5 text-[12px] font-black uppercase tracking-wider text-muted-foreground">Question par question</h3>
          <ul className="mt-1 divide-y divide-border">
            {detail.map((q) => {
              const x = P.get(q.num)!; const u = e.reponses[q.num] as number; const ecart = Math.abs(u - x.p);
              return (
                <li key={q.num} className="py-3">
                  <div className="text-[14px] font-bold text-foreground">{q.affirmation}</div>
                  <div className="mt-1.5 flex flex-wrap gap-2 text-[12px]">
                    <span className="rounded-lg bg-muted px-2 py-0.5 text-foreground">Vous : <b>{libelle(u)}</b>{e.importantes.includes(q.num) ? " ★" : ""}</span>
                    <span className={`rounded-lg px-2 py-0.5 ${ecart <= 1 ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200" : ecart >= 3 ? "bg-rose-100 text-rose-900 dark:bg-rose-500/15 dark:text-rose-200" : "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"}`}>{nomCourt} : <b>{libelle(x.p)}</b></span>
                  </div>
                  {x.e && <p className="mt-2 text-[13px] leading-relaxed text-foreground">{x.e}</p>}
                  <blockquote className="mt-1.5 border-l-2 border-accent pl-3 text-[13px] italic leading-relaxed text-muted-foreground">« {x.x} »</blockquote>
                  <a href={x.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[12px] font-bold text-foreground underline">
                    {x.t === "programme" ? "Programme officiel" : x.t === "vote" ? "Vote officiel" : "Déclaration publique"} · {domaine(x.url)} <ExternalLink size={11} />
                  </a>
                </li>
              );
            })}
          </ul>
          <Link href={`/presidentielles-2027/?candidat=${c.slug}`} className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold text-foreground underline">Voir sa fiche et tout son programme <ArrowRight size={13} /></Link>
          {c.photo_credit && <div className="mt-2 text-[11px] text-muted-foreground">Photo : {c.photo_credit}</div>}
        </div>
      )}
    </motion.li>
  );
}

/** Le score qui monte de 0 jusqu'à sa valeur, une seule fois. */
function Compteur({ valeur, anime }: { valeur: number; anime: boolean }) {
  const [n, setN] = useState(anime ? 0 : valeur);
  useEffect(() => {
    if (!anime) return;
    const course = animate(0, valeur, { duration: 0.9, delay: 0.45, ease: "easeOut", onUpdate: (v) => setN(Math.round(v)) });
    return () => course.stop();
  }, [anime, valeur]);
  return <>{anime ? n : valeur}</>;
}

/* ───────── Méthode ───────── */
function Methode() {
  return (
    <details id="methode" className="mt-12 rounded-3xl border border-border bg-card p-5 text-[14px] leading-relaxed text-muted-foreground">
      <summary className="cursor-pointer text-[15px] font-black text-foreground">Comment le résultat est calculé</summary>
      <ul className="mt-3 list-disc space-y-1.5 pl-5">
        <li><b className="text-foreground">Les positions des candidats</b> viennent de leur programme officiel, de leurs votes de parlementaires ou de leurs déclarations publiques. Chacune a une citation exacte et un lien. Une IA propose, un programme vérifie que la citation figure mot pour mot dans la source et qu&apos;elle est bien du candidat, puis notre équipe relit chaque candidat avant de le publier.</li>
        <li><b className="text-foreground">Rien n&apos;est deviné.</b> Sans source claire, la position est « inconnue » et la question ne compte pas pour ce candidat. On ne déduit jamais une position de la famille politique.</li>
        <li><b className="text-foreground">Le score</b> : sur chaque question, l&apos;écart entre votre réponse et la position du candidat donne une proximité de 0 à 100 % (même réponse = 100 %, opposés = 0 %). Le score est la moyenne sur les questions où vous et lui avez une position ; une question « importante pour moi » compte double.</li>
        <li><b className="text-foreground">Classement</b> : tous les candidats sont classés, chacun sur les questions où sa position publique est connue et sourcée (le nombre est affiché). Sous 12 questions communes (25 sur le quiz complet), le résultat est marqué « fragile » et ne peut pas être mis en tête.</li>
        <li><b className="text-foreground">Vie privée</b> : le calcul se fait dans votre navigateur. Le compte gratuit sert seulement à afficher le résultat : vos réponses et votre résultat ne sont ni envoyés ni enregistrés (ils restent sur votre appareil pour reprendre plus tard ; « Recommencer » les efface).</li>
      </ul>
    </details>
  );
}

/* ───────── Données de démonstration (développement seulement) ───────── */
function donneesDemo(questions: QuestionQuiz[]): DonneesQuiz {
  const noms = [["Candidate Alpha", "Parti démo A"], ["Candidat Bêta", "Parti démo B"], ["Candidate Gamma", "Parti démo C"], ["Candidat Delta", "Parti démo D"], ["Candidat Epsilon", "Parti démo E"], ["Candidate Zêta", "Parti démo F"]];
  const vals: (-2 | -1 | 1 | 2)[] = [2, 1, -1, -2];
  const candidats: CandidatQuiz[] = noms.map(([nom, parti], k) => ({
    id: `demo-${k}`, slug: `demo-${k}`, nom, parti, photo: null, photo_credit: null,
    positions: questions.filter((q) => (q.num * (k + 3)) % 10 < (k === 5 ? 3 : 8)).map((q) => ({
      q: q.num, p: vals[(q.num + k * 3) % 4], t: (["programme", "vote", "declaration"] as const)[(q.num + k) % 3],
      url: "https://www.example.org/source", x: "Citation de démonstration, copiée mot pour mot depuis la source officielle du candidat.", e: "Explication de démonstration.",
    })),
  }));
  return { questions, candidats, maj_le: null };
}
