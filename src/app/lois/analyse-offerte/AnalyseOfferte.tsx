"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Check, Gift, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { Complete, type Analyse } from "@/components/lois/AnalyseApprofondie";
import { useEssaiPremium } from "@/components/premium/useEssaiPremium";
import { usePremium } from "@/lib/hooks/usePremium";
import { mesurerAction } from "@/lib/mesure";

type Offerte = Awaited<ReturnType<typeof api.getAnalyseOfferte>>;

// Le doré « premium » : Playfair Display (police du site) en dégradé or.
const OR = "bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-500 bg-clip-text text-transparent";
const playfair = { fontFamily: "var(--font-playfair), Georgia, serif" };

export default function AnalyseOfferte() {
  const code = useSearchParams().get("c") || "";
  const [o, setO] = useState<Offerte | undefined>(undefined);
  const [erreur, setErreur] = useState(false);
  const { isPremium, loading } = usePremium();

  useEffect(() => {
    if (!code) return;
    let actif = true;
    api.getAnalyseOfferte(code).then(d => { if (actif) setO(d); }).catch(() => { if (actif) setErreur(true); });
    void mesurerAction("analyse_offerte_ouverte");
    return () => { actif = false; };
  }, [code]);

  if (!code) return <Message titre="Ce lien cadeau est incomplet" texte="Vérifie le lien reçu, ou découvre les analyses approfondies avec Premium." />;
  if (erreur) return <Message titre="Lien momentanément illisible" texte="Le site n'a pas pu lire ce lien. Réessaie dans un instant." />;
  if (o === undefined) return <div className="mx-auto max-w-3xl px-4 pt-10"><div className="h-64 animate-pulse rounded-[2rem] bg-amber-400/10" /></div>;
  if (!o) return <Message titre="Ce lien cadeau n'existe pas" texte="Vérifie le lien reçu, ou découvre les analyses approfondies avec Premium." />;

  const a: Analyse = { analyse_loi: o.analyse_loi, cadre: o.cadre, sources: o.sources || [], generated_at: o.generated_at };
  return (
    <main className="mx-auto max-w-3xl px-4 pb-28 pt-6 md:pt-10">
      <Cadeau offre={o.offre} titre={o.titre} dossierId={o.dossier_id} />
      <div className="mt-6"><Complete a={a} pro={o.offre === "pro"} offerte /></div>
      {!loading && !isPremium && <><Abonnement /><BarreEssai /></>}
    </main>
  );
}

function Cadeau({ offre, titre, dossierId }: { offre: "premium" | "pro"; titre: string; dossierId: string }) {
  return (
    <section className="relative overflow-hidden rounded-[2rem] border border-amber-400/40 bg-[#0d1222] px-6 py-8 text-center shadow-[0_20px_60px_-20px_rgba(251,191,36,0.45)] sm:px-10">
      <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[28rem] -translate-x-1/2 rounded-full bg-amber-400/20 blur-3xl" />
      <div className="relative">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-yellow-500 text-slate-950 shadow-[0_8px_30px_rgba(251,191,36,0.5)]">
          <Gift size={26} strokeWidth={2.2} />
        </span>
        <p className="mt-5 text-[11px] font-black uppercase tracking-[0.3em] text-amber-300/90">Un cadeau pour vous</p>
        <h1 style={playfair} className={`mt-2 text-4xl font-bold italic leading-tight sm:text-5xl ${OR}`}>
          Cette analyse vous est offerte
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-slate-300">
          Un membre <span className="font-bold text-amber-300">{offre === "pro" ? "Pro" : "Premium"}</span>{" "}de La politique, c&apos;est simple
          vous offre l&apos;analyse approfondie de cette loi, réservée d&apos;habitude aux abonnés.
        </p>
        <Link href={`/lois/texte/${dossierId}/`} className="mx-auto mt-5 block max-w-xl rounded-2xl border border-white/10 bg-white/[0.05] px-5 py-3.5 text-left transition hover:bg-white/[0.08]">
          <span className="block text-[10px] font-black uppercase tracking-widest text-slate-400">La loi</span>
          <span className="mt-0.5 block text-[15px] font-bold leading-snug text-white">{titre}</span>
        </Link>
        <p style={playfair} className={`mx-auto mt-6 max-w-lg text-lg italic leading-snug sm:text-xl ${OR}`}>
          Avec l&apos;abonnement Premium, vous lisez ce type d&apos;analyse approfondie pour chaque loi.
        </p>
      </div>
    </section>
  );
}

