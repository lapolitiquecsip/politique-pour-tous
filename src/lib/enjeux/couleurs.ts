/**
 * Une couleur vive par sujet : dégradé (texte blanc lisible partout), teinte sur fond clair, teinte sur fond sombre.
 * Elle distingue les sujets : jamais un parti, jamais « bien » ou « mal ».
 */
const COULEURS: Record<string, [fond: string, clair: string, sombre: string]> = {
  "pouvoir-achat": ["from-rose-600 to-pink-700", "#be123c", "#fb7185"], sante: ["from-blue-600 to-indigo-700", "#1d4ed8", "#7aa8ff"], retraites: ["from-violet-600 to-purple-800", "#6d28d9", "#b79bff"], emploi: ["from-emerald-700 to-teal-800", "#047857", "#34d399"],
  logement: ["from-orange-700 to-red-700", "#c2410c", "#fb923c"], education: ["from-fuchsia-700 to-purple-800", "#a21caf", "#e879f9"], transports: ["from-sky-700 to-blue-800", "#0369a1", "#38bdf8"],
  "finances-publiques": ["from-indigo-600 to-violet-800", "#4338ca", "#a5b4fc"], industrie: ["from-rose-600 to-red-700", "#be123c", "#fb7185"], agriculture: ["from-green-700 to-emerald-800", "#15803d", "#4ade80"],
  securite: ["from-blue-700 to-indigo-900", "#1d4ed8", "#7aa8ff"], justice: ["from-purple-600 to-fuchsia-800", "#7e22ce", "#d8a4ff"], immigration: ["from-teal-700 to-cyan-800", "#0f766e", "#2dd4bf"], societe: ["from-pink-600 to-rose-700", "#be185d", "#f472b6"], institutions: ["from-indigo-600 to-blue-800", "#4338ca", "#a5b4fc"], culture: ["from-orange-700 to-rose-700", "#c2410c", "#fb923c"],
  climat: ["from-emerald-700 to-green-800", "#047857", "#34d399"], energie: ["from-orange-700 to-red-700", "#c2410c", "#fb923c"],
  defense: ["from-violet-700 to-purple-900", "#6d28d9", "#b79bff"], "union-europeenne": ["from-blue-600 to-blue-800", "#1d4ed8", "#7aa8ff"], "outre-mer": ["from-cyan-700 to-teal-800", "#0e7490", "#22d3ee"],
};
const DEFAUT: [string, string, string] = ["from-indigo-600 to-violet-800", "#4338ca", "#a5b4fc"];
export const fond = (slug: string) => (COULEURS[slug] ?? DEFAUT)[0];
/** À poser avec la classe `sujet` : tout ce qu'elle contient peut utiliser var(--sujet). */
export const teintes = (slug: string) => { const c = COULEURS[slug] ?? DEFAUT; return { "--sujet-clair": c[1], "--sujet-sombre": c[2] } as React.CSSProperties; };
