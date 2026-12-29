"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MousePointerClick } from "lucide-react";
import { api } from "@/lib/api";
import { groupByCode } from "@/lib/data/epGroups";
import { SENATE_GROUPS } from "@/lib/senate-groups";

// Hémicycles de l'Assemblée nationale et du Sénat (façon Datan, plus moderne).
// Couleurs = couleurs politiques (identité) ; structure = guide dataviz (légende + labels
// directs, badges contrastés, écart 2px entre secteurs, thème clair/sombre).

type Group = { label: string; seats: number; color: string; order: number; slug?: string | null; href?: string | null; vacant?: boolean };

// Nombre de sièges fixé par la loi : le total affiché est celui des sièges, pas celui des élus
// en exercice (un siège reste vacant le temps que le remplaçant prenne ses fonctions).
const SIEGES = { an: 577, senat: 348 } as const;

// Ordre gauche → droite dans l'hémicycle (rang par sigle) pour l'Assemblée.
const AN_ORDER: Record<string, number> = {
  LFI: 0, PCF: 1, GDR: 1, EELV: 2, ECO: 2, PS: 3, SOC: 3, LIOT: 4, DEM: 5, MoDem: 5,
  RE: 6, EPR: 6, HOR: 7, LR: 8, DR: 8, UDR: 9, RN: 10, NI: 11,
};
// Groupes du Parlement européen (côté français) → couleur + ordre gauche→droite.
const EU_GROUPS: Record<string, { label: string; color: string; order: number }> = {
  GUE: { label: "The Left (GUE)", color: "#B71C3B", order: 0 },
  VERTS: { label: "Verts/ALE", color: "#4CA85F", order: 1 },
  "S&D": { label: "S&D", color: "#E24E8B", order: 2 },
  SD: { label: "S&D", color: "#E24E8B", order: 2 },
  RE: { label: "Renew (RE)", color: "#F2960F", order: 3 },
  PPE: { label: "PPE", color: "#2E5AAC", order: 4 },
  ECR: { label: "ECR", color: "#3A7CA5", order: 5 },
  ESN: { label: "ESN", color: "#1B3A6B", order: 6 },
  PFE: { label: "Patriotes (PfE)", color: "#313567", order: 7 },
  NI: { label: "Non inscrits", color: "#8D949A", order: 9 },
};

// Groupes du Sénat : la table est partagée avec la page du renouvellement, qui
// colore la carte des départements avec les mêmes couleurs. Voir src/lib/senate-groups.ts.
const SENATE = SENATE_GROUPS;

function polar(cx: number, cy: number, r: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy - r * Math.sin(a)] as const;
}
// Secteur annulaire du haut, tracé par échantillonnage de points (robuste, pas de doute
// sur l'orientation des arcs SVG). deg décroît de gauche 180° vers droite 0°.
function sectorPath(cx: number, cy: number, r0: number, r1: number, degStart: number, degEnd: number) {
  const steps = Math.max(2, Math.ceil(Math.abs(degStart - degEnd)));
  const outer: string[] = [], inner: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const d = degStart + ((degEnd - degStart) * i) / steps;
    const [ox, oy] = polar(cx, cy, r1, d);
    const [ix, iy] = polar(cx, cy, r0, d);
    outer.push(`${ox} ${oy}`);
    inner.push(`${ix} ${iy}`);
  }
  inner.reverse();
  return `M ${outer.join(" L ")} L ${inner.join(" L ")} Z`;
}

