"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { X, Loader2, ShieldCheck, Crown, ScrollText, Vote, BellRing, Mail, Landmark, Sparkles, Check, ArrowRight, Search, Users, PenLine, Newspaper, LineChart, Scale, MessagesSquare, type LucideIcon } from "lucide-react";
import { api } from "@/lib/api";
import { mesurerAction } from "@/lib/mesure";

/**
 * Dernière étape avant Stripe (C. conso. L221-5, L221-25) : récapitulatif de l'offre,
 * acceptation des CGV, et demande expresse d'accès immédiat — sans elle, le service ne
 * pourrait commencer qu'après les 14 jours de rétractation. L'accord est daté en base.
 *
 * Sans compte (18/11/2026) : on paie directement. Avant, la fenêtre demandait de se connecter
 * d'abord et renvoyait vers /login sans retour au paiement : sur 14 visiteurs partis de l'offre
 * vers la connexion, aucun n'est revenu payer. Le paiement crée désormais le compte (webhook
 * Stripe → compteDeLAcheteur) avec l'adresse saisie chez Stripe ; l'accord est gardé dans le
 * navigateur et versé au compte à la première connexion (api.verserAccordEnAttente).
 *
 * Premium (22/11/2026) : la fenêtre s'ouvre aussi depuis la carte « Essai gratuit » de
 * l'accueil, sans passer par /premium. Elle montre donc d'abord ce que l'abonnement apporte,
 * avec de vraies captures du site (public/premium-apercu, tirées des captures des vidéos de
 * l'offre). Le récapitulatif légal, lui, est inchangé.
 *
 * Pro (02/12/2026, demande d'Hippolyte) : même fenêtre, en version Pro — film de 40 s sans son (loupes de lecture) tourné
 * avec de vraies captures de l'espace Pro (motion-lpcs, composition PubProSite), pastilles synchronisées,
 * captures de repli (public/pro-apercu). Pas d'essai gratuit pour le Pro : le prix est dû à la souscription.
 * Exception (07/12/2026) : le lien du post LinkedIn (/premium/?essai=pro14) ouvre cette fenêtre en « essai 14 jours »
 * (prop `essai`), payée par une session Stripe créée par la fonction essai-pro (essai inscrit dans l'abonnement).
 */
type Props = {
  cle: "elite" | "pro"; offre: string; prix: string; periode: "mois" | "an"; userId: string | null;
  onFermer: () => void; onContinuer: (email?: string) => void | Promise<string | void>;
  /** Essai gratuit de N jours (lien du post LinkedIn « Pro 14 jours », 07/12/2026) : rien n'est prélevé pendant l'essai. */
  essai?: number;
};

export default function AccordAchat(props: Props) {
  const { onFermer } = props;
  // Fenêtre au premier plan : la page ne défile plus derrière, Échap ferme.
  useEffect(() => {
    const avant = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const touche = (e: KeyboardEvent) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", touche);
    return () => { document.documentElement.style.overflow = avant; window.removeEventListener("keydown", touche); };
  }, [onFermer]);

  if (props.cle === "elite") return <FenetrePremium {...props} />;
  if (props.cle === "pro") return <FenetrePro {...props} />;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="accord-titre" className="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center" onClick={onFermer}>
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 text-slate-800 shadow-2xl dark:bg-slate-900 dark:text-slate-200" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h2 id="accord-titre" className="text-lg font-black text-slate-900 dark:text-white">Votre abonnement {props.offre}</h2>{" "}
          <button onClick={onFermer} aria-label="Fermer" className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
        </div>{" "}
        <Formulaire {...props} />
      </div>
    </div>
  );
}

/* ─────────────────────────── Le récapitulatif légal et l'accord ─────────────────────────── */

