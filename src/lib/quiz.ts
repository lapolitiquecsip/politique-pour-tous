/**
 * Calcul du quiz présidentielle (22/12/2026). Tout se passe dans le navigateur : les réponses ne quittent jamais
 * l'appareil (opinions politiques = données sensibles au sens du RGPD).
 *
 * Méthode (décidée avec Hippolyte le 21/12/2026) :
 * - réponse de l'internaute : -2 (pas du tout d'accord) … +2 (tout à fait d'accord), 0 = sans avis tranché,
 *   null = « je ne sais pas » (la question ne compte pas) ; une question marquée « importante » compte double ;
 * - position du candidat : -2, -1, +1, +2, toujours sourcée et validée ; inconnue = la question ne compte pas pour lui ;
 * - proximité sur une question = 1 - |réponse - position| / 4 (1 = même position, 0 = opposés) ;
 * - score = moyenne pondérée des proximités sur les questions où l'internaute ET le candidat ont une position ;
 * - 23/12/2026 (Hippolyte, sur le modèle de monvote2027.fr) : TOUS les candidats sont classés dès qu'ils partagent
 *   minCommunes questions avec l'internaute ; le score dit sur combien de questions il porte. En dessous de
 *   minFiable questions communes, le résultat est marqué « fragile » et ne peut pas être mis en tête.
 *   (Remplace les seuils de 60 % / 40 % de couverture du 22/12, qui laissaient la plupart des candidats de côté.)
 */
export type Reponse = -2 | -1 | 0 | 1 | 2 | null;
export type PositionQuiz = { q: number; p: -2 | -1 | 1 | 2; t: "programme" | "vote" | "declaration"; url: string; x: string; e: string | null };
export type CandidatQuiz = { id: string; slug: string; nom: string; parti: string | null; photo: string | null; photo_credit: string | null; positions: PositionQuiz[] };
export type QuestionQuiz = { num: number; theme: string; affirmation: string; explication: string | null; dans_30: boolean };
export type DonneesQuiz = { questions: QuestionQuiz[]; candidats: CandidatQuiz[]; maj_le: string | null };

export const minCommunes = (_nbQuestions: number) => 3;
export const minFiable = (nbQuestions: number) => (nbQuestions <= 30 ? 12 : 25);

export type Resultat = {
  candidat: CandidatQuiz;
  classe: boolean;
  fiable: boolean;               // assez de questions communes pour un résultat solide
  score: number | null;          // 0 à 100
  communes: number;              // questions comptées (réponse + position)
  couverture: number;            // part des questions du quiz où sa position est connue
  parTheme: { theme: string; score: number; n: number }[];
};

export const proximite = (r: number, p: number) => 1 - Math.abs(r - p) / 4;

export function calculer(questions: QuestionQuiz[], candidats: CandidatQuiz[], reponses: Record<number, Reponse>, importantes: Set<number>): Resultat[] {
  const nums = new Set(questions.map((q) => q.num));
  const themeDe = new Map(questions.map((q) => [q.num, q.theme]));
  const mini = minCommunes(questions.length);
  const res = candidats.map((c) => {
    const pos = c.positions.filter((x) => nums.has(x.q));
    const couverture = questions.length ? pos.length / questions.length : 0;
    let somme = 0, poids = 0, communes = 0;
    const th = new Map<string, { s: number; w: number; n: number }>();
    for (const x of pos) {
      const r = reponses[x.q];
      if (r === null || r === undefined) continue;
      const w = importantes.has(x.q) ? 2 : 1, v = proximite(r, x.p);
      somme += v * w; poids += w; communes++;
      const t = themeDe.get(x.q) ?? "";
      const a = th.get(t) ?? { s: 0, w: 0, n: 0 };
      a.s += v * w; a.w += w; a.n++; th.set(t, a);
    }
    const classe = communes >= mini;
    return {
      candidat: c, classe, fiable: communes >= minFiable(questions.length), communes, couverture,
      score: classe && poids ? Math.round((somme / poids) * 100) : null,
      parTheme: [...th].map(([theme, a]) => ({ theme, score: Math.round((a.s / a.w) * 100), n: a.n })).sort((a, b) => b.score - a.score),
    };
  });
  // classés d'abord (meilleur score, puis plus de questions communes, puis ordre alphabétique), puis les autres
  return res.sort((a, b) => (a.classe === b.classe ? 0 : a.classe ? -1 : 1)
    || (b.score ?? -1) - (a.score ?? -1) || b.communes - a.communes || a.candidat.nom.localeCompare(b.candidat.nom, "fr"));
}

/**
 * Les 30 questions du quiz court : celles marquées en base (choisies parmi les plus discriminantes, tous thèmes
 * représentés). Tant que la sélection n'est pas faite, une répartition proportionnelle par thème.
 */
export function questionsDuQuiz(toutes: QuestionQuiz[], format: 30 | 100): QuestionQuiz[] {
  if (format === 100) return toutes;
  const marquees = toutes.filter((q) => q.dans_30);
  if (marquees.length >= 25) return marquees;
  const parTheme = new Map<string, QuestionQuiz[]>();
  for (const q of toutes) parTheme.set(q.theme, [...(parTheme.get(q.theme) ?? []), q]);
  const choix: QuestionQuiz[] = [];
  for (const [, qs] of parTheme) choix.push(...qs.slice(0, Math.max(2, Math.round((qs.length * 30) / toutes.length))));
  return choix.slice(0, 30).sort((a, b) => a.num - b.num);
}

export const LIBELLES: { v: Exclude<Reponse, null>; court: string; long: string }[] = [
  { v: 2, court: "Tout à fait d'accord", long: "Tout à fait d'accord" },
  { v: 1, court: "Plutôt d'accord", long: "Plutôt d'accord" },
  { v: 0, court: "Partagé", long: "Ni d'accord ni pas d'accord" },
  { v: -1, court: "Plutôt pas d'accord", long: "Plutôt pas d'accord" },
  { v: -2, court: "Pas du tout d'accord", long: "Pas du tout d'accord" },
];
export const libelle = (v: number | null | undefined) => (v === null || v === undefined ? "Je ne sais pas" : LIBELLES.find((l) => l.v === v)?.long ?? "");
