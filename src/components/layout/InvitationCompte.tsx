"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { X, Vote, LayoutDashboard, Sparkles, HandCoins, Landmark, ArrowRight, Check, type LucideIcon } from "lucide-react";
import { usePremium } from "@/lib/hooks/usePremium";
import { mesurerAction } from "@/lib/mesure";
import { BoutonFournisseur, useFournisseurs } from "@/components/auth/ConnexionSociale";
import { useEssaiPremium } from "@/components/premium/useEssaiPremium";

/**
 * Invitation à créer un compte gratuit (03/12/2026, demande d'Hippolyte) : une fenêtre centrée, dans
 * l'esprit des fenêtres Premium et Pro, qui s'ouvre 4 secondes après l'arrivée sur une page.
 *
 * 14/12/2026 — refonte conversion : la fenêtre à 4 s couvrait tout l'écran du téléphone AVANT que le
 * visiteur ait vu le moindre contenu (vue 141 fois en 14 jours, 5 clics, 56 % des arrivées sur
 * l'accueil repartaient sans 2e page). Désormais : une BARRE discrète en bas d'écran, seulement après
 * un signe d'intérêt (3e page de la visite, ou 60 s sur le site), qui propose l'essai Premium
 * (7 jours offerts) et, en second, le compte gratuit. La grande fenêtre ne s'ouvre que si on la demande.
 *
 * Historique : fenêtre modale à 20 s, puis encart non bloquant à 45 s (elle coupait la lecture d'un
 * visiteur venu d'Instagram) ; Hippolyte a redemandé une vraie fenêtre, tôt, le 03/12.
 *
 * Garde-fous :
 * - jamais pour un membre connecté, ni sur les pages de connexion, de paiement, juridiques ou
 *   d'administration ; jamais par-dessus une autre fenêtre (on réessaie 10 s plus tard) ;
 * - une fois fermée (ou le bouton cliqué), elle ne revient pas avant 7 jours ;
 * - un visiteur arrivé d'un moteur de recherche ne la voit pas sur sa page d'arrivée, seulement à la
 *   page suivante : Google pénalise les fenêtres qui couvrent la page juste après un clic depuis ses
 *   résultats (« interstitiels intrusifs »).
 *
 * Les quatre atouts sont VRAIS pour un compte gratuit (vérifié dans le code le 03/12) : le vote
 * citoyen sur une loi demande seulement d'être connecté (DetailedLawDossier), le parrainage est ouvert
 * à tout compte, l'essai Premium est de 7 jours sans prélèvement (CGV). Depuis le 15/12 : le brief
 * gratuit du samedi (/mon-brief, recap-hebdo version « gratuit ») et UN élu suivi. Les alertes à chaque
 * vote, plusieurs élus et l'enregistrement des lois restent Premium : ne pas les promettre ici.
 */
const DELAI_MS = 2_500;          // après la 3e page, le temps de la lire un peu
const PAGES_MINI = 3;
const SECONDES_MINI = 60;         // ou une minute sur le site (cumulée sur la visite)
const CLE_DEBUT = "lpcs.debut-visite";
const CLE_REFUS = "lpcs.invitation-fermee";
const CLE_PAGES = "lpcs.pages-vues";
const CLE_MOTEUR = "lpcs.arrivee-moteur";
const SILENCE_JOURS = 3;
const PAGES_EXCLUES = /^\/(login|auth|premium|success|cancel|admin|retour|desabonnement|mentions-legales|cgu|cgv|confidentialite|dashboard|parrainage|mon-brief)/;
const MOTEURS = /(^|\.)(google|bing|duckduckgo|qwant|ecosia|yahoo|yandex|startpage|lilo|search\.brave)\./i;
// Repris de la page des offres (PARRAINAGE dans app/premium/page.tsx).
const PARRAINAGE = { taux: 0.2, dureeMois: 12 };

const ATOUTS: { Icone: LucideIcon; titre: string; texte: string; teinte: string }[] = [
  { Icone: Vote, titre: "Votre position sur chaque loi", texte: "Pour, contre ou abstention : votez sur les textes examinés au Parlement.",
    teinte: "from-sky-400/25 to-indigo-500/15 text-sky-200 ring-sky-300/25" },
  { Icone: LayoutDashboard, titre: "Votre brief du samedi", texte: "L'essentiel de la semaine, les votes de votre député, votre territoire : un e-mail, gratuit.",
    teinte: "from-indigo-400/25 to-fuchsia-500/15 text-indigo-200 ring-indigo-300/25" },
  { Icone: Sparkles, titre: "7 jours de Premium à l'essai", texte: "Analyse détaillée des lois, élus suivis, alertes : rien n'est prélevé pendant l'essai.",
    teinte: "from-amber-300/25 to-yellow-500/10 text-amber-200 ring-amber-300/25" },
  { Icone: HandCoins, titre: "Un parrainage qui rapporte", texte: `Votre lien : ${Math.round(PARRAINAGE.taux * 100)} % de chaque abonnement de vos filleuls, pendant ${PARRAINAGE.dureeMois} mois.`,
    teinte: "from-emerald-400/25 to-teal-500/10 text-emerald-200 ring-emerald-300/25" },
];

