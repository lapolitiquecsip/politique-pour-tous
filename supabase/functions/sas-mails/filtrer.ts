/** Retire d'un e-mail tout ce que le contrôle n'a pas confirmé. Sans dépendance : testable seul. */
export type V = "ok" | "faux" | "inverifiable";
export type Unite = { h: string; titre: string; url: string | null; segments: string[] };
export type Verdict = { h: string; titre: V; segments: V[] };
export const SUJET_NEUTRE = "Votre sélection politique";

const plat = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * - titre faux : toute l'information disparaît ;
 * - titre non confirmé : gardé seulement s'il a un lien vers sa source ;
 * - phrase : gardée seulement si elle est « ok ».
 * Une information sans verdict (panne du contrôle) garde son titre et son lien, jamais ses phrases.
 */
export function filtrer(html: string, sujet: string, unites: Unite[], verdicts: Map<string, Verdict>) {
  const parH = new Map(unites.map((u) => [u.h, u]));
  const refuses: string[] = [];
  let blocs = 0, gardes = 0, phrases = 0;
  let sortie = html.replace(/<!--b:([0-9a-f]+)-->([\s\S]*?)<!--\/b-->/g, (_, h: string, dedans: string) => {
    blocs++;
    const u = parH.get(h), v = verdicts.get(h);
    const titre = v?.titre ?? "inverifiable";
    if (!u || titre === "faux" || (titre !== "ok" && !u.url)) { if (u) refuses.push(u.titre); return ""; }
    gardes++;
    const reste = dedans.replace(/<!--t:(\d+)-->([\s\S]*?)<!--\/t-->/g, (_m, n: string, t: string) => {
      if (v?.segments?.[Number(n)] === "ok") return t;
      phrases++;
      return "";
    });
    return `<!--garde-->${reste}`;
  });
  // Une rubrique vidée de toutes ses informations disparaît avec son titre.
  const avant = new Map([...html.matchAll(/<!--r-->([\s\S]*?)<!--\/r-->/g)].map((m, i) => [i, /<!--b:/.test(m[1])]));
  let i = 0;
  sortie = sortie.replace(/<!--r-->([\s\S]*?)<!--\/r-->/g, (_, d: string) => (avant.get(i++) && !/<!--garde-->/.test(d) ? "" : d));
  // L'objet et l'aperçu reprennent souvent un titre : s'il est refusé, ils deviennent neutres.
  const cite = (t: string) => { const p = plat(t); return refuses.some((r) => { const d = plat(r).slice(0, 32); return d.length > 7 && p.includes(d); }); };
  const objet = cite(sujet) ? SUJET_NEUTRE : sujet;
  sortie = sortie.replace(/(<div style="display:none[^"]*">)([\s\S]*?)(<\/div>)/, (m, a, t, c) => (cite(t) ? `${a}${SUJET_NEUTRE}${c}` : m)).replace(/<title>([\s\S]*?)<\/title>/, (m, t) => (cite(t) ? `<title>${SUJET_NEUTRE}</title>` : m));
  return { html: sortie.replace(/<!--[\s\S]*?-->/g, ""), sujet: objet, bilan: { blocs, gardes, retires: blocs - gardes, phrases_retirees: phrases, sujet_neutre: objet !== sujet } };
}
