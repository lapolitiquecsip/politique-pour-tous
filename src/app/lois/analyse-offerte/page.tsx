import type { Metadata } from "next";
import { Suspense } from "react";
import AnalyseOfferte from "./AnalyseOfferte";

// Analyse approfondie OFFERTE par un membre Premium ou Pro (16/12/2026) : lisible en entier avec le lien, sans compte.
export const metadata: Metadata = {
  title: "Une analyse approfondie vous est offerte",
  description: "Un membre Premium vous offre l'analyse approfondie d'une loi : chaque mesure expliquée, avant / après, chiffres, calendrier.",
  robots: { index: false, follow: true },
  openGraph: {
    title: "🎁 Une analyse approfondie vous est offerte",
    description: "Chaque mesure de la loi expliquée, avant / après, chiffres clés et calendrier. Offerte par un membre Premium.",
  },
};

export default function Page() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl px-4 pt-10"><div className="h-64 animate-pulse rounded-[2rem] bg-amber-400/10" /></div>}>
      <AnalyseOfferte />
    </Suspense>
  );
}
