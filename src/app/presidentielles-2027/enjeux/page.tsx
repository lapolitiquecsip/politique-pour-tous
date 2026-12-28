import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import HubEnjeux from "@/components/enjeux/HubEnjeux";
import { DOMAINES } from "@/lib/enjeux/domaines";
import { lireChiffres } from "@/lib/enjeux/donnees";
import type { Chiffre } from "@/lib/enjeux/chiffres";

const TITRE = "Présidentielle 2027 : les vrais chiffres, sujet par sujet";
const DESC = `Dette, immigration, santé, climat, sécurité… ${DOMAINES.length} sujets, des chiffres officiels sourcés, la comparaison avec l'Europe et la position des candidats. Faites-vous votre avis.`;
export const metadata: Metadata = { title: TITRE, description: DESC, alternates: { canonical: "/presidentielles-2027/enjeux/" }, openGraph: { title: TITRE, description: DESC } };

export default async function Page() {
  let initiaux: Chiffre[] = [];
  try { const M = await lireChiffres(); initiaux = DOMAINES.map((d) => M.get(d.codes[0])).filter((c): c is Chiffre => !!c).map((c) => ({ ...c, ue: null, quoi: null, sub: null })); } catch { /* relus dans le navigateur */ }
  return (
    <div className="mx-auto max-w-3xl px-4 pb-20 pt-4 md:pt-10">
      <Link href="/presidentielles-2027/" className="inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-bold text-muted-foreground"><ArrowLeft size={16} /> Présidentielle 2027</Link>
      <h1 className="mt-1 font-staatliches text-[46px] uppercase leading-[0.9] tracking-tight text-foreground md:text-7xl">Les vrais chiffres, sujet par sujet</h1>
      <p className="mb-5 mt-3 text-[17px] leading-snug text-muted-foreground">Choisissez un sujet : la situation du pays, chiffres officiels à l&apos;appui, puis ce que chaque candidat en dit. À vous de juger.</p>
      <HubEnjeux initiaux={initiaux} />
    </div>
  );
}
