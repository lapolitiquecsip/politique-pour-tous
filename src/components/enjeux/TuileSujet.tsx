import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { evolution, valeur, type Chiffre } from "@/lib/enjeux/chiffres";
import type { Domaine } from "@/lib/enjeux/domaines";

/** Une couleur vive par sujet (texte blanc lisible partout). Elle distingue les sujets : jamais un parti, jamais « bien » ou « mal ». */
const FONDS: Record<string, string> = {
  "pouvoir-achat": "from-rose-600 to-pink-700", sante: "from-blue-600 to-indigo-700", retraites: "from-violet-600 to-purple-800", emploi: "from-emerald-700 to-teal-800",
  logement: "from-orange-700 to-red-700", education: "from-fuchsia-700 to-purple-800", transports: "from-sky-700 to-blue-800",
  "finances-publiques": "from-indigo-600 to-violet-800", industrie: "from-rose-600 to-red-700", agriculture: "from-green-700 to-emerald-800",
  securite: "from-blue-700 to-indigo-900", justice: "from-purple-600 to-fuchsia-800", immigration: "from-teal-700 to-cyan-800", societe: "from-pink-600 to-rose-700", institutions: "from-indigo-600 to-blue-800", culture: "from-orange-700 to-rose-700",
  climat: "from-emerald-700 to-green-800", energie: "from-orange-700 to-red-700",
  defense: "from-violet-700 to-purple-900", "union-europeenne": "from-blue-600 to-blue-800", "outre-mer": "from-cyan-700 to-teal-800",
};

/** L'objet du sujet, détouré (public/images/enjeux, dessiné par IA le 29/12/2026) : un décor, donc sans texte de remplacement. */
function Objet({ slug, className, vite }: { slug: string; className: string; vite: boolean }) {
  return (
    <span aria-hidden className={`pointer-events-none ${className}`}>
      <span className="absolute inset-[8%] rounded-full bg-white/25 blur-2xl" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/images/enjeux/${slug}.webp`} alt="" width={520} height={520} loading={vite ? "eager" : "lazy"} decoding="async" className="relative h-full w-full object-contain drop-shadow-[0_14px_14px_rgba(0,0,0,0.35)] transition-transform duration-500 motion-safe:group-hover:-rotate-3 motion-safe:group-hover:scale-110" />
    </span>
  );
}

/** Pas de « ? » ni de « % » seul en début de ligne. */
const collee = (t: string) => t.replace(/ ([?!:;%])/g, "\u00a0$1");
/** L'unité, en petit à côté du nombre (la police des titres n'a que des capitales : « Mt CO₂e » y serait faux). */
const unite = (c: Chiffre, u: string) => (c.code === "jus_occupation" ? "pour 100 places" : /^%/.test(u) ? "%" : /^€$|^Mt|^Md€|^ans$/.test(u) ? u : /^millions/.test(u) ? "millions" : "");

/** Large (deux colonnes) sur téléphone (`mobile`) et sur ordinateur (`pc`) séparément, pour que chaque grille soit pleine. */
export default function TuileSujet({ d, c, mobile, pc, vite = false }: { d: Domaine; c?: Chiffre; mobile: boolean; pc: boolean; vite?: boolean }) {
  const v = c && valeur(c, c.value), e = c && evolution(c), u = c && v ? unite(c, v.u) : "";
  return (
    <li className={`${mobile ? "col-span-2" : "col-span-1"} ${pc ? "lg:col-span-2" : "lg:col-span-1"}`}>
      <Link href={`/presidentielles-2027/enjeux/${d.slug}/`} className={`group relative isolate flex h-full flex-col overflow-hidden rounded-3xl bg-gradient-to-br p-4 text-white shadow-md outline-offset-4 transition duration-300 hover:shadow-2xl focus-visible:outline-2 focus-visible:outline-foreground active:scale-[0.98] motion-safe:hover:-translate-y-1 md:p-5 ${mobile ? "min-h-[280px]" : ""} ${pc ? "lg:min-h-[330px]" : ""} ${FONDS[d.slug] ?? "from-indigo-600 to-violet-800"}`}>
        <span className="relative z-10 flex items-start justify-between gap-2">
          <span className={`block font-staatliches uppercase leading-[0.92] ${mobile ? "text-[38px]" : "min-h-[44px] text-[22px] min-[390px]:text-[25px]"} ${pc ? "md:text-[50px]" : "md:min-h-[60px] md:text-[33px]"}`}>{d.nom}</span>
          <ArrowUpRight size={22} aria-hidden className={`${mobile ? "" : "hidden md:block"} shrink-0 opacity-80 transition-transform duration-300 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5`} />
        </span>
        {(mobile || pc) && <span className={`relative z-10 mt-1.5 text-[15px] leading-snug text-white ${mobile ? "" : "hidden"} ${pc ? "lg:block lg:max-w-[46%]" : "lg:hidden"}`}>{collee(d.accroche)}</span>}
        <Objet slug={d.slug} vite={vite} className={`${mobile ? "absolute bottom-3 right-2 h-[156px] w-[156px] md:h-[210px] md:w-[210px]" : "relative mx-auto my-2 block aspect-square w-full max-w-[136px] md:max-w-[176px]"} ${pc ? "lg:absolute lg:bottom-3 lg:right-3 lg:m-0 lg:h-[238px] lg:w-[238px] lg:max-w-none" : mobile ? "lg:relative lg:inset-auto lg:mx-auto lg:my-2 lg:block lg:h-[176px] lg:w-[176px]" : ""}`} />
        {c && v && (
          <span className={`relative z-10 mt-auto block pt-1 ${mobile ? "max-w-[46%]" : ""} ${pc ? "lg:max-w-[46%]" : "lg:max-w-none"}`}>
            <span className="flex flex-wrap items-baseline gap-x-1.5">
              <span className={`font-staatliches leading-none tabular-nums ${mobile ? "text-[52px]" : "text-[38px]"} ${pc ? "md:text-[64px]" : "md:text-[46px]"}`}>{v.n}</span>
              {u && <span className="whitespace-nowrap text-[17px] font-extrabold md:text-[20px]">{u}</span>}
            </span>
            <span className="mt-1 block text-[13px] font-semibold leading-snug text-white md:text-[14px]">{collee(`${c.label}${e ? `, ${e.texte.replace(/ \(.*\)$/, "")}` : ""}`)}</span>
          </span>
        )}
      </Link>
    </li>
  );
}
