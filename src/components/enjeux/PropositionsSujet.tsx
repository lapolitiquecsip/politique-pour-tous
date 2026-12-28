"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import type { ParCandidat } from "@/lib/enjeux/donnees";
import { mesurerAction } from "@/lib/mesure";
import { Tete } from "./DebatSujet";

/** Ce que chaque programme écrit sur le sujet, mot pour mot. On touche un visage, on lit ses mesures. */
export default function PropositionsSujet({ candidats, sujet }: { candidats: ParCandidat[]; sujet: string }) {
  const [id, setId] = useState<string | null>(null), c = candidats.find((x) => x.id === id);
  if (!candidats.length) return null;
  return (
    <div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0 [&::-webkit-scrollbar]:hidden" role="group" aria-label="Choisir un candidat">
        {candidats.map((x) => (
          <button key={x.id} type="button" aria-pressed={x.id === id} onClick={() => { setId(x.id === id ? null : x.id); void mesurerAction("enjeu_programme"); }}
            className={`flex w-[88px] shrink-0 flex-col items-center gap-1.5 rounded-2xl border p-2 text-center transition ${x.id === id ? "border-primary bg-card ring-2 ring-primary" : "border-border bg-card"}`}>
            <Tete c={x} taille={52} />
            <span className="text-[13px] font-bold leading-tight text-foreground">{x.nom.split(" ").slice(1).join(" ") || x.nom}</span>
            <span className="text-[12px] leading-none text-muted-foreground">{x.total} mesure{x.total > 1 ? "s" : ""}</span>
          </button>
        ))}
      </div>
      {c ? (
        <div className="mt-2 rounded-2xl border border-border bg-card p-4">
          <h3 className="text-[16px] font-black text-foreground">{c.nom}{c.parti && <span className="font-semibold text-muted-foreground">, {c.parti}</span>}</h3>
          <ul className="mt-2 divide-y divide-border">
            {c.extraits.map((p, i) => <li key={i} className="py-3 text-[15px] leading-relaxed text-foreground">{p.texte}{p.url && <> <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-bold underline underline-offset-2">Source <ExternalLink size={11} /></a></>}</li>)}
          </ul>
          <Link href={`/presidentielles-2027/?candidat=${c.slug}`} className="mt-1 inline-flex min-h-[46px] items-center gap-1.5 text-[14px] font-bold text-foreground underline underline-offset-4">{c.total > c.extraits.length ? `${c.extraits.length} mesures sur ${c.total}. Ouvrir tout son programme` : "Ouvrir sa fiche"} <ArrowRight size={15} /></Link>
        </div>
      ) : <p className="mt-1 text-[14px] text-muted-foreground">Touchez un candidat pour lire ses mesures sur le sujet « {sujet} ».</p>}
    </div>
  );
}
