"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, BellRing, FileText, Gift, Lock, Scale } from "lucide-react";
import { api } from "@/lib/api";
import { Complete, type Analyse } from "@/components/lois/AnalyseApprofondie";
import { useEssaiPremium } from "@/components/premium/useEssaiPremium";
import { usePremium } from "@/lib/hooks/usePremium";
import { mesurerAction } from "@/lib/mesure";

type Offerte = Awaited<ReturnType<typeof api.getAnalyseOfferte>>;

// 17/12/2026 : la page reprend la DA de /premium (bandeau sombre pleine largeur, titres Staatliches,
// mot-clé en dégradé or, cartes blanches sur fond crème, bouton ambre avec sa ligne de détail).
const OR = "bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 bg-clip-text text-transparent";
const BOUTON = "mx-auto flex min-h-[56px] w-full max-w-md flex-col items-center justify-center rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 px-6 py-2 text-slate-950 shadow-[0_10px_40px_rgba(251,191,36,0.35)] transition hover:brightness-110";

const CLE_CADEAU = "lpcs.cadeau-analyse";   // lu par /auth/callback : après la confirmation de l'e-mail, on revient ici

export default function AnalyseOfferte() {
  const code = useSearchParams().get("c") || "";
  const [o, setO] = useState<{ cle: string; d: Offerte } | undefined>(undefined);
  const [erreur, setErreur] = useState(false);
  const { isPremium, loading, userId } = usePremium();

  // Relu quand la session est connue, et à chaque connexion (le cadeau s'ouvre alors).
  useEffect(() => {
    if (!code || loading) return;
    let actif = true;
    const cle = `${code}:${userId || ""}`;
    api.getAnalyseOfferte(code).then(d => { if (actif) setO({ cle, d }); }).catch(() => { if (actif) setErreur(true); });
    return () => { actif = false; };
  }, [code, loading, userId]);
  useEffect(() => { if (code) void mesurerAction("analyse_offerte_ouverte"); }, [code]);

  if (!code) return <Message titre="Ce lien cadeau est incomplet" texte="Vérifie le lien reçu, ou découvre les analyses approfondies avec Premium." />;
  if (erreur) return <Message titre="Lien momentanément illisible" texte="Le site n'a pas pu lire ce lien. Réessaie dans un instant." />;
  const d = o?.cle === `${code}:${userId || ""}` ? o.d : undefined;
  if (d === undefined) return <div className="h-72 animate-pulse bg-gradient-to-br from-slate-950 via-slate-900 to-amber-950" />;
  if (!d) return <Message titre="Ce lien cadeau n'existe pas" texte="Vérifie le lien reçu, ou découvre les analyses approfondies avec Premium." />;

  if (d.verrouille) return (
    <main className="pb-16">
      <Cadeau offre={d.offre} titre={d.titre} dossierId={d.dossier_id} ouvert={false} />
      <Ouvrir code={code} d={d} />
    </main>
  );
  const a: Analyse = { analyse_loi: d.analyse_loi, cadre: d.cadre, sources: d.sources || [], generated_at: d.generated_at || "" };
  return (
    <main className="pb-28">
      <Cadeau offre={d.offre} titre={d.titre} dossierId={d.dossier_id} ouvert />
      <div className="mx-auto max-w-3xl px-4 pt-8"><Complete a={a} pro={d.offre === "pro"} offerte /></div>
      {!isPremium && <><Abonnement /><BarreEssai /></>}
    </main>
  );
}