function Formulaire({ cle, offre, prix, periode, userId, onContinuer, premium = false, essai }: Props & { premium?: boolean }) {
  const pro = cle === "pro" && premium;   // la vitrine Pro : bouton et accents violets
  const [cgv, setCgv] = useState(false);
  const [immediat, setImmediat] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState(false);
  // Essai sans carte (08/12/2026) : plus de page Stripe ; l'adresse est saisie ici, l'essai est créé côté serveur.
  const [email, setEmail] = useState("");
  const [refus, setRefus] = useState<string | null>(null);
  const emailOk = !essai || !!userId || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

  const continuer = async () => {
    setEnvoi(true); setErreur(false); setRefus(null);
    try {
      await api.enregistrerAccordAchat(offre, periode === "an" ? "annuel" : "mensuel");
      const r = await onContinuer(essai && !userId ? email.trim() : undefined);
      if (typeof r === "string") { setRefus(r); setEnvoi(false); }
    }
    catch { setErreur(true); setEnvoi(false); }
  };
  // Un membre pas encore connecté : il se connecte et retrouve cette même fenêtre.
  // Essai par lien : on revient sur ce même lien (?essai=…) pour retrouver la fenêtre d'essai.
  const suite = essai && typeof window !== "undefined" ? `/premium/${window.location.search}` : `/premium/?commande=${cle}${periode === "an" ? "&annuel=1" : ""}`;
  const pret = cgv && immediat && emailOk && !envoi;

  return (
    <>
      <ul className={`mt-3 space-y-1.5 leading-relaxed ${premium ? "text-[13px] text-slate-600 dark:text-slate-400" : "text-sm"}`}>
        {cle === "elite"
          ? <li><strong className="text-slate-900 dark:text-white">7 jours d&apos;essai gratuit</strong>, puis <strong className="text-slate-900 dark:text-white">{prix} TTC par {periode}</strong>. Rien n&apos;est prélevé si vous résiliez pendant l&apos;essai.</li>
          : essai
            ? <li><strong className="text-slate-900 dark:text-white">{essai} jours d&apos;essai gratuit, sans carte bancaire.</strong> Rien ne vous sera prélevé : à la fin de l&apos;essai, l&apos;accès s&apos;arrête de lui-même, sauf si vous choisissez de vous abonner ({prix} TTC par {periode}, sans engagement).</li>
            : <li><strong>{prix} TTC par {periode}</strong>, prélevé à la souscription puis à chaque échéance.</li>}{" "}
        {!essai && <><li>Renouvellement automatique chaque {periode === "an" ? "année" : "mois"}, au même prix, jusqu&apos;à résiliation.</li>{" "}
        <li>Résiliable à tout moment en ligne, depuis votre espace ; effet à la fin de la période payée.</li>{" "}</>}
        {!userId && <li>Pas besoin de compte : il est créé avec l&apos;adresse e-mail saisie {essai ? "ci-dessous" : "au paiement"}.</li>}
      </ul>{" "}

      {essai && !userId && (
        <label className="mt-4 block text-sm">
          <span className="font-bold text-slate-900 dark:text-white">Votre adresse e-mail</span>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" inputMode="email" placeholder="vous@exemple.fr"
            className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-[16px] text-slate-900 placeholder-slate-400 focus:border-fuchsia-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
        </label>
      )}

      <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm leading-snug">
        <input type="checkbox" checked={cgv} onChange={e => setCgv(e.target.checked)} className={`mt-0.5 h-4 w-4 shrink-0 ${pro ? "accent-fuchsia-600" : "accent-amber-500"}`} />{" "}
        <span>J&apos;ai lu et j&apos;accepte les <Link href="/cgv" target="_blank" className="font-bold underline">conditions générales de vente</Link> et la <Link href="/confidentialite" target="_blank" className="font-bold underline">politique de confidentialité</Link>.</span>
      </label>{" "}
      <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm leading-snug">
        <input type="checkbox" checked={immediat} onChange={e => setImmediat(e.target.checked)} className={`mt-0.5 h-4 w-4 shrink-0 ${pro ? "accent-fuchsia-600" : "accent-amber-500"}`} />{" "}
        <span>Je demande à accéder à l&apos;offre dès maintenant, avant la fin du délai de rétractation de 14 jours. Si je me rétracte
          pendant ce délai, je serai remboursé déduction faite des jours déjà écoulés.</span>
      </label>{" "}

      {erreur && <p className="mt-3 text-sm text-rose-600 dark:text-rose-400">Votre accord n&apos;a pas pu être enregistré. Réessayez dans un instant.</p>}{" "}
      {refus && <p className="mt-3 text-sm font-semibold text-rose-600 dark:text-rose-400">{refus}</p>}{" "}

      <button onClick={continuer} disabled={!pret}
        className={`mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-4 text-sm font-black uppercase tracking-widest transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40 ${pro
          ? `bg-gradient-to-r from-fuchsia-500 via-purple-600 to-violet-700 text-white ${pret ? "sword-shine shadow-[0_12px_34px_-8px_rgba(192,38,211,0.7)]" : ""}`
          : `bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-slate-950 ${premium && pret ? "sword-shine shadow-[0_12px_34px_-8px_rgba(245,158,11,0.7)]" : ""}`}`}>
        {envoi ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />} {cle === "elite" ? (premium ? "Démarrer mes 7 jours gratuits" : "Démarrer l'essai gratuit") : essai ? `Démarrer mes ${essai} jours gratuits` : "Continuer vers le paiement"}
      </button>{" "}
      {premium && essai && !userId && cgv && immediat && !emailOk && <p className="mt-2 text-center text-[11px] font-semibold text-fuchsia-700 dark:text-fuchsia-300">Saisissez votre adresse e-mail pour démarrer.</p>}
      {premium && !cgv && !immediat && <p className={`mt-2 text-center text-[11px] font-semibold ${pro ? "text-fuchsia-700 dark:text-fuchsia-300" : "text-amber-700 dark:text-amber-300"}`}>Cochez les deux cases pour continuer.</p>}
      <p className="mt-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
        {essai
          ? <>Aucune carte bancaire : seulement votre adresse e-mail. Rien ne vous sera jamais prélevé.</>
          : <>Vous validerez la commande, avec obligation de paiement, sur la page sécurisée de Stripe.</>}
      </p>{" "}

      {!userId && (
        <p className="mt-4 border-t border-slate-100 pt-4 text-center text-[13px] text-slate-600 dark:border-slate-800 dark:text-slate-400">
          Vous avez déjà un compte ?{" "}
          <Link href={`/login/?suite=${encodeURIComponent(suite)}`} onClick={() => { void mesurerAction("achat_connexion"); }}
            className="font-bold text-slate-900 underline underline-offset-2 dark:text-white">Connectez-vous d&apos;abord</Link>
          {" "}pour y rattacher l&apos;abonnement.
        </p>
      )}
    </>
  );
}

