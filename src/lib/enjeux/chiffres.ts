import { OBJECTIFS } from "./domaines";

export type Point = { period: string; value: number };
export type Chiffre = {
  code: string; label: string; quoi: string | null; sub: string | null; value: number; unit: string | null; period: string; period_label: string | null;
  history: Point[] | null; ue: { periode: string; valeur: number | null; histoire: Point[]; pays: { g: string; v: number }[]; rang: number | null; sur: number | null } | null;
  source: string; source_url: string | null; published_at: string | null; better_when: "up" | "down" | null;
};
export const COLONNES = "code, label, quoi, sub, value, unit, period, period_label, history, ue, source, source_url, published_at, better_when";

/** Position dans le temps, en années : « 2026-Q3 », « 2026-S1 », « 2026-10 » et « 2026 » sur le même axe. */
export function annee(p: string): number {
  const m = String(p).match(/^(\d{4})(?:-(?:([QT])([1-4])|S([12])|(\d{2})))?/);
  if (!m) return NaN;
  return +m[1] + (m[3] ? (+m[3] - 1) / 4 : m[4] ? (+m[4] - 1) / 2 : m[5] ? (+m[5] - 1) / 12 : 0);
}
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export function periode(p: string): string {
  const m = String(p).match(/^(\d{4})(?:-(?:[QT]([1-4])|S([12])|(\d{2})(?:-\d{2})?))?$/);
  if (!m) return String(p);
  return m[2] ? `T${m[2]} ${m[1]}` : m[3] ? `${m[3] === "1" ? "1er" : "2e"} sem. ${m[1]}` : m[4] ? `${MOIS[+m[4] - 1]} ${m[1]}` : m[1];
}
export const nombre = (v: number, max = 2) => v.toLocaleString("fr-FR", { maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : max }).replace("-", "−");
/** « 367 » + « Mt CO₂e » ; les grands nombres de personnes en millions, plus faciles à retenir. */
export function valeur(c: { unit: string | null }, v: number): { n: string; u: string } {
  const u = c.unit ?? "";
  if (Math.abs(v) >= 1e6) return { n: nombre(v / 1e6), u: `millions ${/^[aeiouyéèêh]/i.test(u) ? "d'" : "de "}${u}`.trim() };
  return { n: nombre(v), u };
}
export const enTexte = (c: { unit: string | null }, v: number) => { const x = valeur(c, v); return x.u ? `${x.n}${/^[%€]/.test(x.u) ? "\u00a0" : " "}${x.u}` : x.n; };
const courte = (c: Chiffre, v: number) => { const u = c.unit ?? ""; return /^%/.test(u) ? `${nombre(v)}\u00a0%` : /^€|^Md€|^t |^Mt|^ans$/.test(u) ? `${nombre(v)} ${u.replace(/ \(.*/, "")}` : Math.abs(v) >= 1e6 ? `${nombre(v / 1e6)} millions` : nombre(v); };

/** L'historique, terminé par la valeur affichée (certaines sources la donnent à part : « 12 mois à fin octobre »). */
export function serieComplete(c: Chiffre): Point[] {
  const h = (c.history ?? []).filter((p) => Number.isFinite(annee(p.period))), d = h[h.length - 1];
  return d && annee(c.period) > annee(d.period) ? [...h, { period: c.period, value: c.value }] : h;
}

export type Evolution = { texte: string; sens: "hausse" | "baisse" | "stable"; ton: "bon" | "mauvais" | "neutre" };
/**
 * L'évolution, dite en une phrase calculée : jamais écrite à la main, jamais par une IA.
 * Point de départ : environ dix ans plus tôt (ou le plus ancien), au même trimestre ou semestre quand il existe.
 */
