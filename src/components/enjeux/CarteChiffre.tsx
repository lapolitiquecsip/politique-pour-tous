"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown, ExternalLink, Lock } from "lucide-react";
import { useState } from "react";
import { usePremium } from "@/lib/hooks/usePremium";
import { useEssaiPremium } from "@/components/premium/useEssaiPremium";
import { mesurerAction } from "@/lib/mesure";
import { annee, enTexte, evolution, face, nombre, PAYS, periode, serieComplete, valeur, type Chiffre } from "@/lib/enjeux/chiffres";
import Courbe from "./Courbe";

const TON = { bon: "text-emerald-700 dark:text-emerald-400", mauvais: "text-rose-700 dark:text-rose-400", neutre: "text-foreground" };
/** La tendance d'un coup d'œil ; la courbe complète, avec son échelle, s'ouvre au toucher. */
function Mini({ c }: { c: Chiffre }) {
  const h = serieComplete(c); if (h.length < 3) return null;
  const V = h.map((p) => p.value), a = Math.min(...V), b = Math.max(...V), t0 = annee(h[0].period), t1 = annee(h[h.length - 1].period);
  const P = h.map((p) => [2 + ((annee(p.period) - t0) / (t1 - t0 || 1)) * 86, 5 + (1 - (p.value - a) / (b - a || 1)) * 34]), d = P.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(""), f = P[P.length - 1];
  return <svg aria-hidden viewBox="0 0 94 46" className="mt-1 h-[46px] w-[94px] shrink-0 text-[var(--sujet)]"><path d={d} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" /><circle cx={f[0]} cy={f[1]} r={4} fill="currentColor" /></svg>;
}
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function Evolution({ c, className = "" }: { c: Chiffre; className?: string }) {
  const e = evolution(c); if (!e) return null;
  const F = e.sens === "hausse" ? ArrowUpRight : e.sens === "baisse" ? ArrowDownRight : ArrowRight;
  return <span className={`inline-flex items-start gap-1 ${TON[e.ton]} ${className}`}><F size={16} className="mt-px shrink-0" aria-hidden /><span>{majuscule(e.texte)}</span></span>;
}

/** Comparaison des 27 : la France, la moyenne, trois grands voisins, le plus haut et le plus bas pour tous ; la liste complète avec Premium. */
export function Pays({ c, titre = true }: { c: Chiffre; titre?: boolean }) {
  const { isPremium } = usePremium(), { ouvrir } = useEssaiPremium(), [tout, setTout] = useState(false);
  const u = c.ue; if (!u?.pays?.length) return null;
  const P = u.pays, moyenne = u.valeur != null ? [{ g: "UE", v: u.valeur }] : [];
  const base = [P[0], ...P.filter((p) => ["FR", "DE", "ES", "IT"].includes(p.g)), P[P.length - 1]].filter((p, i, a) => a.findIndex((z) => z.g === p.g) === i);
  const L = [...(tout && isPremium ? P : base), ...moyenne].sort((a, b) => b.v - a.v);
  const min = Math.min(0, ...L.map((p) => p.v)), max = Math.max(0, ...L.map((p) => p.v)), l = (v: number) => (v / (max - min || 1)) * 100;
  return (
    <div className={titre ? "mt-5" : "mt-3"}>
      {titre && <h4 className="text-[15px] font-black text-foreground">Face aux autres pays, en {periode(u.periode)}</h4>}
      <ul className="mt-2 space-y-2.5">
        {L.map((p) => (
          <li key={p.g} className="grid grid-cols-[6.5rem_1fr_3.6rem] items-center gap-2 text-[14px]">
            <span className={`truncate ${p.g === "FR" ? "font-black text-foreground" : "text-muted-foreground"}`}>{p.g === "UE" ? "Moyenne UE" : PAYS[p.g] ?? p.g}</span>
            <span className="relative h-4"><span className={`barre absolute top-0 h-full rounded-r-[4px] ${p.g === "FR" ? "bg-[var(--sujet)]" : p.g === "UE" ? "bg-slate-500 dark:bg-slate-400" : "bg-slate-300 dark:bg-slate-600"}`} style={{ left: `${l(Math.min(p.v, 0) - min)}%`, width: `${Math.max(l(Math.abs(p.v)), 0.8)}%` }} /></span>
            <span className={`text-right tabular-nums ${p.g === "FR" ? "font-black" : ""} text-foreground`}>{nombre(p.v)}</span>
          </li>
        ))}
      </ul>
      {P.length > 3 && !(tout && isPremium) && (
        <button type="button" onClick={() => (isPremium ? setTout(true) : ouvrir("classement_ue"))} className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-bold text-foreground underline underline-offset-4">
          {!isPremium && <Lock size={14} className="text-amber-600 dark:text-amber-400" />} Voir les {P.length} pays{!isPremium && " (Premium)"}
        </button>
      )}
    </div>
  );
}

