// Hero « poster » de la page Europe, inspiré du hero Présidentielles 2027, adapté aux
// couleurs du drapeau de l'UE (bleu #003399 + or #FFCC00) avec la couronne de 12 étoiles.

import { MousePointerClick, ChevronDown } from "lucide-react";
import HeroActions from "./HeroActions";

function StarCrown() {
  // 12 étoiles d'or disposées en arc au-dessus du titre.
  const stars = Array.from({ length: 12 }, (_, i) => {
    const a = (-170 + (i * 340) / 11) * (Math.PI / 180); // arc large en haut
    return [200 + 190 * Math.cos(a), 120 + 90 * Math.sin(a)] as const;
  });
  const star = (cx: number, cy: number, r: number) => {
    const pts = Array.from({ length: 10 }, (_, k) => {
      const rad = k % 2 === 0 ? r : r * 0.42;
      const ang = (-90 + k * 36) * (Math.PI / 180);
      return `${cx + rad * Math.cos(ang)},${cy + rad * Math.sin(ang)}`;
    }).join(" ");
    return <polygon key={`${cx}-${cy}`} points={pts} fill="#FFCC00" />;
  };
  return (
    <svg viewBox="0 0 400 150" className="pointer-events-none absolute left-1/2 top-0 w-[340px] max-w-[90vw] -translate-x-1/2 opacity-90 md:w-[440px]">
      {stars.map(([x, y]) => star(x, y, 7))}
    </svg>
  );
}

// Avec `actions` (comme ChamberHero) : une phrase sur téléphone, deux boutons, et le sommaire
// passe dans la barre collante (SectionNav) sous le hero.
export default function EuropeHero({ description, descriptionCourte, actions, links }: {
  description: string; descriptionCourte?: string; actions?: { label: string; href: string; focus?: string }[]; links: { label: string; href: string }[];
}) {
  const img = `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/images/parlement_europeen_premium.webp`;
  return (
    <div className={`relative overflow-hidden bg-[#00133a] px-4 text-center ${actions ? "pt-24 pb-10 md:pt-28 md:pb-16" : "pt-28 pb-16"}`}>
      {/* Photo de l'hémicycle du Parlement européen + voile bleu pour la lisibilité. */}
      <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${img})` }} />{" "}
      <div className="absolute inset-0 bg-gradient-to-b from-[#00133a]/86 via-[#00133a]/72 to-[#00133a]/95" />{" "}
      {/* Halos lumineux (bleu + or). */}
      <div className="absolute left-1/4 top-0 h-96 w-96 -translate-x-1/2 rounded-full bg-[#003399]/40 blur-[120px]" />{" "}
      <div className="absolute right-1/4 top-10 h-96 w-96 translate-x-1/2 rounded-full bg-[#FFCC00]/15 blur-[130px]" />{" "}
      <StarCrown />{" "}
      <div className="relative z-10 mx-auto max-w-5xl">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#FFCC00]/30 bg-white/5 px-4 py-1.5 text-[11px] font-black uppercase tracking-[0.25em] text-[#FFD54A]">
          🇪🇺 Parlement européen · 27 pays
        </span>{" "}
        <h1 className={`${actions ? "mt-5 text-6xl" : "mt-6 text-7xl"} font-staatliches uppercase leading-none tracking-tight text-white md:text-9xl`}>
          EUR<span className="bg-gradient-to-b from-[#FFE07A] to-[#FFCC00] bg-clip-text text-transparent">O</span>PE
        </h1>{" "}
        <div className="mx-auto mt-6 h-1.5 w-44 rounded-full bg-gradient-to-r from-[#003399] via-[#3b6fd4] to-[#FFCC00]" />{" "}
        {descriptionCourte ? (
          <>
            <p className="mx-auto mt-5 max-w-md text-[16px] leading-relaxed text-white/85 md:hidden">{descriptionCourte}</p>
            <p className="mx-auto mt-6 hidden max-w-2xl text-base leading-relaxed text-white/70 md:block">{description}</p>
          </>
        ) : (
          <p className="mx-auto mt-6 max-w-2xl text-[15px] leading-relaxed text-white/70 md:text-base">{description}</p>
        )}{" "}
        {actions && <HeroActions actions={actions} />}{" "}
        <div className={actions ? "hidden" : "mt-8"}>
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#FFCC00]/15 px-3.5 py-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-[#FFD54A] ring-1 ring-[#FFCC00]/25">
            <MousePointerClick size={13} /> {links.length} sections · cliquez pour y accéder
          </p>{" "}
          <div className="flex flex-wrap justify-center gap-2.5">
            {links.map(l => (
              <a key={l.href} href={l.href}
                className="group inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/[0.08] px-4 py-2.5 text-[11px] font-black uppercase tracking-widest text-white shadow-sm transition hover:border-[#FFCC00] hover:bg-[#FFCC00] hover:text-[#00133a] active:scale-95">
                {l.label}{" "}
                <ChevronDown size={13} className="opacity-70 transition group-hover:translate-y-0.5" />{" "}
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
