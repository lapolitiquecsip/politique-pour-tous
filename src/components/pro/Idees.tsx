/** Avant la première recherche : ce que l'outil donne, et des sujets à essayer d'un clic. */
export default function Idees({ titre, sujets, choisir, apports }: { titre: string; sujets: string[]; choisir: (s: string) => void; apports: [string, string][] }) {
  return (
    <div className="mt-5">
      <p className="text-[13.5px] text-white/70">{titre}</p>{" "}
      <div className="mt-2 flex flex-wrap gap-2">
        {sujets.map(s => <button key={s} type="button" onClick={() => choisir(s)} className="min-h-[38px] rounded-full bg-white/[0.07] px-3.5 text-left text-[13.5px] font-semibold text-white/85 transition hover:bg-fuchsia-500/20 hover:text-white">{s}</button>)}
      </div>{" "}
      <dl className="mt-6 grid gap-x-8 gap-y-4 border-t border-white/[0.08] pt-5 sm:grid-cols-2 lg:grid-cols-4">
        {apports.map(([t, d]) => <div key={t}><dt className="text-[14px] font-bold text-white">{t}</dt>{" "}<dd className="mt-1 text-[13px] leading-relaxed text-white/65">{d}</dd></div>)}
      </dl>
    </div>
  );
}