/* ─────────────────────────── Premium : la vitrine, puis l'accord ─────────────────────────── */

// Chaque ligne correspond à un verrou réel du site (voir COMPARATIF dans app/premium/page.tsx) ;
// chaque image est une capture réelle de l'interface d'un membre Premium.
const ATOUTS: { id: string; court: string; Icone: LucideIcon; titre: string; texte: string; image: string; alt: string }[] = [
  { id: "loi", court: "Lois", Icone: ScrollText, titre: "Chaque loi, analysée en détail",
    texte: "Toutes les mesures, une par une : ce qui existait avant, ce qui change, les chiffres clés, qui est concerné et quand ça s'applique.",
    image: "/premium-apercu/loi.webp", alt: "Analyse détaillée d'une loi : chaque mesure avec la situation avant et ce qui change" },
  { id: "vote", court: "Votes", Icone: Vote, titre: "Chaque vote décrypté",
    texte: "Comment a voté chaque groupe, scrutin par scrutin, et ce que votaient vos élus.",
    image: "/premium-apercu/vote.webp", alt: "Détail d'un scrutin : le vote de chaque groupe de l'Assemblée" },
  { id: "elus", court: "Élus suivis", Icone: BellRing, titre: "Vos élus suivis",
    texte: "Suivez vos députés, sénateurs et candidats : une alerte à chacun de leurs votes, réunies dans votre espace.",
    image: "/premium-apercu/alertes.webp", alt: "Espace Premium : les alertes sur les votes des élus suivis" },
  { id: "mail", court: "E-mails", Icone: Mail, titre: "Un e-mail à chaque texte voté",
    texte: "Le résultat, le vote de chaque groupe, de vos élus et de vos partis, dès que le scrutin officiel est publié.",
    image: "/premium-apercu/mail.webp", alt: "E-mail d'alerte reçu après le vote d'un texte" },
  { id: "budget", court: "Budget", Icone: Landmark, titre: "Le budget de l'État décrypté",
    texte: "Le projet de loi de finances en détail : les grands chiffres, ce qui augmente, ce qui baisse, comparé aux années précédentes.",
    image: "/premium-apercu/budget.webp", alt: "Budget 2027 décrypté : l'essentiel en un coup d'œil" },
];
const AUSSI = ["Le face-à-face des candidats et votre dossier avant le vote en PDF", "Les alertes sur vos candidats", "Les auditions des ministres résumées", "Des alertes sur votre territoire"];
const ROTATION_MS = 4500;

/**
 * Publicité Premium (23/11/2026) : film de 20 s, sans son, en 16:9 pour ce cadre (ordinateur et
 * téléphone), tourné avec de vraies captures du site (projet motion-lpcs, composition PubPremiumSite).
 * Les pastilles suivent le film ; un clic sur une pastille y saute. En cas d'échec de lecture,
 * on revient au diaporama de captures.
 */
const VIDEO = { src: "/premium-apercu/pub-premium.mp4", affiche: "/premium-apercu/pub-premium.jpg" };
const DEBUTS = [2.1, 5.0, 8.0, 11.0, 14.0];   // secondes : Lois, Votes, Élus suivis, E-mails, Budget
// À partir de 17 s : la scène « espace Premium » puis la conclusion — aucune pastille, légende dédiée.
const atoutAuTemps = (t: number) => (t < 5 ? 0 : t < 8 ? 1 : t < 11 ? 2 : t < 14 ? 3 : t < 17 ? 4 : -1);
const ESPACE = { id: "espace", court: "Espace", Icone: Crown, titre: "Tout, centralisé dans votre espace Premium",
  texte: "Vos alertes, vos élus, vos lois et votre territoire, au même endroit.", image: "/premium-apercu/alertes.webp", alt: "Mon espace Premium" };

