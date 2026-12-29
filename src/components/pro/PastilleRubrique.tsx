import { RUBRIQUES, type IdOnglet } from "./rubriques";

/**
 * L'icône d'une rubrique, toujours la même et de la même couleur partout : menu, barre du
 * téléphone, titre, recherche, chiffres du jour. On reconnaît l'outil avant d'en lire le nom.
 */
export default function PastilleRubrique({ id, taille = 28 }: { id: IdOnglet; taille?: number }) {
  const { Icone, couleurs: [a, b] } = RUBRIQUES.find(r => r.id === id)!;
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center text-white" style={{ width: taille, height: taille, borderRadius: Math.round(taille * 0.29), background: `linear-gradient(145deg, ${a}, ${b})` }}>
      <Icone size={Math.round(taille * 0.6)} strokeWidth={2.2} />
    </span>
  );
}