export default function CarteChiffre({ c, ouvert = false }: { c: Chiffre; ouvert?: boolean }) {
  const [o, setO] = useState(ouvert), v = valeur(c, c.value), h = serieComplete(c), contexte = face(c), debut = evolution(c, true);
  const pc = /^%/.test(v.u);
  return (
    <li id={c.code} className="scroll-mt-36 rounded-3xl border border-border bg-card">
      <button type="button" aria-expanded={o} onClick={() => { if (!o) void mesurerAction("enjeu_chiffre"); setO(!o); }} className="flex w-full items-start gap-3 p-4 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold leading-snug text-foreground">{c.label}</span>
          <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-foreground"><span className="font-staatliches text-[46px] leading-none tabular-nums text-[var(--sujet)]">{v.n}{pc && " %"}</span><span className="text-[14px]">{pc ? v.u.replace(/^%\s*/, "") : v.u}</span></span>
          <Evolution c={c} className="mt-1.5 text-[14px] font-semibold leading-snug" />
        </span>
        {!o && <Mini c={c} />}
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-foreground"><ChevronDown size={18} className={`transition-transform motion-reduce:transition-none ${o ? "rotate-180" : ""}`} /></span>
      </button>
      {o && (
        <div className="px-4 pb-4">
          {c.quoi && <p className="text-[14px] leading-relaxed text-muted-foreground">{c.quoi}</p>}
          <Courbe c={c} />
          {debut && debut.sens !== "stable" && <p className="mt-3 text-[14px] leading-relaxed text-foreground">Sur toute la période : {debut.texte}.</p>}
          {contexte && <p className="mt-1 text-[14px] leading-relaxed text-foreground">{contexte}</p>}
          <Pays c={c} />
          <div className="mt-4 flex flex-wrap items-center gap-x-4 border-t border-border pt-2 text-[13px] text-muted-foreground">
            {c.source_url ? <a href={c.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] items-center gap-1 font-bold text-foreground underline underline-offset-2">{c.source} <ExternalLink size={12} /></a> : <span>{c.source}</span>}
            <span>{c.period_label ?? periode(c.period)}{c.published_at ? `, publié le ${new Date(`${c.published_at.slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-FR")}` : ""}</span>
          </div>
          {h.length > 2 && (
            <details className="text-[13px]">
              <summary className="min-h-[40px] cursor-pointer py-2 font-bold text-foreground">Tous les chiffres, date par date</summary>
              <table className="mt-1 w-full text-left tabular-nums"><thead className="text-muted-foreground"><tr><th className="py-1 font-normal">Date</th><th className="py-1 text-right font-normal">{c.code.startsWith("om_") ? "Valeur" : "France"}</th>{(c.ue?.histoire.length ?? 0) > 1 && <th className="py-1 text-right font-normal">Moyenne UE</th>}</tr></thead>
                <tbody>{[...h].reverse().slice(0, 40).map((p) => <tr key={p.period} className="border-t border-border"><td className="py-1.5">{periode(p.period)}</td><td className="py-1.5 text-right text-foreground">{enTexte(c, p.value)}</td>{(c.ue?.histoire.length ?? 0) > 1 && <td className="py-1.5 text-right text-muted-foreground">{(() => { const x = c.ue!.histoire.find((q) => q.period === p.period); return x ? nombre(x.value) : "n.c."; })()}</td>}</tr>)}</tbody></table>
            </details>
          )}
        </div>
      )}
    </li>
  );
}