function Hemicycle({ title, total, groups, enExercice }: { title: string; total: number; groups: Group[]; enExercice?: number }) {
  const W = 640, H = 340, cx = W / 2, cy = 300, r0 = 92, r1 = 250, rBadge = r1 + 22;
  const sorted = [...groups].sort((a, b) => a.order - b.order);
  const sum = sorted.reduce((s, g) => s + g.seats, 0) || 1;
  const PAD = 0.6; // écart angulaire (°) entre secteurs, façon 2px de séparation

  let cursor = 180;
  const arcs = sorted.map((g) => {
    const span = (g.seats / sum) * 180;
    const degStart = cursor, degEnd = cursor - span;
    cursor = degEnd;
    const mid = (degStart + degEnd) / 2;
    const [bx, by] = polar(cx, cy, rBadge, mid);
    return { g, degStart: degStart - PAD / 2, degEnd: degEnd + PAD / 2, mid, bx, by, big: span > 7 };
  });

  const router = useRouter();
  // Survol : le secteur ressort radialement, les autres s'estompent, le centre affiche le
  // groupe survolé. Aucun changement au repos. (Effet type « donut interactif ».)
  const [hovered, setHovered] = useState<number | null>(null);
  const OFF = 13;
  const offset = (mid: number): [number, number] => {
    const a = (mid * Math.PI) / 180;
    return [OFF * Math.cos(a), -OFF * Math.sin(a)];
  };
  const hg = hovered !== null ? sorted[hovered] : null;
  const clip = (s: string) => (s.length > 15 ? s.slice(0, 14) + "…" : s);
  const EASE = "transform .28s cubic-bezier(.2,.8,.2,1), opacity .2s ease, filter .2s ease";
  // Destination au clic : fiche du parti (slug) ou, à défaut, un lien explicite (href, ex. UE).
  const linkOf = (g: Group): string | null => g.href ?? (g.slug ? `/partis/${g.slug}` : null);
  return (
    <figure className="flex flex-col items-center">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[560px]" role="img" aria-label={`${title} : ${total} sièges`}>
        <defs>
          <pattern id="hachures-vacant" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="#e5e7eb" /><line x1="0" y1="0" x2="0" y2="6" stroke="#9ca3af" strokeWidth="2" />
          </pattern>
        </defs>
        {arcs.map(({ g, degStart, degEnd, mid }, i) => {
          const isH = hovered === i, dim = hovered !== null && !isH;
          const [dx, dy] = offset(mid);
          return (
            <path key={i} d={sectorPath(cx, cy, r0, r1, degStart, degEnd)} fill={g.vacant ? "url(#hachures-vacant)" : g.color}
              onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)}
              onClick={() => { const l = linkOf(g); if (l) router.push(l); }}
              className={linkOf(g) ? "cursor-pointer" : ""}
              style={{ transform: isH ? `translate(${dx}px, ${dy}px)` : "translate(0,0)", transition: EASE,
                opacity: dim ? 0.4 : 1, filter: dim ? "grayscale(.75)" : (isH ? "brightness(1.06)" : "none") }}>
              <title>{`${g.label} — ${g.seats} sièges${linkOf(g) ? " · cliquer pour en savoir plus" : ""}`}</title>
            </path>
          );
        })}
        {/* Badges de sièges (seulement pour les secteurs assez larges pour rester lisibles). */}
        {arcs.map(({ g, bx, by, mid, big }, i) => {
          if (!big) return null;
          const isH = hovered === i, dim = hovered !== null && !isH;
          const [dx, dy] = offset(mid);
          return (
            <g key={`b-${i}`} style={{ transform: `translate(${isH ? dx : 0}px, ${isH ? dy : 0}px) scale(${isH ? 1.18 : 1})`,
              transformBox: "fill-box", transformOrigin: "center", transition: EASE, opacity: dim ? 0.4 : 1 }}>
              <circle cx={bx} cy={by} r={17} fill={g.color} stroke="white" strokeWidth={2} className="dark:stroke-slate-900" />
              <text x={bx} y={by} textAnchor="middle" dominantBaseline="central" className="fill-white font-black" fontSize={13}>{g.seats}</text>
            </g>
          );
        })}
        <text x={cx} y={cy - 34} textAnchor="middle" className="font-staatliches" fontSize={40}
          style={{ fill: hg ? hg.color : undefined }} fillOpacity={1}>
          <tspan className={hg ? "" : "fill-slate-900 dark:fill-white"}>{hg ? hg.seats : total}</tspan>
        </text>
        <text x={cx} y={cy - 8} textAnchor="middle" className="fill-slate-400 font-black uppercase" fontSize={hg ? 11 : 13} letterSpacing={hg ? 1 : 2}>{hg ? clip(hg.label) : (enExercice != null ? "sièges" : title)}</text>
      </svg>{" "}
      {/* Légende (identité jamais portée par la seule couleur) — cliquable vers la fiche du parti. */}
      <div className="mt-2 flex flex-wrap justify-center gap-x-1 gap-y-0.5 md:gap-x-4 md:gap-y-1.5">
        {sorted.map((g, i) => {
          const isH = hovered === i, dim = hovered !== null && !isH;
          const inner = (
            <>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: g.vacant ? "repeating-linear-gradient(45deg,#e5e7eb 0 2px,#9ca3af 2px 4px)" : g.color }} />
              {g.label} <span className="text-muted-foreground">· {g.seats}</span>
            </>
          );
          const cls = "inline-flex min-h-[44px] items-center gap-1.5 px-2 text-[13px] font-bold md:min-h-0 md:px-0 md:text-[11px] text-muted-foreground dark:text-slate-300 transition-all";
          const style = { opacity: dim ? 0.4 : 1, transform: isH ? "scale(1.08)" : "scale(1)" };
          const link = linkOf(g);
          return link ? (
            <Link key={i} href={link} onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)} className={`${cls} hover:text-red-600`} style={style}>{inner}{" "}</Link>
          ) : (
            <span key={i} onMouseEnter={() => setHovered(i)} onMouseLeave={() => setHovered(null)} className={cls} style={style}>{inner}{" "}</span>
          );
        })}
      </div>{" "}
      {enExercice != null && (
        <p className="mt-2 text-center text-[12px] font-bold text-muted-foreground">
          {total} sièges · {enExercice} {title.toLowerCase()} en exercice{total - enExercice > 0 ? ` · ${total - enExercice} siège${total - enExercice > 1 ? "s" : ""} vacant${total - enExercice > 1 ? "s" : ""}` : ""}
        </p>
      )}{" "}
      {sorted.some(g => linkOf(g)) && (
        <figcaption className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-yellow-200 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-800 shadow-sm dark:bg-yellow-300 dark:text-slate-900">
          <MousePointerClick className="h-3 w-3" />{" "}
          Cliquez sur un {sorted.some(g => g.href) ? "groupe" : "parti"} pour en savoir plus
        </figcaption>
      )}
    </figure>
  );
}

