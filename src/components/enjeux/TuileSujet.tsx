import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { annee, evolution, serieComplete, valeur, type Chiffre } from "@/lib/enjeux/chiffres";
import type { Domaine } from "@/lib/enjeux/domaines";
import IconeSujet from "./IconeSujet";

/** Une couleur vive par sujet (texte blanc lisible partout). Elle distingue les sujets : jamais un parti, jamais « bien » ou « mal ». */
const FONDS: Record<string, string> = {
  "pouvoir-achat": "from-rose-600 to-pink-700", sante: "from-blue-600 to-indigo-700", retraites: "from-violet-600 to-purple-800", emploi: "from-emerald-700 to-teal-800",
  logement: "from-orange-700 to-red-700", education: "from-fuchsia-700 to-purple-800", transports: "from-sky-700 to-blue-800",
  "finances-publiques": "from-indigo-600 to-violet-800", industrie: "from-rose-600 to-red-700", agriculture: "from-green-700 to-emerald-800",
  securite: "from-blue-700 to-indigo-900", justice: "from-purple-600 to-fuchsia-800", immigration: "from-teal-700 to-cyan-800", societe: "from-pink-600 to-rose-700", institutions: "from-indigo-600 to-blue-800", culture: "from-orange-700 to-rose-700",
  climat: "from-emerald-700 to-green-800", energie: "from-orange-700 to-red-700",
  defense: "from-violet-700 to-purple-900", "union-europeenne": "from-blue-600 to-blue-800", "outre-mer": "from-cyan-700 to-teal-800",
};

/** La courbe du chiffre, tracée avec ses vraies valeurs. Elle a sa propre place : jamais derrière un texte. */
function CourbeFond({ c, className }: { c: Chiffre; className: string }) {
  const s = serieComplete(c); if (s.length < 3) return null;
  const x0 = annee(s[0].period), x1 = annee(s[s.length - 1].period), v = s.map((p) => p.value), bas = Math.min(...v), haut = Math.max(...v);
  if (x1 === x0 || haut === bas) return null;
  const P = s.map((p) => [((annee(p.period) - x0) / (x1 - x0)) * 100, 90 - ((p.value - bas) / (haut - bas)) * 80] as const);
  const ligne = P.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join(""), id = `fond-${c.code}`;
  return (
    <span aria-hidden className={`pointer-events-none ${className}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.32" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient></defs>
        <path d={`${ligne}L100 100L0 100Z`} fill={`url(#${id})`} />
        <path d={ligne} fill="none" stroke="#fff" strokeOpacity="0.9" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </span>
  );
}

/** Pas de « ? » ni de « % » seul en début de ligne. */
const collee = (t: string) => t.replace(/ ([?!:;%])/g, "\u00a0$1");
/** L'unité, en petit à côté du nombre (la police des titres n'a que des capitales : « Mt CO₂e » y serait faux). */
const unite = (c: Chiffre, u: string) => (c.code === "jus_occupation" ? "pour 100 places" : /^%/.test(u) ? "%" : /^€$|^Mt|^Md€|^ans$/.test(u) ? u : /^millions/.test(u) ? "millions" : "");

/** `large` : deux colonnes, sur téléphone (`mobile`) et sur ordinateur (`pc`) séparément, pour que chaque grille soit pleine. */
export default function TuileSujet({ d, c, mobile, pc }: { d: Domaine; c?: Chiffre; mobile: boolean; pc: boolean }) {
  const v = c && valeur(c, c.value), e = c && evolution(c);
  return (
    <li className={`${mobile ? "col-span-2" : "col-span-1"} ${pc ? "lg:col-span-2" : "lg:col-span-1"}`}>
      <Link href={`/presidentielles-2027/enjeux/${d.slug}/`} className={`group relative isolate flex h-full min-h-[208px] flex-col overflow-hidden rounded-3xl bg-gradient-to-br p-4 text-white shadow-md outline-offset-4 transition duration-300 hover:shadow-2xl focus-visible:outline-2 focus-visible:outline-foreground active:scale-[0.98] motion-safe:hover:-translate-y-1 md:min-h-[256px] md:p-5 ${FONDS[d.slug] ?? "from-indigo-600 to-violet-800"}`}>
        {c && pc && <CourbeFond c={c} className="absolute bottom-0 left-[50%] right-0 hidden h-[54%] [mask-image:linear-gradient(to_right,transparent,#000_35%)] lg:block" />}
        <span className="relative flex items-start justify-between">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/20 md:h-12 md:w-12"><IconeSujet nom={d.icone} size={24} /></span>
          <ArrowUpRight size={22} aria-hidden className="opacity-80 transition-transform duration-300 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" />
        </span>
        <span className={`relative mt-3 block hyphens-auto font-staatliches uppercase leading-[0.92] ${mobile ? "text-[36px]" : "text-[25px]"} ${pc ? "md:text-[46px]" : "md:text-[32px]"}`}>{d.nom}</span>
        {(mobile || pc) && <span className={`relative mt-1.5 max-w-[36ch] text-[15px] lg:max-w-[48%] leading-snug text-white ${mobile ? "" : "hidden"} ${pc ? "lg:block" : "lg:hidden"}`}>{collee(d.accroche)}</span>}
        {c && <CourbeFond c={c} className={`relative -mx-4 mt-3 block h-14 md:-mx-5 md:h-[72px] ${pc ? "lg:hidden" : ""}`} />}
        {c && v && (
          <span className={`relative -mx-4 -mb-4 mt-auto block px-4 pb-4 pt-2 md:-mx-5 md:-mb-5 md:px-5 md:pb-5 ${pc ? "lg:max-w-[50%]" : ""}`}>
            <span className="flex items-baseline gap-1.5">
              <span className={`font-staatliches leading-none tabular-nums ${mobile ? "text-[52px]" : "text-[38px]"} ${pc ? "md:text-[64px]" : "md:text-[46px]"}`}>{v.n}</span>
              {unite(c, v.u) && <span className="whitespace-nowrap text-[17px] font-extrabold md:text-[20px]">{unite(c, v.u)}</span>}
            </span>
            <span className="mt-1 block text-[13px] font-semibold leading-snug text-white md:text-[14px]">{collee(`${c.label}${e ? `, ${e.texte.replace(/ \(.*\)$/, "")}` : ""}`)}</span>
          </span>
        )}
      </Link>
    </li>
  );
}