function Abonnement() {
  const { ouvrir } = useEssaiPremium();
  const atouts = [
    "Une analyse approfondie comme celle-ci pour chaque loi votée",
    "Chaque mesure : ce qui existait avant, ce qui change après",
    "Les votes de vos élus et des alertes sur les sujets qui vous concernent",
  ];
  return (
    <section className="mt-8 rounded-[2rem] border border-amber-400/40 bg-[#0d1222] px-6 py-8 text-center sm:px-10">
      <Sparkles className="mx-auto text-amber-300" size={22} />
      <h2 style={playfair} className={`mt-3 text-3xl font-bold italic leading-tight ${OR}`}>Vous avez aimé ?</h2>
      <p className="mt-2 text-[15px] text-slate-300">Avec Premium, ce n&apos;est pas une analyse : c&apos;est toutes les lois.</p>
      <ul className="mx-auto mt-5 grid max-w-md gap-2 text-left">
        {atouts.map(t => (
          <li key={t} className="flex items-start gap-2.5 text-[13.5px] text-slate-200">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-amber-300"><Check size={12} strokeWidth={3} /></span>{" "}
            {t}
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => ouvrir("analyse_offerte")}
        className="sword-shine group mt-7 inline-flex items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 px-7 py-3.5 font-staatliches text-xl uppercase leading-none tracking-wide text-slate-950 shadow-[0_10px_36px_rgba(251,191,36,0.4)] transition hover:brightness-105 active:scale-[0.98]">
        Essayer Premium · 7 jours offerts{" "}
        <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
      </button>
      <p className="mt-2.5 text-[11.5px] text-slate-400">Sans engagement · résiliable à tout moment · <Link href="/premium/?offres=1" className="underline hover:text-slate-200">voir les offres</Link></p>
    </section>
  );
}

/** Toujours à portée de pouce pendant la lecture (l'analyse fait souvent 10 écrans et plus). */
function BarreEssai() {
  const { ouvrir } = useEssaiPremium();
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-amber-400/30 bg-[#0d1222]/95 px-4 py-3 backdrop-blur pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      {/* pl : la bulle d'aide « ? » du site est en bas à gauche sur téléphone */}
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 pl-[4.5rem] sm:pl-0">
        <p style={playfair} className={`text-[15px] font-bold italic leading-tight sm:text-lg ${OR}`}>Une analyse comme celle-ci pour chaque loi</p>
        <button type="button" onClick={() => ouvrir("analyse_offerte_barre")}
          className="shrink-0 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 px-4 py-2.5 text-[11px] font-black uppercase tracking-widest text-slate-950 transition hover:brightness-105">
          7 jours offerts
        </button>
      </div>
    </div>
  );
}

function Message({ titre, texte }: { titre: string; texte: string }) {
  return (
    <main className="mx-auto max-w-xl px-4 pb-16 pt-16 text-center">
      <Gift className="mx-auto text-amber-500" size={32} />
      <h1 style={playfair} className="mt-4 text-3xl font-bold italic text-foreground dark:text-white">{titre}</h1>
      <p className="mt-3 text-[15px] text-muted-foreground">{texte}</p>
      <Link href="/premium/?offres=1" className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 to-yellow-500 px-5 py-3 text-sm font-black uppercase tracking-widest text-slate-950">
        Découvrir Premium <ArrowRight size={16} />
      </Link>
    </main>
  );
}
