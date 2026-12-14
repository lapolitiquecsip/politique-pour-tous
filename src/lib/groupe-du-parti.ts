/**
 * Parti d'un candidat → son groupe à l'Assemblée nationale (17e législature), pour montrer « ce que
 * vote son camp » sur sa fiche (14/12/2026, parcours TikTok → présidentielle → lois).
 *
 * Seulement les partis qui forment clairement un groupe (ou en sont le cœur, comme le PCF pour GDR
 * et Place publique, dont les députés siègent avec les socialistes). Un parti sans groupe, ou dont
 * les élus sont dispersés (Debout !, Génération écologie, Reconquête…), ne renvoie rien : mieux vaut
 * ne rien montrer qu'une association fausse.
 * Les codes PO sont ceux de l'Assemblée (scrutins.group_results[].group_id).
 */
export type GroupeAN = { id: string; label: string; precision?: string };

const TABLE: [RegExp, GroupeAN][] = [
  [/^parti socialiste$/i, { id: "PO845419", label: "Socialistes" }],
  [/^place publique$/i, { id: "PO845419", label: "Socialistes", precision: "où siègent les députés de son parti" }],
  [/^renaissance$/i, { id: "PO845407", label: "Ensemble pour la République" }],
  [/^horizons$/i, { id: "PO845470", label: "Horizons" }],
  [/^rassemblement national$/i, { id: "PO845401", label: "Rassemblement national" }],
  [/^la france insoumise$/i, { id: "PO845413", label: "La France insoumise" }],
  [/^pcf$|^parti communiste/i, { id: "PO845514", label: "Gauche démocrate et républicaine", precision: "le groupe des députés communistes" }],
  [/^les [ée]cologistes$/i, { id: "PO845439", label: "Écologiste et social" }],
  [/^les r[ée]publicains$/i, { id: "PO845425", label: "Droite républicaine" }],
  [/^modem|^mouvement d[ée]mocrate/i, { id: "PO845454", label: "Les Démocrates" }],
];

export function groupeDuParti(parti?: string | null): GroupeAN | null {
  const p = (parti || "").trim();
  return TABLE.find(([re]) => re.test(p))?.[1] ?? null;
}
