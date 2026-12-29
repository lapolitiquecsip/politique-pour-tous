"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, FilePenLine, MessageSquareQuote, Network, Search, Sparkles, BellRing } from "lucide-react";
import type { IdOnglet } from "./rubriques";

/**
 * Une seule recherche pour tout l'espace : on tape son sujet, puis on choisit l'outil qui
 * doit y répondre. Sans elle, il fallait savoir d'avance dans lequel des douze onglets chercher.
 */
const CIBLES: { id: IdOnglet; action: string; aide: string; Icone: typeof Search }[] = [
  { id: "dossier", action: "Faire le tour du sujet", aide: "Montants en vigueur, textes applicables, note à exporter", Icone: BookOpen },
  { id: "amendements", action: "Chercher dans les amendements", aide: "Assemblée et Sénat", Icone: FilePenLine },
  { id: "debats", action: "Chercher qui en a parlé", aide: "Débats en séance et questions au Gouvernement", Icone: MessageSquareQuote },
  { id: "cartographie", action: "Voir qui pèse sur ce sujet", aide: "Parlementaires, groupes et lobbying", Icone: Network },
  { id: "explorer", action: "Poser la question à l'IA", aide: "Réponse rédigée, chaque phrase sourcée", Icone: Sparkles },
  { id: "veilles", action: "Surveiller ce sujet", aide: "Une alerte dès qu'il apparaît", Icone: BellRing },
];

export default function RecherchePro({ lancer }: { lancer: (id: IdOnglet, q: string) => void }) {
  const [q, setQ] = useState("");
  const [ouvert, setOuvert] = useState(false);
  const boite = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const pret = q.trim().length >= 3;

  useEffect(() => {
    const dehors = (e: PointerEvent) => { if (!boite.current?.contains(e.target as Node)) setOuvert(false); };
    const raccourci = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); champ.current?.focus(); } };
    document.addEventListener("pointerdown", dehors); document.addEventListener("keydown", raccourci);
    return () => { document.removeEventListener("pointerdown", dehors); document.removeEventListener("keydown", raccourci); };
  }, []);
  const aller = (id: IdOnglet) => { if (!pret) return; lancer(id, q.trim()); setQ(""); setOuvert(false); champ.current?.blur(); };
  // Flèches : du champ à la liste, et d'une ligne à l'autre.
  const fleches = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { setOuvert(false); champ.current?.focus(); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const b = [...(boite.current?.querySelectorAll<HTMLButtonElement>("[data-cible]") || [])];
    if (!b.length) return;
    e.preventDefault();
    const i = b.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowDown" ? 1 : -1);
    if (i < 0) champ.current?.focus(); else b[Math.min(i, b.length - 1)].focus();
  };

  return (
    <div ref={boite} onKeyDown={fleches} className="relative w-full lg:w-[380px]">
      <form role="search" onSubmit={e => { e.preventDefault(); aller("dossier"); }}>
        <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/55" />
        <input ref={champ} value={q} onChange={e => { setQ(e.target.value); setOuvert(true); }} onFocus={() => setOuvert(true)} maxLength={80} enterKeyHint="search"
          aria-label="Rechercher un sujet dans tout l'espace Pro" placeholder="Rechercher un sujet"
          className="min-h-[46px] w-full rounded-xl border border-white/[0.14] bg-white/[0.06] pl-10 pr-16 text-[16px] text-white placeholder-white/55 transition focus:border-fuchsia-400/60 focus:bg-white/[0.09] focus:outline-none lg:text-[14.5px]" />
        <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-white/15 px-1.5 py-0.5 font-sans text-[11.5px] text-white/55 lg:block">Ctrl K</kbd>
      </form>
      {ouvert && pret && (
        <ul className="absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-xl border border-white/[0.14] bg-[#161d30] p-1.5 shadow-2xl shadow-black/60 lg:left-auto lg:w-[440px]">
          {CIBLES.map(({ id, action, aide, Icone }) => (
            <li key={id}>
              <button type="button" data-cible onClick={() => aller(id)} className="group flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left transition hover:bg-white/[0.08] focus-visible:bg-white/[0.08] focus-visible:outline-none">
                <Icone size={17} className="shrink-0 text-fuchsia-300" />{" "}
                <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold text-white">{action}</span>{" "}<span className="block text-[12.5px] text-white/60">{aide}</span></span>{" "}
                <ArrowRight size={15} className="shrink-0 text-white/40 group-hover:text-white" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
