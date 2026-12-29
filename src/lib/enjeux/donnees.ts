import { supabase } from "@/lib/supabase";
import type { CandidatQuiz, DonneesQuiz, QuestionQuiz } from "@/lib/quiz";
import type { LegislativeListItem } from "@/lib/legislative";
import { COLONNES, type Chiffre } from "./chiffres";
import type { Domaine } from "./domaines";
import type { ArgumentsDebat, DossierSujet, QuestionSujet } from "./dossier";

/**
 * Lectures faites À LA CONSTRUCTION du site (une seule fois par processus : la promesse est gardée). Tout arrive donc
 * dans le HTML : affichage immédiat sur téléphone, lisible sans JavaScript et par les moteurs de recherche.
 */
const garder = <T,>(f: () => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= f().catch((e) => { p = null; throw e; })); };

export const lireChiffres = garder(async () => {
  const { data, error } = await supabase.from("indicators").select(COLONNES);
  if (error) throw error;
  return new Map((data as unknown as Chiffre[]).map((c) => [c.code, c]));
});
export const lireQuiz = garder(async () => {
  const { data, error } = await supabase.rpc("quiz_public");
  if (error) throw error;
  return data as DonneesQuiz;
});

export type Proposition = { theme: string; texte: string; url: string | null };
export type ParCandidat = { id: string; slug: string; nom: string; parti: string | null; photo: string | null; total: number; extraits: Proposition[] };
const lirePropositions = garder(async () => {
  const { data: C, error } = await supabase.from("presidential_candidates").select("id, slug, full_name, party, photo_url").eq("status", "declared");
  if (error) throw error;
  const P: { candidate_id: string; theme: string | null; subsection: string | null; text: string; source_url: string | null }[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error: e } = await supabase.from("candidate_proposals").select("candidate_id, theme, subsection, text, source_url").order("id").range(de, de + 999);
    if (e) throw e;
    P.push(...(data as typeof P)); if (!data || data.length < 1000) break;
  }
  return { C: C ?? [], P };
});
export async function propositionsDe(d: Domaine): Promise<ParCandidat[]> {
  const { C, P } = await lirePropositions();
  return C.map((c) => {
    // D'abord les mesures rangées dans ce thème par le programme lui-même, puis celles qui en parlent.
    const m = P.filter((p) => p.candidate_id === c.id).map((p) => ({ p, r: d.propositions.test(`${p.theme} ${p.subsection ?? ""}`) ? 2 : d.propositions.test(p.text) ? 1 : 0 })).filter((x) => x.r).sort((a, b) => b.r - a.r);
    return { id: c.id, slug: c.slug, nom: c.full_name, parti: c.party, photo: c.photo_url, total: m.length,
      extraits: m.slice(0, 6).map(({ p }) => ({ theme: p.theme ?? "", texte: p.text.length > 420 ? `${p.text.slice(0, 400).replace(/\s+\S*$/, "")} (suite dans son programme)` : p.text, url: p.source_url })) };
  }).filter((c) => c.total).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

const lireLois = garder(async () => {
  const lire = async (categorie: string) => {
    const { data, error } = await supabase.rpc("public_promulgated_laws", { p_category: categorie, p_search: null, p_cursor_date: null, p_cursor_id: null, p_limit: 60 });
    if (error) throw error; return data as LegislativeListItem[];
  };
  const CATS = ["economy_finance", "social_labour", "health", "education_culture", "environment_agriculture", "justice_security", "institutions", "defence_international", "territories_housing", "other"];
  const L = (await Promise.all(CATS.map(lire))).flat();
  for (let i = 0; i < L.length; i += 150) {
    const { data } = await supabase.from("dossier_display_title").select("dossier_id, display_title").in("dossier_id", L.slice(i, i + 150).map((x) => x.id));
    const T = new Map((data ?? []).map((t: { dossier_id: string; display_title: string }) => [t.dossier_id, t.display_title]));
    for (const l of L.slice(i, i + 150)) l.display_title = T.get(l.id) ?? null;
  }
  return L.sort((a, b) => String(b.promulgated_at).localeCompare(String(a.promulgated_at)));
});
export type LoiCourte = { id: string; titre: string; date: string | null };
export async function loisDe(d: Domaine, n = 6): Promise<LoiCourte[]> {
  return (await lireLois()).filter((l) => d.lois.categories.includes(l.category) && d.lois.mots.test(`${l.display_title ?? ""} ${l.title}`))
    .slice(0, n).map((l) => ({ id: l.id, titre: l.display_title || l.title, date: l.promulgated_at ?? null }));
}

export type Debat = { questions: QuestionQuiz[]; candidats: CandidatQuiz[] };
export async function debatDe(d: Domaine): Promise<Debat> {
  const z = await lireQuiz(), nums = new Set(d.questions);
  const questions = d.questions.map((n) => z.questions.find((q) => q.num === n)).filter((q): q is QuestionQuiz => !!q);
  return { questions, candidats: z.candidats.map((c) => ({ ...c, positions: c.positions.filter((p) => nums.has(p.q)) })).filter((c) => c.positions.length) };
}

/** Espaces insécables avant « ? : ; ! » et les unités : jamais un signe seul en début de ligne. */
const typo = <T,>(x: T): T => (typeof x === "string" ? (/^https?:/.test(x) ? x : x.replace(/ (?=[?!:;»%€])/g, "\u00a0").replace(/« /g, "«\u00a0").replace(/(\d) (?=\d{3}(?!\d)|milliard|million|euro)/g, "$1\u00a0")) : Array.isArray(x) ? x.map(typo) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typo(v)])) : x) as T;
const lireDossiers = garder(async () => {
  const { data, error } = await supabase.from("enjeux_dossiers").select("slug, contenu, maj_le");
  if (error) throw error;
  return new Map((data as { slug: string; contenu: DossierSujet; maj_le: string }[]).map((x) => [x.slug, { ...x, contenu: typo(x.contenu) }]));
});
export async function dossierDe(d: Domaine): Promise<{ dossier: DossierSujet | null; maj: string | null; args: Record<number, ArgumentsDebat> }> {
  const M = await lireDossiers(), args: Record<number, ArgumentsDebat> = {};
  for (const { contenu: c } of M.values()) for (const a of c.arguments ?? []) if (d.questions.includes(a.num)) {
    const plein = (L: typeof a.pour) => L.map((x) => ({ qui: x.qui, texte: x.texte, ...c.sources[x.s] }));
    args[a.num] = { pour: plein(a.pour), contre: plein(a.contre) };
  }
  const x = M.get(d.slug);
  return { dossier: x?.contenu ?? null, maj: x?.maj_le ?? null, args };
}
/** Toutes les questions expliquées, pour la recherche du sommaire. */
export async function toutesLesQuestions(): Promise<QuestionSujet[]> {
  return [...(await lireDossiers())].flatMap(([slug, x]) => x.contenu.questions.map((q, i) => ({ slug, i, q: q.q })));
}