function FenetrePremium(props: Props) {
  const { onFermer, prix } = props;
  const [actif, setActif] = useState(0);
  const [auto, setAuto] = useState(true);
  const video = useRef<HTMLVideoElement>(null);
  const [videoOk, setVideoOk] = useState(true);
  useEffect(() => {
    if (!auto || videoOk) return;
    const t = setTimeout(() => setActif(a => (a + 1) % ATOUTS.length), ROTATION_MS);
    return () => clearTimeout(t);
  }, [actif, auto, videoOk]);
  const choisir = (i: number) => {
    setAuto(false); setActif(i);
    const v = video.current;
    if (videoOk && v) { v.currentTime = DEBUTS[i] + 0.2; void v.play().catch(() => {}); }
  };
  const a = actif >= 0 ? ATOUTS[actif] : ESPACE;
  const offre = useRef<HTMLElement>(null);
  const [offreVue, setOffreVue] = useState(false);
  useEffect(() => {
    const el = offre.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setOffreVue(e.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="accord-titre"
      className="fixed inset-0 z-[200] flex items-end justify-center bg-slate-950/75 backdrop-blur-md sm:items-center sm:p-4" onClick={onFermer}>
      <motion.div initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.28, ease: "easeOut" }}
        className="relative w-full max-w-5xl overflow-hidden rounded-t-[28px] bg-white shadow-[0_40px_120px_-20px_rgba(0,0,0,0.6)] ring-1 ring-amber-300/40 dark:bg-slate-900 sm:rounded-[28px]"
        onClick={e => e.stopPropagation()}>
        {/* La croix reste en place : elle est hors de la zone qui défile. */}
        <button onClick={onFermer} aria-label="Fermer"
          className="absolute right-3 top-3 z-30 rounded-full bg-slate-900/40 p-1.5 text-white/90 backdrop-blur transition hover:bg-slate-900/60 hover:text-white md:bg-slate-900/5 md:text-slate-500 md:hover:bg-slate-900/10 md:hover:text-slate-800 dark:md:text-slate-400">
          <X size={18} />
        </button>
        {/* Un seul défilement pour toute la fenêtre (23/11/2026) : avant, chaque colonne défilait
            seule dans une hauteur bloquée, et le bas du formulaire devenait inaccessible. */}
        <div className="grid max-h-[94dvh] overflow-y-auto overscroll-contain scroll-smooth scrollbar-hide md:grid-cols-[1.3fr_1fr]">

        {/* ═════ La vitrine ═════ */}
        <section className="relative overflow-hidden bg-[#0a0f1f] px-5 pb-6 pt-6 text-white md:px-8 md:py-8">
          <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-amber-500/25 blur-[90px]" />
          <div aria-hidden className="pointer-events-none absolute -bottom-32 right-0 h-72 w-72 rounded-full bg-yellow-300/10 blur-[100px]" />
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:32px_32px]" />

          <div className="relative">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-gradient-to-r from-amber-300/15 to-yellow-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.22em] text-amber-200">
              <Crown size={12} className="text-amber-300" /> Premium
            </span>
            <h2 id="accord-titre" className="mt-3 font-staatliches text-[2.2rem] uppercase leading-[0.9] tracking-tight md:text-[2.6rem]">
              Comprenez <span className="bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-transparent">vraiment</span> la politique.
            </h2>
            <p className="mt-2 max-w-md text-[14px] leading-relaxed text-slate-300">Ce que vous débloquez dès aujourd&apos;hui, gratuitement pendant 7 jours :</p>

            {/* Les atouts : une pastille par fonction, qui montre sa capture */}
            <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Fonctions Premium">
              {ATOUTS.map((x, i) => {
                const on = i === actif;
                return (
                  <button key={x.id} type="button" role="tab" aria-selected={on} onClick={() => choisir(i)}
                    className={`relative inline-flex items-center gap-1.5 overflow-hidden rounded-full px-3 py-1.5 text-[12.5px] font-bold transition ${on ? "bg-gradient-to-r from-amber-300 to-yellow-500 text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.4)]" : "bg-white/[0.06] text-slate-200 ring-1 ring-inset ring-white/10 hover:bg-white/[0.1]"}`}>
                    <x.Icone size={14} /> {x.court}
                    {on && auto && !videoOk && (
                      <motion.span key={`p${actif}`} aria-hidden className="absolute bottom-0 left-0 h-[2px] bg-slate-950/40"
                        initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: ROTATION_MS / 1000, ease: "linear" }} />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Le film Premium (16:9), et sa légende synchronisée */}
            <div className="relative mt-4">
              <div aria-hidden className="absolute -inset-3 rounded-[22px] bg-gradient-to-br from-amber-300/30 via-amber-500/10 to-transparent blur-xl" />
              <div className="relative overflow-hidden rounded-2xl border border-amber-300/25 bg-[#0a0f1f] shadow-2xl">
                <div className="relative aspect-[16/9]">
                  {videoOk ? (
                    <video ref={video} src={VIDEO.src} poster={VIDEO.affiche} autoPlay muted loop playsInline preload="auto"
                      aria-label="Ce que débloque Premium : analyses des lois, votes décryptés, élus suivis, alertes par e-mail, budget de l'État"
                      onTimeUpdate={e => setActif(atoutAuTemps(e.currentTarget.currentTime))}
                      onError={() => setVideoOk(false)}
                      className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <AnimatePresence mode="wait">
                      <motion.img key={a.id} src={a.image} alt={a.alt} loading="eager"
                        initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}
                        className="absolute inset-0 h-full w-full bg-white object-cover object-top" />
                    </AnimatePresence>
                  )}
                </div>
              </div>
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={a.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
                className="mt-4 flex min-h-[72px] items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-yellow-500 text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.4)]"><a.Icone size={17} /></span>
                <span>
                  <span className="block text-[16px] font-black leading-snug text-white">{a.titre}</span>
                  <span className="mt-0.5 block text-[13px] leading-relaxed text-slate-400">{a.texte}</span>
                </span>
              </motion.div>
            </AnimatePresence>
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-400">
              <span className="font-bold text-amber-200/90">Et aussi</span>
              {AUSSI.map(x => <span key={x} className="inline-flex items-center gap-1"><Check size={12} className="text-amber-300" /> {x}</span>)}
            </p>
          </div>
        </section>

        {/* ═════ L'offre et l'accord ═════ */}
        <section ref={offre} className="flex flex-col p-6 md:p-8">
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Votre essai Premium</p>
          <div className="mt-3 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-yellow-50/40 p-4 dark:border-amber-400/30 dark:from-amber-400/10 dark:to-transparent">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[12px] font-bold text-slate-500 dark:text-slate-400">Aujourd&apos;hui</p>
                <p className="font-staatliches text-5xl leading-none text-slate-900 dark:text-white">0 €</p>
              </div>
              <div className="text-right">
                <p className="text-[12px] font-bold text-slate-500 dark:text-slate-400">Après 7 jours</p>
                <p className="text-[15px] font-black text-slate-900 dark:text-white">{prix} <span className="text-[12px] font-semibold text-slate-500">/ mois</span></p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-amber-200/70 pt-3 text-[12px] font-semibold text-slate-700 dark:border-amber-400/20 dark:text-slate-300">
              <span className="inline-flex items-center gap-1"><Sparkles size={12} className="text-amber-500" /> Accès immédiat</span>
              <span className="inline-flex items-center gap-1"><Check size={12} className="text-amber-500" /> Sans engagement</span>
              <span className="inline-flex items-center gap-1"><ShieldCheck size={12} className="text-amber-500" /> Paiement Stripe</span>
            </div>
          </div>
          <Formulaire {...props} premium />
          {/* Tous les boutons d'abonnement ouvrent cette fenêtre : l'offre Pro reste à un clic. */}
          <a data-offre-lien="page" href="/premium/?offres=1"
            className="mt-4 text-center text-[12px] font-bold text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-white">
            Comparer avec l&apos;offre Pro →
          </a>
        </section>

        {/* Téléphone : la vitrine est longue, l'essai reste à portée de pouce jusqu'à l'offre. */}
        {!offreVue && (
          <div className="sticky bottom-0 z-10 col-span-full border-t border-amber-300/30 bg-[#0a0f1f]/95 p-3 backdrop-blur md:hidden">
            <button type="button" onClick={() => offre.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="sword-shine flex w-full items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 px-5 py-3.5 text-slate-950 shadow-[0_10px_30px_-8px_rgba(245,158,11,0.7)]">
              <span className="text-left"><span className="block text-[11px] font-bold opacity-70">Aujourd&apos;hui</span><span className="font-staatliches text-2xl leading-none">0 €</span></span>
              <span className="inline-flex items-center gap-1.5 text-[13px] font-black uppercase tracking-wider">Démarrer l&apos;essai <ArrowRight size={16} /></span>
            </button>
          </div>
        )}
        </div>
      </motion.div>
    </div>
  );
}

/* ─────────────────────────── Pro : la vitrine, puis l'accord ─────────────────────────── */

// Chaque ligne correspond à une fonction réelle de l'espace Pro (COMPARATIF de app/premium/page.tsx) ;
// chaque image est une capture réelle de l'espace d'un membre Pro (relevée le 17/11/2026).
const ATOUTS_PRO: { id: string; court: string; Icone: LucideIcon; titre: string; texte: string; image: string; alt: string }[] = [
  { id: "veilles", court: "Veilles", Icone: Search, titre: "Votre sujet, surveillé",
    texte: "Décrivez un sujet en une phrase : chaque heure, il est cherché dans les amendements, les commissions, les débats, les questions au Gouvernement et le Journal officiel.",
    image: "/pro-apercu/veilles.jpg", alt: "Mes veilles : un sujet décrit en une phrase et ses mots-clés" },
  { id: "commissions", court: "Commissions", Icone: Users, titre: "Chaque commission, décryptée",
    texte: "Les réunions de l'Assemblée et du Sénat, une par une : ce qu'il faut retenir, les positions, les chiffres avancés et le compte rendu intégral.",
    image: "/pro-apercu/commissions.jpg", alt: "Le suivi des commissions : l'analyse d'une réunion" },
  { id: "amendements", court: "Amendements", Icone: PenLine, titre: "Les amendements, heure par heure",
    texte: "Auteur, groupe, article visé et sort de chaque amendement, relevés toutes les heures, avec le vote de vos élus.",
    image: "/pro-apercu/amendements.jpg", alt: "Les amendements déposés, filtrés par texte et par groupe" },
  { id: "explorer", court: "Explorer IA", Icone: Sparkles, titre: "Une question, une réponse sourcée",
    texte: "Posez une question comme à un analyste : la réponse est rédigée uniquement à partir des débats, des questions au Gouvernement, des amendements et des textes, chaque phrase renvoyant à sa source.",
    image: "/pro-apercu/explorer.jpg", alt: "Explorer IA : une question sur l'aide à l'embauche des apprentis et sa réponse sourcée" },
  { id: "poids", court: "Qui pèse", Icone: Scale, titre: "Qui pèse sur chaque sujet",
    texte: "Les parlementaires les plus actifs sur un sujet, d'après leurs actes : interventions, questions, amendements déposés et adoptés. Et le poids de chaque groupe.",
    image: "/pro-apercu/poids.jpg", alt: "Qui pèse sur ce sujet : le classement des parlementaires et le poids des groupes" },
  { id: "debats", court: "Débats", Icone: MessagesSquare, titre: "Qui a dit quoi en séance",
    texte: "Chaque prise de parole à l'Assemblée depuis 2024, tirée des comptes rendus officiels : cherchez un mot, voyez qui en parle le plus.",
    image: "/pro-apercu/debats.jpg", alt: "Qui a dit quoi en séance : les prises de parole sur l'apprentissage" },
  { id: "mails", court: "E-mails", Icone: Mail, titre: "Votre veille, dans vos e-mails",
    texte: "Des e-mails à la carte, rubrique par rubrique, chaque jour ou chaque semaine : commissions, lois, Journal officiel, élus suivis, votes.",
    image: "/pro-apercu/emails.jpg", alt: "Mes e-mails Pro : les rubriques à la carte" },
  { id: "jo", court: "Journal officiel", Icone: Newspaper, titre: "Le Journal officiel, chaque matin",
    texte: "Le numéro du jour expliqué et cherchable, et les décrets d'application suivis loi par loi, jusqu'à leur parution.",
    image: "/pro-apercu/jo.jpg", alt: "Le Journal officiel du jour, résumé" },
];
const AUSSI_PRO = ["Tout sur un sujet", "Réseaux et temps de parole des candidats", "Questions écrites et déclarations HATVP", "Export CSV"];
// Nouveau nom à chaque version du film : un navigateur qui garde l'ancienne en cache désynchroniserait les pastilles.
const VIDEO_PRO = { src: "/pro-apercu/pub-pro-40s-v2.mp4", affiche: "/pro-apercu/pub-pro-40s-v2.jpg" };
// secondes (film de 39,6 s, loupes de lecture « soyeuses ») : Veilles, Commissions, Amendements, Explorer IA, Qui pèse, Débats,
// E-mails, Journal officiel ; à partir de 33,6 s, l'espace Pro puis la conclusion (repères T_PUB_PRO de motion-lpcs ÷ 30).
const DEBUTS_PRO = [2.07, 5.97, 9.9, 13.8, 18.03, 21.67, 25.4, 28.73];
const FIN_ATOUTS_PRO = 33.63;
const atoutProAuTemps = (t: number) => { const i = DEBUTS_PRO.findIndex((d, k) => t < (DEBUTS_PRO[k + 1] ?? FIN_ATOUTS_PRO)); return t < FIN_ATOUTS_PRO ? Math.max(0, i) : -1; };
const ESPACE_PRO = { id: "espace", court: "Espace", Icone: LineChart, titre: "Tout, centralisé dans votre espace Pro",
  texte: "Le point du jour, vos veilles, vos alertes et tous les outils, au même endroit.", image: "/pro-apercu/espace.jpg", alt: "Mon espace Pro" };

function FenetrePro(props: Props) {
  const { onFermer, prix, periode, essai } = props;
  const [actif, setActif] = useState(0);
  const [auto, setAuto] = useState(true);
  const video = useRef<HTMLVideoElement>(null);
  const [videoOk, setVideoOk] = useState(true);
  useEffect(() => {
    if (!auto || videoOk) return;
    const t = setTimeout(() => setActif(a => (a + 1) % ATOUTS_PRO.length), ROTATION_MS);
    return () => clearTimeout(t);
  }, [actif, auto, videoOk]);
  const choisir = (i: number) => {
    setAuto(false); setActif(i);
    const v = video.current;
    if (videoOk && v) { v.currentTime = DEBUTS_PRO[i] + 0.2; void v.play().catch(() => {}); }
  };
  const a = actif >= 0 ? ATOUTS_PRO[actif] : ESPACE_PRO;
  const offre = useRef<HTMLElement>(null);
  const [offreVue, setOffreVue] = useState(false);
  useEffect(() => {
    const el = offre.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setOffreVue(e.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="accord-titre"
      className="fixed inset-0 z-[200] flex items-end justify-center bg-slate-950/75 backdrop-blur-md sm:items-center sm:p-4" onClick={onFermer}>
      <motion.div initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.28, ease: "easeOut" }}
        className="relative w-full max-w-5xl overflow-hidden rounded-t-[28px] bg-white shadow-[0_40px_120px_-20px_rgba(0,0,0,0.6)] ring-1 ring-fuchsia-400/40 dark:bg-slate-900 sm:rounded-[28px]"
        onClick={e => e.stopPropagation()}>
        <button onClick={onFermer} aria-label="Fermer"
          className="absolute right-3 top-3 z-30 rounded-full bg-slate-900/40 p-1.5 text-white/90 backdrop-blur transition hover:bg-slate-900/60 hover:text-white md:bg-slate-900/5 md:text-slate-500 md:hover:bg-slate-900/10 md:hover:text-slate-800 dark:md:text-slate-400">
          <X size={18} />
        </button>
        <div className="grid max-h-[94dvh] overflow-y-auto overscroll-contain scroll-smooth scrollbar-hide md:grid-cols-[1.3fr_1fr]">

        {/* ═════ La vitrine ═════ */}
        <section className="relative overflow-hidden bg-[#0a0f1f] px-5 pb-6 pt-6 text-white md:px-8 md:py-8">
          <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-fuchsia-500/25 blur-[90px]" />
          <div aria-hidden className="pointer-events-none absolute -bottom-32 right-0 h-72 w-72 rounded-full bg-violet-500/15 blur-[100px]" />
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:32px_32px]" />

          <div className="relative">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-300/40 bg-gradient-to-r from-fuchsia-400/15 to-violet-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.22em] text-fuchsia-200">
              <LineChart size={12} className="text-fuchsia-300" /> Pro{essai ? ` · Essai gratuit ${essai} jours` : ""}
            </span>
            <h2 id="accord-titre" className="mt-3 font-staatliches text-[2.2rem] uppercase leading-[0.9] tracking-tight md:text-[2.6rem]">
              Ne ratez <span className="bg-gradient-to-b from-fuchsia-100 via-fuchsia-300 to-violet-400 bg-clip-text text-transparent">plus rien</span> du Parlement.
            </h2>
            <p className="mt-2 max-w-md text-[14px] leading-relaxed text-slate-300">La veille des professionnels de la politique. Ce que vous débloquez dès aujourd&apos;hui :</p>

            <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Fonctions Pro">
              {ATOUTS_PRO.map((x, i) => {
                const on = i === actif;
                return (
                  <button key={x.id} type="button" role="tab" aria-selected={on} onClick={() => choisir(i)}
                    className={`relative inline-flex items-center gap-1.5 overflow-hidden rounded-full px-3 py-1.5 text-[12.5px] font-bold transition ${on ? "bg-gradient-to-r from-fuchsia-500 to-violet-600 text-white shadow-[0_0_18px_rgba(217,70,239,0.45)]" : "bg-white/[0.06] text-slate-200 ring-1 ring-inset ring-white/10 hover:bg-white/[0.1]"}`}>
                    <x.Icone size={14} /> {x.court}
                    {on && auto && !videoOk && (
                      <motion.span key={`p${actif}`} aria-hidden className="absolute bottom-0 left-0 h-[2px] bg-white/50"
                        initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: ROTATION_MS / 1000, ease: "linear" }} />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Le film Pro (16:9), et sa légende synchronisée */}
            <div className="relative mt-4">
              <div aria-hidden className="absolute -inset-3 rounded-[22px] bg-gradient-to-br from-fuchsia-400/30 via-violet-500/10 to-transparent blur-xl" />
              <div className="relative overflow-hidden rounded-2xl border border-fuchsia-300/25 bg-[#0a0f1f] shadow-2xl">
                <div className="relative aspect-[16/9]">
                  {videoOk ? (
                    <video ref={video} src={VIDEO_PRO.src} poster={VIDEO_PRO.affiche} autoPlay muted loop playsInline preload="auto"
                      aria-label="Ce que débloque Pro : veilles, commissions, amendements, Explorer IA, Qui pèse, débats en séance, e-mails à la carte, Journal officiel et décrets d'application"
                      onTimeUpdate={e => setActif(atoutProAuTemps(e.currentTarget.currentTime))}
                      onError={() => setVideoOk(false)}
                      className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <AnimatePresence mode="wait">
                      <motion.img key={a.id} src={a.image} alt={a.alt} loading="eager"
                        initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}
                        className="absolute inset-0 h-full w-full bg-[#0b1020] object-cover object-top" />
                    </AnimatePresence>
                  )}
                </div>
              </div>
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={a.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
                className="mt-4 flex min-h-[72px] items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500 to-violet-600 text-white shadow-[0_0_18px_rgba(217,70,239,0.45)]"><a.Icone size={17} /></span>
                <span>
                  <span className="block text-[16px] font-black leading-snug text-white">{a.titre}</span>
                  <span className="mt-0.5 block text-[13px] leading-relaxed text-slate-400">{a.texte}</span>
                </span>
              </motion.div>
            </AnimatePresence>
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-400">
              <span className="font-bold text-fuchsia-200/90">Et aussi</span>
              {AUSSI_PRO.map(x => <span key={x} className="inline-flex items-center gap-1"><Check size={12} className="text-fuchsia-300" /> {x}</span>)}
            </p>
          </div>
        </section>

        {/* ═════ L'offre et l'accord ═════ */}
        <section ref={offre} className="flex flex-col p-6 md:p-8">
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-fuchsia-700 dark:text-fuchsia-300">{essai ? `Essayez Pro ${essai} jours, gratuitement` : "Votre abonnement Pro"}</p>
          <div className="mt-3 rounded-2xl border border-fuchsia-200 bg-gradient-to-br from-fuchsia-50 to-violet-50/40 p-4 dark:border-fuchsia-400/30 dark:from-fuchsia-400/10 dark:to-transparent">
            {essai ? (
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[12px] font-bold text-slate-500 dark:text-slate-400">{essai} jours offerts</p>
                  <p className="font-staatliches text-5xl leading-none text-slate-900 dark:text-white">0 €</p>
                </div>
                <div className="text-right">
                  <p className="text-[12px] font-bold text-slate-500 dark:text-slate-400">Sans carte bancaire</p>
                  <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-300">rien à résilier</p>
                </div>
              </div>
            ) : (
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[12px] font-bold text-slate-500 dark:text-slate-400">{periode === "an" ? "Par an" : "Par mois"}</p>
                <p className="font-staatliches text-5xl leading-none text-slate-900 dark:text-white">{prix}</p>
              </div>
              <div className="text-right">
                <p className="text-[12px] font-bold text-slate-500 dark:text-slate-400">Sans engagement</p>
                <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-300">{periode === "an" ? "renouvelé chaque année" : "ou 239 € par an"}</p>
              </div>
            </div>
            )}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-fuchsia-200/70 pt-3 text-[12px] font-semibold text-slate-700 dark:border-fuchsia-400/20 dark:text-slate-300">
              <span className="inline-flex items-center gap-1"><Sparkles size={12} className="text-fuchsia-500" /> Accès immédiat</span>
              {essai ? <span className="inline-flex items-center gap-1"><Check size={12} className="text-fuchsia-500" /> Aucun prélèvement</span> : null}
              <span className="inline-flex items-center gap-1"><Check size={12} className="text-fuchsia-500" /> Résiliable en ligne</span>
              <span className="inline-flex items-center gap-1"><ShieldCheck size={12} className="text-fuchsia-500" /> Paiement Stripe</span>
            </div>
          </div>
          {essai ? (
            // Le mot d'Hippolyte aux testeurs du post LinkedIn (07/12/2026).
            <p className="mt-3 rounded-2xl border border-fuchsia-200/70 bg-white px-4 py-3 text-[13px] leading-relaxed text-slate-700 dark:border-fuchsia-400/20 dark:bg-white/[0.03] dark:text-slate-300">
              <span aria-hidden>👋 </span>Envoyez-moi vos retours au{" "}
              <a href="tel:+33782339474" className="font-bold text-fuchsia-700 underline-offset-2 hover:underline dark:text-fuchsia-300">07 82 33 94 74</a>{" "}
              ou sur mon LinkedIn ! Merci !
              <span className="mt-1 block text-[12px] font-bold text-slate-500 dark:text-slate-400">Hippolyte, fondateur de La Politique C&apos;est Simple</span>
            </p>
          ) : null}
          <Formulaire {...props} premium />
          {!essai && (
          <a data-offre-lien="page" href="/premium/?offres=1"
            className="mt-4 text-center text-[12px] font-bold text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-white">
            Comparer avec l&apos;offre Premium →
          </a>
          )}
        </section>

        {/* Téléphone : la vitrine est longue, l'abonnement reste à portée de pouce jusqu'à l'offre. */}
        {!offreVue && (
          <div className="sticky bottom-0 z-10 col-span-full border-t border-fuchsia-300/30 bg-[#0a0f1f]/95 p-3 backdrop-blur md:hidden">
            <button type="button" onClick={() => offre.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="sword-shine flex w-full items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-fuchsia-500 via-purple-600 to-violet-700 px-5 py-3.5 text-white shadow-[0_10px_30px_-8px_rgba(192,38,211,0.7)]">
              <span className="text-left"><span className="block text-[11px] font-bold opacity-80">{essai ? `${essai} jours offerts` : periode === "an" ? "Par an" : "Par mois"}</span><span className="font-staatliches text-2xl leading-none">{essai ? "0 €" : prix}</span></span>
              <span className="inline-flex items-center gap-1.5 text-[13px] font-black uppercase tracking-wider">{essai ? "Essayer Pro" : "Choisir Pro"} <ArrowRight size={16} /></span>
            </button>
          </div>
        )}
        </div>
      </motion.div>
    </div>
  );
}
