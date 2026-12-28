"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, FileDown, Lock } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { mesurerAction } from "@/lib/mesure";
import { usePremium } from "@/lib/hooks/usePremium";
import { PastillePremium, useEssaiPremium } from "@/components/premium/useEssaiPremium";
import { libelle, type DonneesQuiz } from "@/lib/quiz";
import { DOMAINES } from "@/lib/enjeux/domaines";
import { COLONNES, enTexte, evolution, type Chiffre } from "@/lib/enjeux/chiffres";
import { Tete } from "@/components/enjeux/DebatSujet";

/**
 * « Dossier avant le vote » (28/12/2026, Premium) : deux ou trois candidats côte à côte, sujet par sujet, avec les
 * chiffres officiels, à lire ou à garder en PDF (impression du navigateur, aucun service extérieur). Le premier sujet
 * est montré à tous. Les candidats choisis restent dans la page : ni enregistrés, ni mesurés (opinion politique).
 */
const sansNote = (t: string | null) => (t ?? "").replace(/\s*\[Auteur\s*:[^\]]*\]?\s*$/i, "").trim();
const site = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "source"; } };

export default function Dossier() {
  const { isPremium, loading } = usePremium(), { ouvrir } = useEssaiPremium();
  const [d, setD] = useState<DonneesQuiz | null | undefined>(undefined), [C, setC] = useState<Map<string, Chiffre>>(new Map());
  const [ids, setIds] = useState<string[]>([]), [sujets, setSujets] = useState<string[]>([]);
  // Rendu seulement après le choix des candidats : jamais dans le HTML d'origine.
  const [dansAppli] = useState(() => typeof navigator !== "undefined" && /Instagram|FBAN|FBAV|TikTok|musical_ly|BytedanceWebview/i.test(navigator.userAgent));
  useEffect(() => {
    supabase.rpc("quiz_public").then(({ data, error }) => setD(error ? null : (data as DonneesQuiz)));
    supabase.from("indicators").select(COLONNES).in("code", DOMAINES.flatMap((x) => x.codes.slice(0, 3))).then(({ data }) => setC(new Map(((data ?? []) as unknown as Chiffre[]).map((c) => [c.code, c]))));
  }, []);
  const choisis = useMemo(() => ids.map((i) => d?.candidats.find((c) => c.id === i)).filter((c) => !!c), [ids, d]);
  // Une affirmation n'apparaît qu'une fois, dans le premier sujet qui la porte.
  const parties = useMemo(() => {
    if (!d || choisis.length < 2) return [];
    const faites = new Set<number>();
    return DOMAINES.filter((x) => !sujets.length || sujets.includes(x.slug)).map((x) => ({ x, q: x.questions.filter((n) => !faites.has(n) && choisis.some((c) => c.positions.some((p) => p.q === n)) && !!faites.add(n)).map((n) => d.questions.find((q) => q.num === n)!).filter(Boolean) })).filter((p) => p.q.length);
  }, [d, choisis, sujets]);
  const montrees = isPremium ? parties : parties.slice(0, 1);
  const bascule = (id: string) => setIds((L) => (L.includes(id) ? L.filter((x) => x !== id) : L.length < 3 ? [...L, id] : L));
  const colonnes = choisis.length === 3 ? "md:grid-cols-3 print:grid-cols-3" : "md:grid-cols-2 print:grid-cols-2";
  return (
    <div className="dossier mx-auto max-w-4xl px-4 pb-20 pt-4 md:pt-10">
      <style>{`@media print { @page { margin: 14mm } body * { visibility: hidden } .dossier-papier, .dossier-papier * { visibility: visible } .dossier-papier { position: absolute; left: 0; top: 0; width: 100% } header, footer, .flottant { display: none !important } .dossier-papier li, .dossier-papier h2 { break-inside: avoid } .dossier-papier h2 { break-after: avoid } html, body { background: #fff !important } .dossier-papier, .dossier-papier * { color: #111 !important; background: transparent !important; box-shadow: none !important } }`}</style>
      <Link href="/presidentielles-2027/" className="inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-bold text-muted-foreground"><ArrowLeft size={16} /> Présidentielle 2027</Link>
      <div className="mt-1"><PastillePremium /></div>
      <h1 className="mt-2 font-staatliches text-[46px] uppercase leading-[0.9] tracking-tight text-foreground md:text-7xl">Votre dossier avant le vote</h1>
      <p className="mt-3 max-w-2xl text-[17px] leading-snug text-muted-foreground">Choisissez deux ou trois candidats. Vous obtenez leurs positions côte à côte, sujet par sujet, avec les chiffres officiels et les sources, à garder en PDF.</p>
      {d === undefined && <div className="mt-6 h-40 animate-pulse rounded-2xl bg-muted" />}
      {d === null && <p className="mt-6 text-[15px] text-foreground">Les positions n&apos;ont pas pu être chargées. Rechargez la page dans un instant.</p>}
      {d && <>
        <h2 className="mt-7 text-[17px] font-black text-foreground">Vos candidats <span className="font-semibold text-muted-foreground">({ids.length} sur 3)</span></h2>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {[...d.candidats].sort((a, b) => a.nom.split(" ").slice(1).join().localeCompare(b.nom.split(" ").slice(1).join(), "fr")).map((c) => { const o = ids.includes(c.id); return (
            <button key={c.id} type="button" aria-pressed={o} disabled={!o && ids.length >= 3} onClick={() => bascule(c.id)} className={`relative flex flex-col items-center gap-1.5 rounded-2xl border bg-card p-2.5 text-center disabled:opacity-40 ${o ? "border-primary ring-2 ring-primary" : "border-border"}`}>
              {o && <Check size={16} className="absolute right-2 top-2 text-foreground" />}<Tete c={c} taille={52} /><span className="text-[13px] font-bold leading-tight text-foreground">{c.nom}</span><span className="text-[12px] text-muted-foreground">{c.positions.length} positions</span>
            </button>); })}
        </div>
        <h2 className="mt-7 text-[17px] font-black text-foreground">Vos sujets <span className="font-semibold text-muted-foreground">({sujets.length || "tous"})</span></h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {DOMAINES.filter((x) => x.questions.length).map((x) => { const o = sujets.includes(x.slug); return <button key={x.slug} type="button" aria-pressed={o} onClick={() => setSujets((L) => (o ? L.filter((s) => s !== x.slug) : [...L, x.slug]))} className={`min-h-[44px] rounded-full border px-3.5 text-[14px] font-bold ${o ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"}`}>{x.nom}</button>; })}
        </div>
      </>}
      {choisis.length >= 2 && !loading && (
        <>
          {isPremium && <div className="mt-8">
            <button type="button" onClick={() => { void mesurerAction("dossier_pdf"); window.print(); }} className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-[16px] font-bold text-primary-foreground md:w-auto"><FileDown size={18} /> Garder en PDF</button>
            {dansAppli && <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">Vous êtes dans le navigateur de l&apos;application. Pour enregistrer le PDF, touchez les trois points en haut, puis « Ouvrir dans le navigateur ».</p>}
          </div>}
          <div className="dossier-papier mt-8">
            <p className="hidden text-[13px] print:block">La politique, c&apos;est simple. Dossier du {new Date().toLocaleDateString("fr-FR")}. lapolitiquecestsimple.fr</p>
            <h2 className="font-staatliches text-[34px] uppercase leading-[0.95] tracking-tight text-foreground">{choisis.map((c) => c.nom).join(", ")}</h2>
            {montrees.map(({ x, q }) => {
              const F = x.codes.slice(0, 3).map((k) => C.get(k)).filter((c): c is Chiffre => !!c);
              return (
                <section key={x.slug} className="mt-8">
                  <h2 className="border-b-2 border-foreground pb-1 text-[22px] font-black text-foreground">{x.nom}</h2>
                  {F.length > 0 && <ul className="mt-3 space-y-1 text-[14px] leading-relaxed text-foreground">{F.map((c) => <li key={c.code}>{c.label} : <b>{enTexte(c, c.value)}</b> <span className="text-muted-foreground">({c.period_label}{(() => { const e = evolution(c); return e ? `, ${e.texte}` : ""; })()}. {c.source})</span></li>)}</ul>}
                  <ul className="mt-2 divide-y divide-border">
                    {q.map((k) => <li key={k.num} className="py-4">
                      <h3 className="text-[16px] font-bold leading-snug text-foreground">{k.affirmation}</h3>
                      <div className={`mt-2 grid gap-3 ${colonnes}`}>{choisis.map((c) => { const p = c.positions.find((z) => z.q === k.num); return (
                        <div key={c.id} className="text-[14px] leading-relaxed text-foreground"><b>{c.nom}</b>{p ? <> : {libelle(p.p).toLowerCase()}<p className="text-muted-foreground">{sansNote(p.e) || `« ${p.x} »`} <a href={p.url} target="_blank" rel="noopener noreferrer" className="underline">{site(p.url)}</a></p></> : <p className="text-muted-foreground">Aucune position publique trouvée</p>}</div>); })}</div>
                    </li>)}
                  </ul>
                </section>
              );
            })}
          </div>
          {!isPremium && parties.length > 1 && (
            <div className="mt-6 rounded-3xl border border-amber-400/60 bg-card p-5 text-center">
              <p className="text-[17px] font-black leading-snug text-foreground">{parties.length - 1} autres sujets vous attendent dans ce dossier</p>
              <button type="button" onClick={() => ouvrir("dossier")} className="mt-3 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 to-yellow-500 px-5 text-[16px] font-black text-amber-950 md:w-auto"><Lock size={16} /> Ouvrir le dossier complet</button>
              <p className="mt-2 text-[13px] text-muted-foreground">7 jours gratuits avec carte, puis 3,99 € par mois, sans engagement.</p>
            </div>
          )}
        </>
      )}
      {d && choisis.length < 2 && <p className="mt-8 text-[15px] text-muted-foreground">Choisissez {ids.length ? "encore un candidat" : "au moins deux candidats"} pour composer le dossier.</p>}
    </div>
  );
}