/** Sans compte : le sommaire verrouillé. Créer un compte gratuit (ou se connecter) ouvre le cadeau ; l'analyse reste ensuite dans le compte. */
function Ouvrir({ code, d }: { code: string; d: NonNullable<Offerte> }) {
  const suite = encodeURIComponent(`/lois/analyse-offerte/?c=${code}`);
  const garder = () => { try { localStorage.setItem(CLE_CADEAU, code); } catch { /* rien */ } void mesurerAction("analyse_offerte_inscription"); };
  const titres = (d.titres || []).filter(Boolean);
  return (
    <section className="px-4 pt-10 md:pt-14">
      <div className="mx-auto max-w-3xl">
        <h2 className="text-center font-staatliches text-3xl uppercase tracking-tight text-foreground md:text-5xl">Ce que contient votre cadeau</h2>{" "}
        <p className="mx-auto mt-2 max-w-xl text-center text-[15px] leading-relaxed text-muted-foreground">
          {d.mesures ? `${d.mesures} mesures expliquées une par une : ce qui existait avant, ce qui change, pour qui et à partir de quand.` : "Chaque mesure expliquée : ce qui existait avant, ce qui change, pour qui et à partir de quand."}
        </p>
        {titres.length > 0 && (
          <ol className="mt-6 grid gap-3">
            {titres.map((t, i) => (
              <li key={i} className="flex items-center gap-4 rounded-3xl border border-border bg-card p-4 shadow-sm">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400 text-[18px] font-black leading-none text-slate-950">{i + 1}</span>{" "}
                <span className="flex-1 text-[15px] font-black leading-snug text-foreground">{t}</span>{" "}
                <Lock size={16} className="shrink-0 text-muted-foreground" />
              </li>
            ))}
          </ol>
        )}
        {(d.mesures || 0) > titres.length && titres.length > 0 && (
          <p className="mt-3 text-center text-[13.5px] font-bold text-muted-foreground">… et {(d.mesures || 0) - titres.length} autres mesures, les chiffres clés et le calendrier</p>
        )}
        <div className="mx-auto mt-8 max-w-3xl rounded-3xl border border-amber-300/70 bg-amber-50/70 p-5 text-center dark:border-amber-500/30 dark:bg-amber-950/20 md:p-6">
          <h3 className="text-[17px] font-black text-foreground">Pour ouvrir votre cadeau</h3>{" "}
          <p className="mx-auto mt-1.5 max-w-md text-[14px] leading-relaxed text-slate-700 dark:text-slate-300">
            Créez votre compte gratuit : l&apos;analyse s&apos;ouvre aussitôt et reste dans votre compte.
          </p>
          <Link href={`/login/?inscription=1&suite=${suite}`} onClick={garder} className={`${BOUTON} mt-4`}>
            <span className="flex items-center gap-2 text-[16px] font-black">Ouvrir mon cadeau <ArrowRight size={18} /></span>
            <span className="text-[11.5px] font-bold text-slate-900/70">compte gratuit · sans carte bancaire · 30 secondes</span>
          </Link>
          <p className="mt-3 text-[13.5px] font-bold text-muted-foreground">
            Déjà un compte ?{" "}<Link href={`/login/?suite=${suite}`} onClick={garder} className="text-amber-800 underline underline-offset-4 dark:text-amber-300">Se connecter</Link>
          </p>
        </div>
      </div>
    </section>
  );
}

function Cadeau({ offre, titre, dossierId, ouvert }: { offre: "premium" | "pro"; titre: string; dossierId: string; ouvert: boolean }) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-amber-950 px-4 pb-12 pt-10 text-white md:py-20">
      <div aria-hidden className="absolute inset-0 opacity-20">
        <div className="absolute left-[10%] top-10 h-72 w-72 rounded-full bg-amber-500 blur-[120px]" />{" "}
        <div className="absolute bottom-0 right-[10%] h-60 w-60 rounded-full bg-fuchsia-600 blur-[110px]" />
      </div>{" "}
      <div className="relative z-10 mx-auto max-w-4xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-amber-400/10 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-amber-300">
          <Gift size={13} /> Offert par un membre {offre === "pro" ? "Pro" : "Premium"}
        </span>{" "}
        <h1 className="mt-5 font-staatliches text-[3.2rem] uppercase leading-[0.9] tracking-tight md:text-8xl">
          <span className="text-white">Une analyse</span>{" "}
          <span className={OR}>offerte.</span>
        </h1>{" "}
        <p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-white/75 md:text-xl">
          L&apos;analyse approfondie de cette loi, réservée d&apos;habitude aux abonnés Premium, vous est offerte.
        </p>{" "}
        <Link href={`/lois/texte/${dossierId}/`} className="mx-auto mt-6 block max-w-xl rounded-2xl border border-white/15 bg-white/[0.06] px-5 py-3.5 text-left transition hover:bg-white/[0.1]">
          <span className="block text-[10px] font-black uppercase tracking-widest text-amber-300">La loi</span>{" "}
          <span className="mt-0.5 block text-[15px] font-bold leading-snug text-white">{titre}</span>
        </Link>
        {ouvert && (
          <p className="mx-auto mt-4 max-w-xl text-[13.5px] font-bold text-white/60">
            Avec Premium, vous lisez une analyse comme celle-ci pour chaque loi.
          </p>
        )}
      </div>
    </section>
  );
}