export default function InvitationCompte() {
  const chemin = usePathname() || "/";
  const { userId, loading } = usePremium();
  const [ouvert, setOuvert] = useState(false);
  const [barre, setBarre] = useState(false);
  const { ouvrir: ouvrirEssai, fenetre: fenetreEssai } = useEssaiPremium();
  const fenetre = useRef<HTMLDivElement>(null);
  const sociaux = useFournisseurs();

  // Pages vues dans la session, et arrivée depuis un moteur de recherche (lue sur la première page).
  useEffect(() => {
    try {
      const n = Number(sessionStorage.getItem(CLE_PAGES) || 0) + 1;
      sessionStorage.setItem(CLE_PAGES, String(n));
      if (!sessionStorage.getItem(CLE_DEBUT)) sessionStorage.setItem(CLE_DEBUT, String(Date.now()));
      if (n === 1 && document.referrer) {
        if (MOTEURS.test(new URL(document.referrer).hostname)) sessionStorage.setItem(CLE_MOTEUR, "1");
      }
    } catch { /* stockage indisponible */ }
  }, [chemin]);

  useEffect(() => {
    if (loading || userId || PAGES_EXCLUES.test(chemin)) { setOuvert(false); setBarre(false); return; }
    try {
      const refus = Number(localStorage.getItem(CLE_REFUS) || 0);
      if (refus && Date.now() - refus < SILENCE_JOURS * 864e5) return;
    } catch { /* stockage indisponible : on montre quand même */ }
    let pages = 1, debut = Date.now();
    try {
      pages = Number(sessionStorage.getItem(CLE_PAGES) || 1);
      debut = Number(sessionStorage.getItem(CLE_DEBUT) || Date.now());
    } catch { /* rien */ }
    let t: ReturnType<typeof setTimeout>;
    const montrer = () => {
      // Une fenêtre est ouverte (fiche de loi, offre Premium…) : on repasse dans 10 secondes.
      if (document.querySelector('[aria-modal="true"]')) { t = setTimeout(montrer, 10_000); return; }
      setBarre(true); mesurerAction("barre_invitation_vue");
    };
    const attente = pages >= PAGES_MINI ? DELAI_MS : Math.max(DELAI_MS, SECONDES_MINI * 1000 - (Date.now() - debut));
    t = setTimeout(montrer, attente);
    return () => clearTimeout(t);
  }, [chemin, userId, loading]);

  const fermer = () => {
    setOuvert(false); setBarre(false);
    try { localStorage.setItem(CLE_REFUS, String(Date.now())); } catch { /* rien */ }
  };

  // Fenêtre ouverte : la page ne défile plus, Échap ferme, Tab reste dans la fenêtre, qui prend le focus
  // (pas le bouton : son anneau de focus s'afficherait d'office à l'ouverture).
  useEffect(() => {
    if (!ouvert) return;
    const avant = document.activeElement as HTMLElement | null;
    const html = document.documentElement, debordement = html.style.overflow;
    html.style.overflow = "hidden";
    const f = setTimeout(() => fenetre.current?.focus({ preventScroll: true }), 50);
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") { fermer(); return; }
      if (e.key !== "Tab" || !fenetre.current) return;
      const el = Array.from(fenetre.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"));
      if (!el.length) return;
      const premier = el[0], dernier = el[el.length - 1];
      if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
      else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
    };
    document.addEventListener("keydown", touche);
    return () => {
      clearTimeout(f);
      document.removeEventListener("keydown", touche);
      html.style.overflow = debordement;
      avant?.focus?.({ preventScroll: true });
    };
  }, [ouvert]);

  const suite = encodeURIComponent(chemin);

  return (
    <>
    {fenetreEssai}
    <AnimatePresence>
      {barre && !ouvert && (
        <motion.aside key="barre" aria-label="Essai Premium"
          className="fixed inset-x-0 bottom-0 z-[140] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:bottom-4 sm:left-auto sm:right-4 sm:max-w-md sm:px-0"
          initial={{ y: 120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 120, opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 26 }}>
          <div className="relative overflow-hidden rounded-2xl bg-[#0a0f1f] p-3.5 text-white shadow-[0_18px_50px_-12px_rgba(0,0,0,0.6)] ring-1 ring-amber-300/30">
            <div aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-amber-400/25 blur-2xl" />
            <button type="button" onClick={fermer} aria-label="Fermer"
              className="absolute right-1.5 top-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-full text-white/40 transition hover:text-white/80">
              <X size={15} strokeWidth={2.5} />
            </button>
            <p className="relative pr-7 text-[14px] font-bold leading-snug">
              Vous aimez creuser les sujets ?
              <span className="mt-0.5 block text-[12.5px] font-medium leading-snug text-slate-300">
                L&apos;analyse détaillée de chaque loi et les alertes sur vos élus : <strong className="text-amber-300">7 jours offerts</strong>, sans engagement.
              </span>
            </p>
            <div className="relative mt-3 flex items-center gap-2">
              <button type="button" onClick={() => { mesurerAction("barre_essai_clic"); setBarre(false); ouvrirEssai("barre"); }}
                className="flex-1 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 px-4 py-2.5 text-[14px] font-black text-slate-950 shadow-[0_8px_24px_-8px_rgba(251,191,36,0.7)] transition active:scale-[0.98]">
                Essayer 7 jours gratuits
              </button>
              <button type="button" onClick={() => { mesurerAction("barre_compte_clic"); setOuvert(true); }}
                className="rounded-xl px-3 py-2.5 text-[12.5px] font-semibold text-slate-300 underline decoration-white/25 underline-offset-4 transition hover:text-white">
                Compte gratuit
              </button>
            </div>
          </div>
        </motion.aside>
      )}
      {ouvert && (
        <motion.div key="invitation" role="dialog" aria-modal="true" aria-labelledby="invitation-titre" aria-describedby="invitation-texte"
          className="fixed inset-0 z-[150] flex items-end justify-center bg-slate-950/70 backdrop-blur-md sm:items-center sm:p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
          {/* 03/12 (Hippolyte) : un clic à côté ne ferme plus la fenêtre ; seule la petite croix (ou Échap) la ferme. */}
          <motion.div ref={fenetre} tabIndex={-1}
            className="relative max-h-[94dvh] outline-none w-full max-w-[620px] overflow-y-auto overscroll-contain rounded-t-[28px] bg-[#0a0f1f] text-white shadow-[0_40px_120px_-20px_rgba(0,0,0,0.75)] ring-1 ring-white/10 scrollbar-hide sm:rounded-[28px]"
            initial={{ opacity: 0, y: 36, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 260, damping: 28, mass: 0.9 }}
            onClick={e => e.stopPropagation()}>
            {/* Décor : lueurs, quadrillage et filet lumineux, comme la vitrine des offres */}
            <div aria-hidden className="pointer-events-none absolute -left-28 -top-28 h-80 w-80 rounded-full bg-sky-500/25 blur-[100px]" />
            <div aria-hidden className="pointer-events-none absolute -bottom-36 -right-20 h-80 w-80 rounded-full bg-fuchsia-600/20 blur-[110px]" />
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
            <div aria-hidden className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-sky-300/70 to-transparent" />

            {/* Croix discrète (03/12, demande d'Hippolyte) : petite, pâle, et seulement après 3 s. Toujours là
                pour qui la cherche, et Échap ferme aussi (accessibilité). */}
            <motion.button type="button" onClick={fermer} aria-label="Fermer"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 3, duration: 1.2 }}
              className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full text-white/20 transition-colors hover:text-white/60 focus-visible:text-white/80 focus-visible:outline-none">
              <X size={13} strokeWidth={2.5} />
            </motion.button>

            <div className="relative px-4 pb-5 pt-6 sm:px-9 sm:pb-8 sm:pt-10">
              {/* Le logo du site, auréolé */}
              <div className="flex justify-center">
                <motion.div className="relative" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.08 }}>
                  <motion.span aria-hidden className="absolute -inset-3 rounded-[22px] bg-fuchsia-500/25 blur-xl"
                    animate={{ opacity: [0.55, 0.9, 0.55], scale: [0.95, 1.05, 0.95] }} transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }} />
                  <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl sm:h-14 sm:w-14 bg-gradient-to-br from-rose-500 to-fuchsia-600 text-white shadow-lg shadow-fuchsia-500/40 ring-4 ring-white/[0.06]">
                    <Landmark size={26} />
                  </div>
                </motion.div>
              </div>

              <div className="mt-4 text-center sm:mt-5">
                <p className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-[0.24em] text-sky-300">
                  <Sparkles size={12} /> Gratuit · en 30 secondes
                </p>
                <h2 id="invitation-titre" className="mt-2 font-staatliches text-[2.3rem] uppercase leading-[0.88] tracking-tight sm:text-[3.2rem]">
                  Votre espace <span className="bg-gradient-to-b from-sky-100 via-sky-300 to-indigo-400 bg-clip-text text-transparent">citoyen.</span>
                </h2>
                <p id="invitation-texte" className="mx-auto mt-2.5 max-w-md text-[13.5px] leading-relaxed text-slate-300 sm:mt-3 sm:text-[14px]">
                  Votre brief politique chaque samedi, votre avis sur les lois, et Premium à l'essai quand vous le voulez.
                </p>
              </div>

              <ul className="mt-5 grid gap-2 sm:mt-6 sm:grid-cols-2 sm:gap-2.5 max-sm:[@media(max-height:760px)]:mt-4 max-sm:[@media(max-height:760px)]:grid-cols-2">
                {ATOUTS.map((a, i) => (
                  <motion.li key={a.titre}
                    initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: 0.18 + i * 0.07 }}
                    className="group relative flex gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.035] p-3 transition-colors hover:border-white/[0.16] hover:bg-white/[0.06] sm:flex-col sm:gap-2.5 sm:p-4 max-sm:[@media(max-height:760px)]:items-center max-sm:[@media(max-height:760px)]:gap-2 max-sm:[@media(max-height:760px)]:p-2.5">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ring-1 max-sm:[@media(max-height:760px)]:h-8 max-sm:[@media(max-height:760px)]:w-8 ${a.teinte}`}>
                      <a.Icone size={18} />
                    </span>
                    <span>
                      <span className="block text-[14.5px] font-bold leading-snug text-white max-sm:[@media(max-height:760px)]:text-[12.5px] max-sm:[@media(max-height:760px)]:leading-tight">{a.titre}</span>
                      {/* écran court (petit téléphone) : les titres suffisent, le bouton reste visible sans défiler */}
                      <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-400 max-sm:[@media(max-height:760px)]:hidden">{a.texte}</span>
                    </span>
                  </motion.li>
                ))}
              </ul>

              <div className="mt-5 border-t border-white/[0.08] pt-4 sm:mt-6 sm:pt-5">
               {/* Un seul fournisseur : à côté du bouton principal ; deux (Google et Apple) : sur une ligne en dessous. */}
               <div className={`flex flex-col items-stretch gap-2.5 ${sociaux.length === 1 ? "sm:flex-row-reverse" : ""}`}>
                <Link href="/mon-brief/" onClick={() => { mesurerAction("invitation_compte_clic"); fermer(); }}
                  className="group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 px-6 py-3.5 font-staatliches text-[1.35rem] uppercase leading-none tracking-wide text-white shadow-[0_12px_32px_-10px_rgba(56,189,248,0.7)] outline-none transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0f1f] whitespace-nowrap sm:flex-[1.35] sm:px-5 sm:text-[1.25rem]">
                  {/* reflet qui traverse le bouton de temps en temps */}
                  <motion.span aria-hidden className="pointer-events-none absolute inset-y-0 w-16 -skew-x-12 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                    initial={{ left: "-30%" }} animate={{ left: ["-30%", "130%"] }} transition={{ duration: 1.1, ease: "easeInOut", repeat: Infinity, repeatDelay: 2.6, delay: 0.9 }} />
                  <span className="relative">Créer mon compte gratuit</span>
                  <ArrowRight size={18} className="relative transition-transform group-hover:translate-x-0.5" />
                </Link>
                {/* En un clic avec Google (03/12) ou Apple (04/12), seulement s'ils sont activés dans Supabase. */}
                {sociaux.length === 1 && <BoutonFournisseur fournisseur={sociaux[0]} suite={chemin} source="invitation" className="sm:flex-1" avant={fermer} />}
                {sociaux.length > 1 && (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {sociaux.map(f => <BoutonFournisseur key={f} fournisseur={f} suite={chemin} source="invitation" avant={fermer} />)}
                  </div>
                )}
               </div>
                <p className="mt-3 text-center text-[13px] text-slate-400">
                  Déjà inscrit ?{" "}
                  <Link href={`/login/?suite=${suite}`} onClick={() => { mesurerAction("invitation_compte_connexion"); fermer(); }}
                    className="font-bold text-white underline decoration-white/30 underline-offset-4 transition hover:decoration-white">
                    Se connecter
                  </Link>
                </p>
              </div>

              <p className="mt-3 flex flex-wrap items-center justify-center gap-x-4 sm:mt-4 gap-y-1 text-[11.5px] text-slate-500">
                <span className="inline-flex items-center gap-1"><Check size={12} className="text-emerald-400" /> Sans carte bancaire</span>
                <span className="inline-flex items-center gap-1"><Check size={12} className="text-emerald-400" /> Supprimable à tout moment</span>
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
}
