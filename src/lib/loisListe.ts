import type { LegislativeCategory, LegislativeListItem } from "@/lib/legislative";

/** Une loi publiée au Journal officiel, réduite à ce qu'affiche la liste de /lois (29/12/2026). */
export type LoiListe = { id: string; titre: string; bref: string; categorie: LegislativeCategory; date: string; jorf: string };

/** Les premières phrases du résumé public, sans titres ni mise en forme. Jamais coupé au milieu d'une phrase. */
export function enBref(resume?: string | null, max = 230): string {
  const net = String(resume ?? "").replace(/^\s*(\*\*|#+\s*)?\s*En bref\s*(\*\*)?\s*:?\s*/i, "").split(/\n\s*(?:\*\*|#)/)[0]
    .replace(/\*\*/g, "").replace(/^[-•]\s*/gm, "").replace(/\s+/g, " ").trim();
  const phrases = net.match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? (net ? [net] : []);
  let out = phrases[0]?.trim() ?? "";
  for (const p of phrases.slice(1)) { if (out.length + p.length > max) break; out += ` ${p.trim()}`; }
  return out;
}

export const enLoiListe = (l: LegislativeListItem): LoiListe => ({
  id: l.id, titre: l.display_title || l.title, bref: enBref(l.summary), categorie: l.category, date: String(l.promulgated_at ?? ""), jorf: l.jorf_id ?? "",
});

/** Toutes les lois publiées, lues par pages de 100 (plafond de la base). */
export async function toutesLesLois(lire: (f: { limit: number; cursorDate?: string; cursorId?: string }) => Promise<LegislativeListItem[]>): Promise<LoiListe[]> {
  const L: LoiListe[] = [];
  for (let i = 0; i < 10; i++) {
    const d = L.at(-1), r = await lire({ limit: 100, cursorDate: d?.date, cursorId: d?.jorf });
    L.push(...r.map(enLoiListe));
    if (r.length < 100) break;
  }
  return [...new Map(L.map((l) => [l.id, l])).values()];
}

export const sansAccent = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const jour = (d?: string | null) => { const m = String(d ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3] === 1 ? "1er" : +m[3]} ${MOIS[+m[2] - 1]} ${m[1]}` : ""; };
export const mois = (d?: string | null) => { const m = String(d ?? "").match(/^(\d{4})-(\d{2})/); return m ? `${MOIS[+m[2] - 1].replace(/^./, (c) => c.toUpperCase())} ${m[1]}` : ""; };

/** Le sujet « vrais chiffres » le plus proche de chaque domaine de loi. */
export const CHIFFRES_DU_DOMAINE: Partial<Record<LegislativeCategory, { slug: string; nom: string }>> = {
  economy_finance: { slug: "finances-publiques", nom: "Impôts et dette" }, social_labour: { slug: "emploi", nom: "Travail et emploi" }, health: { slug: "sante", nom: "Santé" },
  education_culture: { slug: "education", nom: "Éducation" }, environment_agriculture: { slug: "climat", nom: "Climat et environnement" }, justice_security: { slug: "securite", nom: "Sécurité" },
  institutions: { slug: "institutions", nom: "Démocratie et institutions" }, defence_international: { slug: "defense", nom: "Défense" }, territories_housing: { slug: "logement", nom: "Logement" },
};
