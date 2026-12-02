"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import LiensSuiviAdmin from "@/components/analytics/LiensSuiviAdmin";

/**
 * Panneau d'administration — les liens de suivi des réseaux sociaux (02/12/2026, demande
 * d'Hippolyte : « tout sur mon panel ») : d'où viennent les visiteurs (LinkedIn, Instagram, TikTok,
 * endroit par endroit) et ce qu'ils font ensuite. Mêmes chiffres que la section des Statistiques,
 * sur la période choisie, rafraîchis toutes les 30 secondes.
 */
const PERIODES: [number, string][] = [[1, "24 h"], [7, "7 j"], [30, "30 j"], [90, "90 j"], [395, "Tout"]];

export default function LiensPage() {
  const [jours, setJours] = useState(30);
  const [stats, setStats] = useState<any | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const charger = useCallback(async () => {
    try { setStats(await api.getStatistiquesSite(jours)); setErreur(null); }
    catch (e: any) { setErreur(e?.message ?? "Erreur de lecture"); }
  }, [jours]);

  useEffect(() => {
    const premier = setTimeout(() => void charger(), 0);
    const t = setInterval(() => { if (document.visibilityState === "visible") void charger(); }, 30000);
    return () => { clearTimeout(premier); clearInterval(t); };
  }, [charger]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-staatliches text-5xl uppercase leading-none text-slate-900">Liens de suivi</h1>{" "}
          <p className="mt-2 text-sm text-slate-500">D&apos;où viennent les visiteurs de LinkedIn, Instagram et TikTok, lien par lien, et ce qu&apos;ils font ensuite.</p>
        </div>{" "}
        <div className="flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
          {PERIODES.map(([j, libelle]) => (
            <button key={j} type="button" onClick={() => setJours(j)}
              className={`rounded-xl px-4 py-2 text-xs font-black uppercase tracking-widest transition ${jours === j ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-900"}`}>
              {libelle}
            </button>
          ))}
        </div>
      </header>{" "}
      {erreur && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{erreur}</p>}
      {!stats && !erreur ? (
        <div className="flex min-h-[40vh] items-center justify-center"><Loader2 className="h-10 w-10 animate-spin text-slate-400" /></div>
      ) : stats && <LiensSuiviAdmin liens={stats.liens} disponible={Array.isArray(stats.liens)} />}
    </div>
  );
}
