import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import HubEnjeux from "@/components/enjeux/HubEnjeux";
import { DOMAINES } from "@/lib/enjeux/domaines";
import { lireChiffres, toutesLesQuestions } from "@/lib/enjeux/donnees";
import type { Chiffre } from "@/lib/enjeux/chiffres";

const TITRE = "Présidentielle 2027 : tout comprendre, sujet par sujet";
const DESC = `Dette, immigration, santé, climat, sécurité… ${DOMAINES.length} sujets, expliqués simplement : fonctionnement, histoire, vrais chiffres, pour et contre, position des candidats. Faites-vous votre avis.`;
export const metadata: Metadata = { title: TITRE, description: DESC, alternates: { canonical: "/presidentielles-2027/enjeux/" }, openGraph: { title: TITRE, description: DESC } };

export default async function Page() {
  let initiaux: Chiffre[] = []; const questions = await toutesLesQuestions();
  try { const M = await lireChiffres(); initiaux = DOMAINES.map((d) => M.get(d.codes[0])).filter((c): c is Chiffre => !!c).map((c) => ({ ...c, ue: null, quoi: null, sub: null })); } catch { /* relus dans le navigateur */ }
  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-4 md:pt-10">
      <Link href="/presidentielles-2027/" className="inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-bold text-muted-foreground"><ArrowLeft size={16} /> Présidentielle 2027</Link>
      <h1 className="mt-1 font-staatliches text-[46px] uppercase leading-[0.9] tracking-tight text-foreground md:text-8xl">Tout comprendre, <span className="mt-1 inline-block rounded-xl bg-rose-600 px-2.5 pb-0.5 pt-1.5 text-white md:rounded-2xl md:px-4">sujet par sujet</span></h1>
      <p className="mb-5 mt-4 max-w-2xl text-[17px] leading-snug text-muted-foreground">Comment ça marche, les vrais chiffres, les arguments des deux côtés et ce que dit chaque candidat. À vous de juger.</p>
      <HubEnjeux initiaux={initiaux} questions={questions} />
    </div>
  );
}