// chamber = "both" (page Lois) | "an" | "senat" | "eu" (pages par organe).
export default function HemicycleChart({ chamber = "both", title, subtitle }: { chamber?: "both" | "an" | "senat" | "eu"; title?: string; subtitle?: string }) {
  const [an, setAn] = useState<Group[] | null>(null);
  const [senat, setSenat] = useState<Group[] | null>(null);
  const [eu, setEu] = useState<Group[] | null>(null);
  const [vacantsAN, setVacantsAN] = useState<{ departement: string; circonscription: number; ancien: string }[]>([]);

  useEffect(() => {
    let active = true;
    if (chamber === "both" || chamber === "an") {
      api.getParties().then((rows: any[]) => {
        if (!active) return;
        setAn((rows || []).filter(r => r.effectif > 0).map(r => ({
          label: r.abbrev || r.name, seats: r.effectif, color: r.color || "#8D949A", order: AN_ORDER[r.abbrev] ?? AN_ORDER[r.name] ?? 8, slug: r.slug || null,
        })));
      }).catch(() => setAn([]));
      api.getSiegesVacantsAN().then(v => { if (active) setVacantsAN(v); }).catch(() => {});
    }
    if (chamber === "both" || chamber === "senat") {
      api.getSenateComposition().then((rows: any[]) => {
        if (!active) return;
        setSenat((rows || []).map(r => {
          const m = SENATE[r.group] || { label: r.group, color: "#8D949A", order: 8 };
          return { label: m.label, seats: r.seats, color: m.color, order: m.order, slug: m.slug || null };
        }));
      }).catch(() => setSenat([]));
    }
    if (chamber === "eu") {
      api.getMeps().then((rows: any[]) => {
        if (!active) return;
        const counts = new Map<string, number>();
        for (const m of rows || []) { const g = (m.ep_group_code || "NI"); counts.set(g, (counts.get(g) || 0) + 1); }
        setEu([...counts.entries()].map(([code, seats]) => {
          // La base écrit le sigle avec sa typographie d'origine (« PfE ») : on cherche en
          // majuscules, sinon le plus gros groupe français retombe sur le gris des non-inscrits.
          const m = EU_GROUPS[code.toUpperCase()] || { label: code, color: "#8D949A", order: 8 };
          // Fiche de groupe européen si elle existe, sinon liste filtrée des eurodéputés.
          const g = groupByCode(code);
          return { label: m.label, seats, color: m.color, order: m.order, href: g ? `/groupes-europeens/${g.slug}` : `/eurodeputes?group=${encodeURIComponent(code)}` };
        }));
      }).catch(() => setEu([]));
    }
    return () => { active = false; };
  }, [chamber]);

  const anElus = useMemo(() => (an || []).reduce((s, g) => s + g.seats, 0), [an]);
  const senElus = useMemo(() => (senat || []).reduce((s, g) => s + g.seats, 0), [senat]);
  // Sièges sans titulaire : secteur hachuré à droite, compté dans le total des sièges.
  const avecVacants = (groups: Group[] | null, elus: number, sieges: number): Group[] | null =>
    !groups ? null : elus < sieges ? [...groups, { label: "Sièges vacants", seats: sieges - elus, color: "#d1d5db", order: 99, vacant: true }] : groups;
  const anG = useMemo(() => avecVacants(an, anElus, SIEGES.an), [an, anElus]);
  const senG = useMemo(() => avecVacants(senat, senElus, SIEGES.senat), [senat, senElus]);
  const anTotal = Math.max(SIEGES.an, anElus), senTotal = Math.max(SIEGES.senat, senElus);
  const euTotal = useMemo(() => (eu || []).reduce((s, g) => s + g.seats, 0), [eu]);

  const ready = chamber === "both" ? (an && senat) : chamber === "an" ? an : chamber === "senat" ? senat : eu;
  if (!ready) return null;

  return (
    <section className="mx-auto max-w-7xl px-4">
      <div className="rounded-[2.5rem] border border-border dark:border-slate-800 bg-card dark:bg-slate-900 p-6 md:p-10 shadow-sm">
        <div className="mb-6 text-center">
          <p className="text-[11px] font-black uppercase tracking-[0.25em] text-red-700 dark:text-red-400">{subtitle || "Composition du Parlement"}</p>{" "}
          <h2 className="mt-1 text-3xl font-staatliches uppercase tracking-tight text-foreground dark:text-white md:text-4xl">
            {title || "Qui siège à l'Assemblée et au Sénat"}
          </h2>
        </div>{" "}
        {chamber === "both" ? (
          <div className="grid gap-10 md:grid-cols-2">
            <Hemicycle title="Députés" total={anTotal} groups={anG!} enExercice={anElus} />{" "}
            <Hemicycle title="Sénateurs" total={senTotal} groups={senG!} enExercice={senElus} />
          </div>
        ) : (
          <div className="mx-auto max-w-2xl">
            {chamber === "an" && <Hemicycle title="Députés" total={anTotal} groups={anG!} enExercice={anElus} />}
            {chamber === "senat" && <Hemicycle title="Sénateurs" total={senTotal} groups={senG!} enExercice={senElus} />}
            {chamber === "eu" && <Hemicycle title="Eurodéputés FR" total={euTotal} groups={eu!} />}
          </div>
        )}{" "}
        {(chamber === "an" || chamber === "both") && vacantsAN.length > 0 && anElus < SIEGES.an && (
          // Replié : le détail des sièges vacants est une précision, pas l'essentiel de la section.
          <details className="mx-auto mt-6 max-w-3xl rounded-2xl bg-muted px-4 py-3 text-[12px] leading-relaxed text-muted-foreground">
            <summary className="cursor-pointer text-center font-bold text-foreground">
              {SIEGES.an - anElus} siège{SIEGES.an - anElus > 1 ? "s" : ""} vacant{SIEGES.an - anElus > 1 ? "s" : ""} — pourquoi ?
            </summary>
            <p className="mt-2 text-center">
              En attendant l&apos;entrée en fonction du remplaçant : {vacantsAN.map(v => `${v.departement} (${v.circonscription}${v.circonscription === 1 ? "re" : "e"} circ., ${v.ancien})`).join(", ")}.
              Un député qui quitte l&apos;Assemblée (élu sénateur, nommé au Gouvernement, devenu maire…) est en général remplacé par son suppléant ; à défaut, une élection partielle est organisée.
            </p>
          </details>
        )}
      </div>
    </section>
  );
}
