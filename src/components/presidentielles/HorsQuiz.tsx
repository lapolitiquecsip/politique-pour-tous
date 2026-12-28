"use client";

import { usePathname } from "next/navigation";

/** La liste des candidats déclarés (référencement) suit chaque page de /presidentielles-2027, sauf le quiz, les enjeux et le dossier, où elle
 *  encombrait l'écran sous la question et le résultat (22/12/2026). */
export default function HorsQuiz({ children }: { children: React.ReactNode }) {
  const chemin = usePathname() || "";
  return /^\/presidentielles-2027\/(quiz|enjeux|dossier)/.test(chemin) ? null : <>{children}</>;
}