function Abonnement() {
  const { ouvrir } = useEssaiPremium();
  const atouts = [
    { Icone: FileText, titre: "Chaque loi analysée", texte: "Une analyse approfondie comme celle-ci pour chaque texte voté." },
    { Icone: Scale, titre: "Avant / après", texte: "Pour chaque mesure : ce qui existait, ce qui change, pour qui." },
    { Icone: BellRing, titre: "Vos élus, vos sujets", texte: "Les votes de vos élus et des alertes sur ce qui vous concerne." },
  ];
  return (
    <section className="px-4 pt-12 md:pt-16">
      <div className="mx-auto max-w-5xl">
        <h2 className="text-center font-staatliches text-3xl uppercase tracking-tight text-foreground md:text-5xl">Toutes les lois, en premium</h2>{" "}
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {atouts.map(({ Icone, titre, texte }) => (
            <div key={titre} className="flex flex-col rounded-3xl border border-border bg-card p-5 shadow-sm">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400 text-slate-950"><Icone size={21} /></span>{" "}
              <h3 className="mt-3 text-[17px] font-black leading-snug text-foreground">{titre}</h3>{" "}
              <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{texte}</p>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => ouvrir("analyse_offerte")} className={`${BOUTON} mt-8`}>
          <span className="flex items-center gap-2 text-[16px] font-black">Essayer Premium 7 jours gratuits <ArrowRight size={18} /></span>
          <span className="text-[11.5px] font-bold text-slate-900/70">sans engagement · résiliable à tout moment</span>
        </button>
        <Link href="/premium/?offres=1" className="mx-auto mt-3 flex items-center justify-center gap-1.5 text-[13.5px] font-bold text-muted-foreground underline underline-offset-4 hover:text-foreground">
          Voir les offres <ArrowRight size={14} />
        </Link>
      </div>
    </section>
  );
}

/** Toujours à portée de pouce pendant la lecture (l'analyse fait souvent 10 écrans et plus). */
function BarreEssai() {
  const { ouvrir } = useEssaiPremium();
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-slate-950/95 px-4 py-3 backdrop-blur pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      {/* pl : la bulle d'aide « ? » du site est en bas à gauche sur téléphone */}
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 pl-[4.5rem] sm:pl-0">
        <p className="font-staatliches text-xl uppercase leading-none tracking-tight text-white sm:text-2xl">Chaque loi, <span className={OR}>en premium</span></p>
        <button type="button" onClick={() => ouvrir("analyse_offerte_barre")}
          className="shrink-0 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 px-4 py-2.5 text-[13px] font-black text-slate-950 transition hover:brightness-110">
          7 jours gratuits
        </button>
      </div>
    </div>
  );
}

function Message({ titre, texte }: { titre: string; texte: string }) {
  return (
    <main className="mx-auto max-w-xl px-4 pb-16 pt-16 text-center">
      <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400 text-slate-950"><Gift size={21} /></span>
      <h1 className="mt-4 font-staatliches text-4xl uppercase leading-none tracking-tight text-foreground">{titre}</h1>
      <p className="mt-3 text-[15px] text-muted-foreground">{texte}</p>
      <Link href="/premium/?offres=1" className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 px-5 text-[15px] font-black text-slate-950 shadow-md transition hover:brightness-110">
        Découvrir Premium <ArrowRight size={16} />
      </Link>
    </main>
  );
}
