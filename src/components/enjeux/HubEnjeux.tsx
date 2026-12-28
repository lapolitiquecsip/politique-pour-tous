"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { DOMAINES, GROUPES } from "@/lib/enjeux/domaines";
import { evolution, valeur, type Chiffre } from "@/lib/enjeux/chiffres";
import IconeSujet from "./IconeSujet";

const plat = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Mots que tapent les gens, rangés au bon endroit. */
const SYNONYMES: Record<string, string> = { "pouvoir-achat": "smic salaire prix inflation argent pauvrete courses", sante: "medecin hopital medicament secu", emploi: "chomage rsa 35 heures boulot", logement: "loyer immobilier hlm maison", education: "ecole universite prof bac", transports: "voiture train sncf route", "finances-publiques": "dette deficit budget isf tva fiscalite", industrie: "ia intelligence artificielle entreprise economie croissance", agriculture: "pesticide bio ferme mercosur paysan", securite: "police delinquance violence drogue cannabis homicide", justice: "prison juge peine", immigration: "etranger asile oqtf titre de sejour", societe: "femmes naissance natalite laicite handicap egalite", institutions: "vote referendum 49.3 abstention parlement", culture: "television presse media", climat: "ecologie co2 carbone pollution environnement rechauffement", energie: "nucleaire eolien electricite gaz solaire", defense: "armee otan ukraine guerre", "union-europeenne": "europe ue bruxelles international", "outre-mer": "guadeloupe martinique guyane reunion mayotte" };

/** Le choix du sujet : une case par sujet, son chiffre phare, et une recherche. */
export default function HubEnjeux({ initiaux }: { initiaux?: Chiffre[] }) {
  const [C, setC] = useState<Chiffre[]>(initiaux ?? []), [t, setT] = useState("");
  useEffect(() => {
    if (initiaux?.length) return;
    supabase.from("indicators").select("code, label, value, unit, period, period_label, history, better_when").in("code", DOMAINES.map((d) => d.codes[0])).then(({ data }) => setC((data ?? []) as unknown as Chiffre[]));
  }, [initiaux]);
  const M = useMemo(() => new Map(C.map((c) => [c.code, c])), [C]);
  const mots = plat(t).split(/\s+/).filter(Boolean), garde = DOMAINES.filter((d) => mots.every((m) => plat(`${d.nom} ${d.accroche} ${SYNONYMES[d.slug] ?? ""}`).includes(m)));
  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Chercher un sujet</span>
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input type="search" value={t} onChange={(e) => setT(e.target.value)} placeholder="Chômage, nucléaire, prison…" enterKeyHint="search" className="min-h-[52px] w-full rounded-2xl border border-border bg-card pl-11 pr-4 text-[16px] text-foreground placeholder:text-muted-foreground" />
      </label>
      {!garde.length && <p className="mt-6 text-[15px] text-muted-foreground">Aucun sujet pour « {t} ». Essayez un mot plus court, par exemple « école » ou « dette ».</p>}
      {GROUPES.map((g) => {
        const L = garde.filter((d) => d.groupe === g); if (!L.length) return null;
        return (
          <section key={g} className="mt-7">
            <h2 className="text-[17px] font-black text-foreground">{g}</h2>
            <ul className="mt-2.5 grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3">
              {L.map((d) => {
                const c = M.get(d.codes[0]), v = c && valeur(c, c.value), e = c && evolution(c);
                return (
                  <li key={d.slug}>
                    <Link href={`/presidentielles-2027/enjeux/${d.slug}/`} className="flex h-full min-h-[148px] flex-col rounded-2xl border border-border bg-card p-3.5 transition hover:border-foreground/40">
                      <span className="flex items-center gap-2 text-[15px] font-black leading-tight text-foreground"><IconeSujet nom={d.icone} size={19} className="shrink-0 text-accent" />{d.nom}</span>
                      {c && v ? <span className="mt-auto pt-3"><span className="block font-staatliches text-[27px] leading-none tabular-nums text-foreground">{v.n}{/^%/.test(v.u) ? " %" : /^€$|^Mt/.test(v.u) ? ` ${v.u}` : /^millions/.test(v.u) ? " M" : ""}</span><span className="mt-1 block text-[13px] leading-snug text-muted-foreground">{c.label}{e ? `, ${e.texte.replace(/ \(.*\)$/, "")}` : ""}</span></span>
                        : <span className="mt-auto pt-3 text-[13px] leading-snug text-muted-foreground">{d.accroche}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <p className="mt-7 flex items-start gap-2 text-[13px] leading-relaxed text-muted-foreground"><ArrowRight size={14} className="mt-1 shrink-0" />Sources : INSEE, Eurostat, RTE, ministères de l&apos;Intérieur et de l&apos;Éducation, DREES. Relevé automatique plusieurs fois par semaine.</p>
    </div>
  );
}
