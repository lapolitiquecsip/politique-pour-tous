"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";

/**
 * Panneau d'administration — l'entonnoir de conversion (15/12/2026, audit conversion §14).
 * Visiteurs distincts à chaque étape, de l'arrivée au paiement, par source et par appareil.
 * Les navigateurs internes (administrateur, accès offert) sont exclus : voir marquerInterne (lib/mesure).
 * Calcul en base : fonction entonnoir_conversion (réservée aux administrateurs).
 */
const PERIODES: [number, string][] = [[7, "7 j"], [30, "30 j"], [90, "90 j"], [395, "Tout"]];

type Ligne = Record<string, number | string>;
type Entonnoir = { internes: number; total: Ligne; sources: Ligne[]; appareils: Ligne[]; comptes: Record<string, number> | null };
const ETAPES: [string, string, string][] = [
  ["arrive", "Arrivés sur le site", "au moins une page vue"],
  ["interesse", "Ont commencé à personnaliser", "code postal tapé, clic « brief » ou « suivre »"],
  ["brief_ouvert", "Ont ouvert « Mon brief »", "page /mon-brief"],
  ["brief_rempli", "Ont choisi leurs sujets", "étape 2 du brief atteinte"],
  ["inscription", "Ont commencé l'inscription", "formulaire de compte envoyé"],
  ["brief_active", "Ont activé leur brief", "compte + accord donnés"],
  ["offres", "Ont regardé les offres", "page /premium ou clic vers les offres"],
  ["choix_offre", "Ont choisi une offre", "clic Premium / Pro / essai"],
  ["paiement_ouvert", "Sont allés jusqu'à Stripe", "page de paiement ouverte"],
  ["paiement_reussi", "Ont payé ou lancé un essai", "retour de Stripe réussi"],
];
const COURT: Record<string, string> = {
  arrive: "Visiteurs", interesse: "Personnalise", brief_ouvert: "Brief ouvert", brief_rempli: "Sujets choisis", inscription: "Inscription",
  brief_active: "Brief activé", offres: "Offres vues", choix_offre: "Offre choisie", paiement_ouvert: "Stripe", paiement_reussi: "Payé / essai",
};
const pct = (a: number, b: number) => (b > 0 ? `${((100 * a) / b).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %` : "—");

export default function ConversionPage() {
  const [jours, setJours] = useState(30);
  const [d, setD] = useState<Entonnoir | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const charger = useCallback(async () => {
    const { data, error } = await supabase.rpc("entonnoir_conversion", { p_jours: jours });
    if (error) setErreur(error.message); else { setD(data); setErreur(null); }
  }, [jours]);
  useEffect(() => { const t = setTimeout(() => void charger(), 0); return () => clearTimeout(t); }, [charger]);

  const total: Ligne | null = d?.total ?? null;
  const max = Number(total?.arrive || 0);

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-staatliches text-5xl uppercase leading-none text-slate-900">Conversion</h1>{" "}
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            Combien de visiteurs passent chaque étape, de l&apos;arrivée au paiement. Comptés une fois par navigateur.
            Vos navigateurs (administrateur, accès offerts) sont exclus{d ? ` : ${d.internes} navigateur${d.internes > 1 ? "s" : ""} interne${d.internes > 1 ? "s" : ""} écarté${d.internes > 1 ? "s" : ""}` : ""}.
          </p>
        </div>{" "}
        <div className="flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
          {PERIODES.map(([j, l]) => (
            <button key={j} type="button" onClick={() => setJours(j)}
              className={`rounded-xl px-4 py-2 text-xs font-black uppercase tracking-widest transition ${jours === j ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-900"}`}>{l}</button>
          ))}
        </div>
      </header>{" "}
      {erreur && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{erreur}</p>}
      {!d && !erreur && <div className="flex min-h-[40vh] items-center justify-center"><Loader2 className="h-10 w-10 animate-spin text-slate-400" /></div>}
      {d && total && (
        <>
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-black text-slate-900">L&apos;entonnoir</h2>{" "}
            <ol className="space-y-2.5">
              {ETAPES.map(([cle, titre, aide], i) => {
                const n = Number(total[cle] || 0);
                const avant = i === 0 ? n : Number(total[ETAPES[i - 1][0]] || 0);
                return (
                  <li key={cle} className="grid grid-cols-[1fr_auto] items-center gap-3 md:grid-cols-[280px_1fr_150px]">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{titre}</p>
                      <p className="text-[11px] text-slate-500">{aide}</p>
                    </div>
                    <div className="hidden h-7 overflow-hidden rounded-lg bg-slate-100 md:block">
                      <div className="h-full rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600" style={{ width: `${max ? Math.max(0.6, (100 * n) / max) : 0}%` }} />
                    </div>
                    <p className="text-right text-sm"><span className="font-black text-slate-900">{n.toLocaleString("fr-FR")}</span>{" "}
                      <span className="text-xs text-slate-500">{i === 0 ? "" : `· ${pct(n, max)} du total`}</span>
                      {i > 0 && i < 6 && <span className="block text-[11px] text-slate-400">{pct(n, avant)} de l&apos;étape d&apos;avant</span>}
                    </p>
                  </li>
                );
              })}
            </ol>
          </section>{" "}

          {[["sources", "source", "Par source"], ["appareils", "device", "Par appareil"]].map(([cle, col, titre]) => (
            <section key={cle} className="overflow-x-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-lg font-black text-slate-900">{titre}</h2>{" "}
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2 pr-3">{col === "source" ? "Source" : "Appareil"}</th>
                    {ETAPES.map(([c, t]) => <th key={c} className="px-2 py-2 text-right font-bold">{COURT[c] ?? t}</th>)}
                    <th className="px-2 py-2 text-right">Visiteur → payé</th>
                  </tr>
                </thead>
                <tbody>
                  {(d[cle as "sources" | "appareils"]).map(l => (
                    <tr key={String(l[col])} className="border-b border-slate-100">
                      <td className="py-2 pr-3 font-bold text-slate-900">{String(l[col])}</td>
                      {ETAPES.map(([c]) => <td key={c} className="px-2 py-2 text-right tabular-nums">{Number(l[c] || 0) || <span className="text-slate-300">0</span>}</td>)}
                      <td className="px-2 py-2 text-right font-bold tabular-nums">{pct(Number(l.paiement_reussi || 0), Number(l.arrive || 0))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}

          {d.comptes && (
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-black text-slate-900">Côté comptes (base du site)</h2>{" "}
              <p className="mb-4 text-xs text-slate-500">Comptes créés sur la période, hors administrateurs et accès offerts.</p>{" "}
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[["crees", "Comptes créés"], ["brief", "Brief activé"], ["bienvenue", "E-mail de bienvenue reçu"], ["payants", "Premium ou Pro (essai compris)"]].map(([c, t]) => (
                  <div key={c} className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-3xl font-black text-slate-900">{Number(d.comptes?.[c] || 0)}</p>
                    <p className="text-xs font-semibold text-slate-500">{t}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
