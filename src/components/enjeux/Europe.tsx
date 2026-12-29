"use client";

import { useState } from "react";
import { mesurerAction } from "@/lib/mesure";
import { enTexte, periode, type Chiffre } from "@/lib/enjeux/chiffres";
import { Pays } from "./CarteChiffre";

/** La France face à ses voisins, un indicateur à la fois. Le rang est donné tel quel : « 11e valeur la plus élevée », jamais « bon élève ». */
export default function Europe({ L }: { L: Chiffre[] }) {
  const [k, setK] = useState(L[0]?.code), c = L.find((x) => x.code === k) ?? L[0];
  if (!c?.ue) return null;
  const u = c.ue, fr = u.pays.find((p) => p.g === "FR")?.v ?? c.value;
  return (
    <section id="europe" aria-label="La France face à l'Europe" className="mt-6 scroll-mt-36 rounded-3xl border border-border bg-card p-4 md:p-6">
      <h3 className="font-staatliches text-[30px] uppercase leading-none text-foreground md:text-[36px]">La France face à l&apos;Europe</h3>
      {L.length > 1 && <div className="scrollbar-hide -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 md:-mx-6 md:flex-wrap md:px-6">{L.map((x) => <button key={x.code} type="button" aria-pressed={x.code === c.code} onClick={() => { setK(x.code); void mesurerAction("enjeu_europe"); }} className={`min-h-[44px] shrink-0 rounded-full border-2 px-4 text-[14px] font-bold transition-colors ${x.code === c.code ? "border-[var(--sujet)] bg-[var(--sujet)] text-white dark:text-black" : "border-border text-foreground"}`}>{x.label}</button>)}</div>}
      <div key={c.code}>
        <p className="mt-4 text-[18px] font-bold leading-snug text-foreground"><span className="font-staatliches text-[44px] font-normal leading-none text-[var(--sujet)]">{enTexte(c, fr).replace(/(\s?[^\d,\s−-].*)$/, "")}</span>{" "}{enTexte(c, fr).match(/(\s?[^\d,\s−-].*)$/)?.[1]}<span className="block text-[15px] font-semibold text-muted-foreground">{u.rang && u.sur ? `${u.rang === 1 ? "La valeur la plus élevée" : u.rang === u.sur ? "La valeur la plus basse" : `${u.rang}e valeur la plus élevée`} sur ${u.sur} pays, en ${periode(u.periode)}` : `En ${periode(u.periode)}`}</span></p>
        {c.quoi && <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{c.quoi}</p>}
        <Pays c={c} titre={false} />
        {c.source_url && <a href={c.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] items-center text-[13px] text-muted-foreground underline underline-offset-4">Source : {c.source}</a>}
      </div>
    </section>
  );
}
