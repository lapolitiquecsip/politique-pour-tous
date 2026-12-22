import type { Metadata } from "next";
import Quiz from "./Quiz";

// Quiz présidentielle 2027 (22/12/2026) : demandé par des visiteurs. 30 ou 100 affirmations, positions des candidats
// sourcées et validées une par une, calcul dans le navigateur (aucune réponse envoyée).
export const metadata: Metadata = {
  title: "Quiz présidentielle 2027 : quel candidat est le plus proche de vos idées ?",
  description: "Répondez à 30 ou 100 affirmations et découvrez de quels candidats à la présidentielle 2027 vous êtes le plus proche. Chaque position est sourcée. Gratuit, sans compte, vos réponses restent sur votre appareil.",
  alternates: { canonical: "/presidentielles-2027/quiz/" },
  openGraph: {
    title: "Quiz présidentielle 2027 : de quel candidat êtes-vous le plus proche ?",
    description: "30 ou 100 affirmations, des positions sourcées, un résultat détaillé. Gratuit et sans compte.",
  },
};

export default function Page() {
  return <Quiz />;
}
