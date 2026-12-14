import type { Metadata } from "next";
import Redirection from "./Redirection";

/**
 * Lien court de la bio TikTok (08/12/2026, demande d'Hippolyte : « le plus sobre possible ») :
 * lapolitiquecestsimple.fr/tt → la page Présidentielle 2027 (depuis le 14/12/2026 ; avant : l'accueil),
 * compté comme venant de « tt-bio » (lib/liens-suivi.ts).
 * Le « ?via= » n'apparaît que le temps de la redirection, puis lib/mesure.ts le retire de la barre d'adresse.
 */
export const metadata: Metadata = { title: "La Politique, C'est Simple", robots: { index: false, follow: true } };

export default function LienTikTok() {
  return <Redirection vers="/presidentielles-2027/?via=tt-bio" />;
}
