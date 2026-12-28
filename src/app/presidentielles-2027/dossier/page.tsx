import type { Metadata } from "next";
import Dossier from "./Dossier";

export const metadata: Metadata = {
  title: "Votre dossier avant le vote : 2 ou 3 candidats comparés",
  description: "Choisissez deux ou trois candidats à la présidentielle 2027 et comparez-les sujet par sujet : positions sourcées, chiffres officiels, à garder en PDF.",
  alternates: { canonical: "/presidentielles-2027/dossier/" },
};
export default function Page() { return <Dossier />; }
