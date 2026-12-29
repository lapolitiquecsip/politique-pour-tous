"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { annee, enTexte, nombre, objectif, periode, serieComplete, type Chiffre } from "@/lib/enjeux/chiffres";

/**
 * Courbe d'un chiffre officiel : la France en trait plein, la moyenne européenne en gris, l'objectif officiel en trait
 * fin. L'échelle est toujours écrite (haut et bas) : un axe coupé sans le dire ferait mentir la pente.
 * Au doigt, à la souris ou aux flèches du clavier : la valeur exacte de chaque année.
 */
const H = 168, HAUT = 14, BAS = 24;
export default function Courbe({ c }: { c: Chiffre }) {
  const boite = useRef<HTMLDivElement>(null), [W, setW] = useState(320), [vu, setVu] = useState<number | null>(null), titre = useId();
  useEffect(() => {
    const el = boite.current; if (!el) return;
    const o = new ResizeObserver(() => setW(Math.max(240, Math.round(el.clientWidth)))); o.observe(el);
    return () => o.disconnect();
  }, []);
  const g = useMemo(() => {
    const fr = serieComplete(c), t0 = annee(fr[0]?.period), t1 = annee(fr[fr.length - 1]?.period);
    const ue = (c.ue?.histoire ?? []).filter((p) => annee(p.period) >= t0 && annee(p.period) <= t1), but = objectif(c);
    const V = [...fr, ...ue].map((p) => p.value); if (but) V.push(but.valeur);
    let mini = Math.min(...V), maxi = Math.max(...V);
    // Zéro au bas de l'échelle dès que la série s'en approche ; sinon une marge, et l'échelle est écrite.
    if (mini > 0 && mini < maxi * 0.45) mini = 0;
    const marge = (maxi - mini || Math.abs(maxi) || 1) * 0.08;
    if (mini !== 0) mini -= marge;
    maxi += marge;
    return { fr, ue, but, t0, t1, mini, maxi };
  }, [c]);
  if (g.fr.length < 2) return null;
  const G = 2, D = 8, x = (p: string) => G + ((annee(p) - g.t0) / (g.t1 - g.t0 || 1)) * (W - G - D), y = (v: number) => HAUT + (1 - (v - g.mini) / (g.maxi - g.mini || 1)) * (H - HAUT - BAS);
  const trace = (P: { period: string; value: number }[]) => P.map((p, i) => `${i ? "L" : "M"}${x(p.period).toFixed(1)} ${y(p.value).toFixed(1)}`).join("");
  const der = g.fr.length - 1, i = vu ?? der, pt = g.fr[i], ueIci = g.ue.find((p) => p.period === pt.period);
  const viser = (clientX: number) => {
    const r = boite.current!.getBoundingClientRect(), px = clientX - r.left;
    setVu(g.fr.reduce((m, p, k) => (Math.abs(x(p.period) - px) < Math.abs(x(g.fr[m].period) - px) ? k : m), 0));
  };
  const zero = g.mini < 0 && g.maxi > 0;
  return (
    <figure className="mt-3">
      <div className="flex min-h-[20px] flex-wrap items-center gap-x-4 gap-y-1 text-[13px]" aria-live="polite">
        <span className="inline-flex items-center gap-1.5 text-foreground"><i className="h-[3px] w-4 rounded bg-[var(--sujet)]" /><b>{c.code.startsWith("om_") ? "" : "France "}{enTexte(c, pt.value)}</b><span className="text-muted-foreground">{pt.period === c.period ? c.period_label ?? periode(pt.period) : periode(pt.period)}</span></span>
        {g.ue.length > 1 && <span className="inline-flex items-center gap-1.5 text-muted-foreground"><i className="h-[3px] w-4 rounded bg-slate-400" />Moyenne UE{ueIci ? <b className="text-foreground">{nombre(ueIci.value)}</b> : null}</span>}
      </div>
      <div ref={boite} className="relative mt-1 touch-pan-y select-none" tabIndex={0} role="group" aria-labelledby={titre}
        onPointerDown={(e) => viser(e.clientX)} onPointerMove={(e) => viser(e.clientX)} onPointerLeave={() => setVu(null)} onBlur={() => setVu(null)}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") { e.preventDefault(); setVu(Math.max(0, i - 1)); } if (e.key === "ArrowRight") { e.preventDefault(); setVu(Math.min(der, i + 1)); } }}>
        <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block overflow-visible">
          <title id={titre}>{`${c.label} : ${enTexte(c, g.fr[0].value)} en ${periode(g.fr[0].period)}, ${enTexte(c, g.fr[der].value)} en ${periode(g.fr[der].period)}`}</title>
          {[g.maxi, g.mini].map((v, k) => <line key={k} x1={0} x2={W} y1={y(v)} y2={y(v)} className="stroke-border" strokeWidth={1} />)}
          {zero && <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="stroke-muted-foreground/50" strokeWidth={1} />}
          {g.but && <line x1={0} x2={W} y1={y(g.but.valeur)} y2={y(g.but.valeur)} className="stroke-amber-600 dark:stroke-amber-400" strokeWidth={1.5} strokeDasharray="5 4" />}
          <defs><linearGradient id={`${titre}a`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--sujet)" stopOpacity={0.32} /><stop offset="1" stopColor="var(--sujet)" stopOpacity={0} /></linearGradient></defs>
          {!zero && <path d={`${trace(g.fr)}L${x(g.fr[der].period).toFixed(1)} ${y(g.mini).toFixed(1)}L${x(g.fr[0].period).toFixed(1)} ${y(g.mini).toFixed(1)}Z`} fill={`url(#${titre}a)`} className="aire-courbe" />}
          {g.ue.length > 1 && <path d={trace(g.ue)} fill="none" className="stroke-slate-400" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
          <path d={trace(g.fr)} fill="none" className="trace-courbe stroke-[var(--sujet)]" pathLength={1} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
          {g.fr.length <= 6 && g.fr.map((p) => <circle key={p.period} cx={x(p.period)} cy={y(p.value)} r={3} className="fill-[var(--sujet)]" />)}
          {vu !== null && <line x1={x(pt.period)} x2={x(pt.period)} y1={HAUT} y2={H - BAS} className="stroke-foreground/40" strokeWidth={1} />}
          <circle cx={x(pt.period)} cy={y(pt.value)} r={5} className="fill-[var(--sujet)] stroke-card" strokeWidth={2} />
        </svg>
        <span className="pointer-events-none absolute left-0 top-0 bg-card/80 pr-1 text-[12px] leading-none text-muted-foreground">{nombre(g.maxi, Math.abs(g.maxi) < 10 ? 1 : 0)}</span>
        <span className="pointer-events-none absolute left-0 bg-card/80 pr-1 text-[12px] leading-none text-muted-foreground" style={{ top: y(g.mini) - 14 }}>{nombre(g.mini, Math.abs(g.mini) < 10 ? 1 : 0)}</span>
        <span className="pointer-events-none absolute bottom-0 left-0 text-[12px] leading-none text-muted-foreground">{periode(g.fr[0].period)}</span>
        <span className="pointer-events-none absolute bottom-0 right-0 text-[12px] leading-none text-muted-foreground">{periode(g.fr[der].period)}</span>
      </div>
      {g.but && <figcaption className="mt-2 flex items-start gap-2 text-[13px] leading-snug text-foreground"><i className="mt-2 w-4 shrink-0 border-t-2 border-dashed border-amber-600 dark:border-amber-400" /><span>{g.but.texte}. <a href={g.but.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Lire la source</a></span></figcaption>}
    </figure>
  );
}
