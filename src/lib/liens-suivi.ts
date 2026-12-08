/**
 * Liens de suivi des réseaux sociaux (02/12/2026, demande d'Hippolyte) : un lien différent à chaque
 * endroit où le site est cité, pour voir dans /admin/statistiques d'où viennent les visiteurs, et ce
 * qu'ils font ensuite (inscriptions, paiements).
 *
 * Un lien = l'adresse du site (ou de n'importe quelle page) suivie de « ?via=<code> ». Le code est
 * relevé à l'arrivée (lib/mesure.ts), retiré de la barre d'adresse, et accompagne la visite ; les
 * inscriptions et paiements des 30 jours suivants lui sont attribués. Un code absent de cette liste
 * marche aussi (lettres, chiffres, tirets) : il s'affiche tel quel dans les statistiques.
 * Les paramètres standard « utm_source / utm_medium / utm_content » sont acceptés aussi.
 */
export const SITE = "https://lapolitiquecestsimple.fr";

export type Reseau = "LinkedIn" | "Instagram" | "TikTok";
export type LienSuivi = { code: string; reseau: Reseau; endroit: string; ou: string; court?: string };

export const LIENS_SUIVI: LienSuivi[] = [
  { code: "li-profil", reseau: "LinkedIn", endroit: "Ton profil — site web", ou: "Profil › Coordonnées › Site web (et le lien personnalisé sous ton nom)" },
  { code: "li-selection", reseau: "LinkedIn", endroit: "Ton profil — section « Sélection »", ou: "Profil › Sélection › Ajouter un lien" },
  { code: "li-page", reseau: "LinkedIn", endroit: "Page LPCS — bouton « Visiter le site »", ou: "Page entreprise › Modifier la page › Site web et bouton personnalisé" },
  { code: "li-post", reseau: "LinkedIn", endroit: "Posts — lien dans le texte", ou: "Dans le texte d'un post (ou d'un carrousel PDF)" },
  { code: "li-commentaire", reseau: "LinkedIn", endroit: "Posts — premier commentaire", ou: "Le premier commentaire sous tes posts" },
  { code: "li-message", reseau: "LinkedIn", endroit: "Messages privés", ou: "Quand tu envoies le site en message" },
  { code: "ig-bio", reseau: "Instagram", endroit: "Lien en bio", ou: "Profil › Modifier le profil › Liens" },
  { code: "ig-story", reseau: "Instagram", endroit: "Stories (sticker lien)", ou: "Sticker « Lien » dans une story" },
  { code: "ig-message", reseau: "Instagram", endroit: "Messages privés", ou: "Quand tu envoies le site en message" },
  { code: "tt-bio", reseau: "TikTok", endroit: "Lien en bio", ou: "Profil › Modifier le profil › Site web", court: "/tt" },
];

/** Le lien à coller : l'adresse courte quand elle existe (ex. /tt, sobre en bio), sinon « ?via=<code> ». */
export const lienDeSuivi = (code: string, chemin = "/") => {
  const court = chemin === "/" ? LIENS_SUIVI.find(l => l.code === code)?.court : undefined;
  return court ? `${SITE.replace(/^https:\/\//, "")}${court}` : `${SITE}${chemin}?via=${code}`;
};
export const lienConnu = (code: string) => LIENS_SUIVI.find(l => l.code === code) ?? null;
/** Le réseau d'un code, d'après son préfixe (li-, ig-, tt-) s'il n'est pas dans la liste. */
export const reseauDe = (code: string): Reseau | "Autres" =>
  lienConnu(code)?.reseau ?? (code.startsWith("li-") ? "LinkedIn" : code.startsWith("ig-") ? "Instagram" : code.startsWith("tt-") ? "TikTok" : "Autres");
