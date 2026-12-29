/**
 * Le dossier « tout comprendre » d'un sujet (table `enjeux_dossiers`). Écrit par lpcs-serveur/enjeux/dossiers.py, qui
 * retrouve chaque citation mot pour mot dans sa source avant de publier. `s` : numéro de la source dans `sources`.
 */
type S = { s: number };
export type Argument = S & { qui: string; texte: string };
export type Arguments = { num: number; pour: Argument[]; contre: Argument[] };
export type DossierSujet = {
  essentiel: (S & { texte: string })[];
  fonctionnement: (S & { titre: string; texte: string })[];
  concret: (S & { titre: string; texte: string })[];
  acteurs: (S & { qui: string; role: string })[];
  histoire: (S & { annee: string; titre: string; texte: string })[];
  causes: (S & { titre: string; texte: string })[];
  ailleurs: (S & { pays: string; texte: string })[];
  questions: (S & { q: string; r: string })[];
  mots: (S & { mot: string; def: string })[];
  avenir: (S & { quand: string; fin?: string; texte: string })[];
  arguments: Arguments[];
  sources: { url: string; nom: string }[];
};
/** Un argument avec l'adresse de sa source : les débats d'un sujet peuvent venir du dossier d'un autre. */
export type ArgumentsDebat = { pour: (Omit<Argument, "s"> & { url: string; nom: string })[]; contre: (Omit<Argument, "s"> & { url: string; nom: string })[] };
export type QuestionSujet = { slug: string; i: number; q: string };