export function evolution(c: Chiffre, depuisLeDebut = false): Evolution | null {
  const h = serieComplete(c); if (h.length < 2) return null;
  const der = h[h.length - 1], t = annee(der.period), frac = t % 1;
  const avant = h.slice(0, -1).filter((p) => Math.abs((annee(p.period) % 1) - frac) < 0.01);
  const pool = avant.length ? avant : h.slice(0, -1);
  const cible = depuisLeDebut ? -Infinity : t - 10;
  const dep = pool.reduce((a, b) => (Math.abs(annee(b.period) - (depuisLeDebut ? 0 : cible)) < Math.abs(annee(a.period) - (depuisLeDebut ? 0 : cible)) ? b : a));
  const quand = periode(dep.period), ecart = der.value - dep.value, u = c.unit ?? "";
  const ton = (s: "hausse" | "baisse"): Evolution["ton"] => !c.better_when ? "neutre" : (c.better_when === "up") === (s === "hausse") ? "bon" : "mauvais";
  // Taux de variation (inflation, croissance) : l'écart entre deux variations n'a pas de sens pour le lecteur.
  if (/sur un an/.test(u) || c.code === "eco_croissance" || c.code === "eco_inflation") return { texte: `contre ${courte(c, dep.value)} en ${quand}`, sens: "stable", ton: "neutre" };
  const points = /^%|^sur 100|^pour 100 dans|^\(2020/.test(u);
  const rel = dep.value ? (ecart / Math.abs(dep.value)) * 100 : 0;
  if (points ? Math.abs(ecart) < 0.15 : Math.abs(rel) < 1) return { texte: `stable depuis ${quand}`, sens: "stable", ton: "neutre" };
  const sens = ecart > 0 ? "hausse" : "baisse";
  const combien = points ? `${nombre(Math.abs(ecart), 1)} point${Math.abs(ecart) >= 2 ? "s" : ""}` : Math.abs(rel) >= 200 ? null : `${nombre(Math.abs(rel), Math.abs(rel) < 10 ? 1 : 0)} %`;
  return { texte: combien ? `en ${sens} de ${combien} depuis ${quand} (${courte(c, dep.value)})` : `contre ${courte(c, dep.value)} en ${quand}`, sens, ton: ton(sens) };
}

const AN = "Union européenne";
export function face(c: Chiffre): string | null {
  const u = c.ue; if (!u) return null;
  const fr = u.pays.find((p) => p.g === "FR")?.v ?? c.value;
  const bouts: string[] = [];
  if (u.valeur != null) {
    const e = fr - u.valeur, proche = Math.abs(e) < Math.max(Math.abs(u.valeur) * 0.02, 0.05);
    bouts.push(proche ? `Au niveau de la moyenne de l'${AN} (${courte(c, u.valeur)})` : `${e > 0 ? "Plus" : "Moins"} que la moyenne de l'${AN} (${courte(c, u.valeur)})`);
  }
  if (u.rang && u.sur) bouts.push(`${u.rang === 1 ? "Chiffre le plus élevé" : u.rang === u.sur ? "Chiffre le plus bas" : `${u.rang}e chiffre le plus élevé`} sur ${u.sur} pays${u.periode !== c.period ? ` en ${periode(u.periode)}` : ""}`);
  return bouts.length ? bouts.join(". ") + "." : null;
}
export function objectif(c: Chiffre): { valeur: number; texte: string; url: string } | null {
  const o = OBJECTIFS[c.code]; if (!o) return null;
  if (!o.base) return o;
  const b = c.history?.find((p) => p.period === o.base); return b ? { ...o, valeur: b.value * o.valeur } : null;
}
export const PAYS: Record<string, string> = { AT: "Autriche", BE: "Belgique", BG: "Bulgarie", CY: "Chypre", CZ: "Tchéquie", DE: "Allemagne", DK: "Danemark", EE: "Estonie", EL: "Grèce", ES: "Espagne", FI: "Finlande", FR: "France", HR: "Croatie", HU: "Hongrie", IE: "Irlande", IT: "Italie", LT: "Lituanie", LU: "Luxembourg", LV: "Lettonie", MT: "Malte", NL: "Pays-Bas", PL: "Pologne", PT: "Portugal", RO: "Roumanie", SE: "Suède", SI: "Slovénie", SK: "Slovaquie" };
