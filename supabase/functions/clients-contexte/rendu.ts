/** Nettoyage et mise en forme des fiches clients (voir index.ts). */
// deno-lint-ignore no-explicit-any
export type O = Record<string, any>;

export const net = (v: unknown, n: number) => String(v ?? "")
  .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[e-mail]")
  .replace(/(?<![\d/])(?:\+\d{1,3}|0)[ .\-()]*\d(?:[ .\-()]*\d){7,11}(?!\d)/g, "[numéro]")
  .replace(/((?:mots? de passe|mdp|password|passwd|code d['’]acc[èe]s|identifiants?|login)[^\S\n]*(?::|=|est\b)[^\S\n]*)[^\n]+/gi, "$1[masqué]")
  .trim().slice(0, n);
const liste = (v: unknown, k: number, n: number) => (Array.isArray(v) ? v : v ? [v] : []).map((x) => net(x, n)).filter(Boolean).slice(0, k);
export const jour = (v: unknown) => /^\d{4}-\d\d-\d\d/.test(String(v)) ? String(v).slice(0, 10) : "";
const RECAP = ["problemes", "solutions", "offre", "questions", "eviter", "savoir", "besoin", "dit"];
const LIENS: Record<string, string> = { site: "Son site", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", linkedin: "LinkedIn", youtube: "YouTube", google: "Fiche Google", reservation: "Réservation" };
const liens = (v: O) => Object.fromEntries(Object.keys(LIENS).map((k) => [k, /^https?:\/\/[^\s<>"]+$/.test(String(v?.[k] ?? "")) ? net(v[k], 300) : ""]).filter((z) => z[1]));
function recap(r: O | null | undefined) { return r && r.bref ? { id: Number(r.id) || 0, bref: net(r.bref, 260), suite: net(r.suite, 260), ...Object.fromEntries(RECAP.map((k) => [k, liste(r[k], 10, 260)])) } as O : null; }
export function nettoyer(f: O): O {
  return {
    nom: net(f.nom, 120), activite: net(f.activite, 200), type: net(f.type, 40), statut: net(f.statut, 60), etape: net(f.etape, 80), offre: net(f.offre, 200), site: net(f.site, 300), liens: liens(f.liens), responsable: net(f.responsable, 40), source: net(f.source, 60),
    besoin: net(f.besoin, 1500), prochaine: net(f.prochaine, 200), prochaine_le: jour(f.prochaine_le), brouillon: net(f.brouillon, 6000), recap: recap(f.recap),
    dates: (Array.isArray(f.dates) ? f.dates : []).slice(0, 40).map((d: O) => ({ le: jour(d.le), quoi: net(d.quoi, 200), fait: !!d.fait })).filter((d: O) => d.le),
    historique: (Array.isArray(f.historique) ? f.historique : []).slice(0, 40).map((h: O) => ({ le: jour(h.le), qui: net(h.qui, 40), texte: net(h.texte, 1200) })).filter((h: O) => h.texte),
    fichiers: (Array.isArray(f.fichiers) ? f.fichiers : []).slice(0, 60).map((x: O) => ({ le: jour(x.le), nom: net(x.nom, 150) })),
  };
}
// jsonb ne garde pas l'ordre des clés : on compare une forme triée.
export const forme = (v: unknown): string => Array.isArray(v) ? `[${v.map(forme).join()}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => k + ":" + forme((v as O)[k])).join()}}` : JSON.stringify(v ?? null);
/** Ce qui a changé d'utile à raconter, daté : c'est l'évolution du client. */
export function changements(a: O, b: O): string[] {
  const L: string[] = [], v = (x: string) => x || "rien";
  for (const [k, t] of [["statut", "Statut"], ["etape", "Étape"], ["offre", "Offre"], ["responsable", "Responsable"]]) if (a[k] !== b[k]) L.push(`${t} : ${v(a[k])} → ${v(b[k])}`);
  if ((a.prochaine !== b.prochaine || a.prochaine_le !== b.prochaine_le) && b.prochaine) L.push(`À faire : ${b.prochaine}${b.prochaine_le ? ` (${b.prochaine_le})` : ""}`);
  const da = new Map((a.dates ?? []).map((d: O) => [d.quoi + d.le, d.fait]));
  for (const d of b.dates) if (!da.has(d.quoi + d.le)) L.push(`Date ajoutée : ${d.quoi} (${d.le})`); else if (d.fait && !da.get(d.quoi + d.le)) L.push(`Fait : ${d.quoi}`);
  const fa = new Set((a.fichiers ?? []).map((x: O) => x.nom)); for (const x of b.fichiers) if (!fa.has(x.nom)) L.push(`Fichier ajouté : ${x.nom}`);
  if (a.brouillon !== b.brouillon) L.push("Notes d'Hippolyte modifiées");
  return L.slice(0, 12);
}
export const h = (iso: string) => new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const SERVICE: Record<string, string> = { instagram: "Instagram", site: "Site internet", seo: "Référencement" }, POST: Record<string, string> = { a_valider: "attend l'accord d'Hippolyte", client: "attend l'accord du client", a_corriger: "en correction", valide: "validé, à publier", publie: "publié" }, TACHE: Record<string, string> = { a_faire: "à faire", en_cours: "en cours", client: "attend le client", fait: "fait" };
/** Ce qu'on fait pour ce client et où on en est, service par service. */
function travail(t?: O): string {
  if (!t) return ""; const S = Object.keys(SERVICE).filter((k) => t.services?.[k]); if (!S.length) return "";
  const s = t.strategie ?? {}, l = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => net(typeof x === "string" ? x : `${x.nom ?? x.titre ?? ""} : ${x.quoi ?? x.detail ?? ""}`, 300)).join(" ; ");
  return `\n## Ce qu'on fait pour lui\n${S.map((k) => "- " + SERVICE[k]).join("\n")}\n${t.consignes ? `\nCe qu'Hippolyte veut : ${net(t.consignes, 2000)}\n` : ""}` + S.map((k) => {
    const T = t.taches.filter((x: O) => x.service === k), J = t.journal.filter((x: O) => x.service === k).slice(0, 10);
    return `\n### ${SERVICE[k]}\n` + (k === "instagram" ? [s.objectif && `- Objectif : ${net(s.objectif, 400)}`, l(s.piliers) && `- Sujets : ${l(s.piliers)}`, s.rythme && `- Rythme : ${Number(s.rythme)} par semaine`, `- Stratégie : ${({ vide: "pas commencée", a_faire: "en préparation", a_valider: "attend l'accord d'Hippolyte", valide: "validée" } as Record<string, string>)[t.strategie_etat]}`, ...t.posts.slice(0, 20).map((p: O) => `- Post du ${jour(p.prevu_le)} : ${net(p.titre, 120)} (${POST[p.etat]})${p.lien ? " " + p.lien : ""}`)].filter(Boolean).join("\n") : k === "site" ? [t.site?.url && `- Adresse : ${t.site.url}`, t.site?.domaine && `- Nom de domaine : ${net(t.site.domaine, 120)}`, t.site?.depot && `- Code : ${t.site.depot}`].filter(Boolean).join("\n") : "")
      + (T.length ? `\n${T.map((x: O) => `- [${x.etat === "fait" ? "x" : " "}] ${net(x.titre, 160)} (${TACHE[x.etat]})`).join("\n")}` : "") + (J.length ? `\n\nDernières avancées :\n${J.map((x: O) => `- ${h(x.le)}, ${net(x.qui, 40)} : ${net(x.quoi, 300).replace(/\n+/g, " ")}${x.lien ? " " + x.lien : ""}`).join("\n")}` : "") + "\n";
  }).join("");
}
export type Fiche = { id: string; nom: string; maj_le: string; etape: string; suite: string; bref: string; markdown: string };
export function rediger(x: O, chat: O[], depot?: { dispo: number; total: number }, t?: O): Fiche {
  const d = x.donnees, dernier = [...chat].reverse().find((m) => m.recap), r = dernier && dernier.id >= (d.recap?.id ?? 0) ? recap({ ...dernier.recap, id: dernier.id }) : d.recap;
  const maj = [x.maj_le, ...chat.slice(-1).map((m) => m.le)].map((t) => new Date(t).toISOString()).sort().pop()!, etape = d.etape || d.statut, suite = r?.suite || (d.prochaine ? d.prochaine + (d.prochaine_le ? ` (${d.prochaine_le})` : "") : "");
  const bloc = (t: string, l: string[]) => l?.length ? `\n## ${t}\n${l.map((y) => "- " + y.replace(/\n+/g, " ")).join("\n")}\n` : "", numero = (t: string, l: string[]) => l?.length ? `\n## ${t}\n${l.map((y, i) => `${i + 1}. ${y}`).join("\n")}\n` : "", texte = (t: string, v: string) => v ? `\n## ${t}\n${v.replace(/^#/gm, "\\#")}\n` : "";
  const faits = chat.filter((m) => m.etat === "ok" && m.texte), etude = [...faits].reverse().find((m) => m.role === "chatgpt" && m.texte.length > 1500), suiteChat = faits.filter((m) => !etude || m.id > etude.id).slice(-8);
  const md = `# ${d.nom}\n\n${r?.bref ? `**${r.bref}**\n\n` : ""}${[["Activité", d.activite], ["Statut", d.statut], ["Étape", d.etape], ["Offre", d.offre], ...(Object.keys(d.liens ?? {}).length ? Object.entries(LIENS).map(([k, t]) => [t, d.liens[k]]) : [["Site ou page", d.site]]), ["Responsable", d.responsable], ["Origine", d.source], ["À faire", d.prochaine && d.prochaine + (d.prochaine_le ? ` (${d.prochaine_le})` : "")], ["La suite", r?.suite], ["Photos et vidéos déposées par le client", depot?.total ? `${depot.total}, dont ${depot.dispo} pas encore utilisée(s)` : ""], ["Dernière mise à jour", h(maj)]].filter((l) => l[1]).map(([a, b]) => `- ${a} : ${b}`).join("\n")}\n`
    + bloc("Ce qu'il nous a dit", r?.dit) + numero("Ses problèmes", r?.problemes?.length ? r.problemes : r?.besoin) + numero("Nos solutions", r?.solutions) + bloc("Notre offre", r?.offre) + bloc("Questions à lui poser", r?.questions) + bloc("À éviter", r?.eviter) + bloc("À savoir", r?.savoir)
    + travail(t) + bloc("Dates", d.dates.map((y: O) => `${y.fait ? "[fait] " : ""}${y.le} : ${y.quoi}`)) + bloc("Évolution (la plus récente en premier)", x.evolution.slice(-40).reverse().map((e: O) => `${h(e.le)} : ${e.quoi}`))
    + texte("Notes d'Hippolyte", d.brouillon) + bloc("Historique", d.historique.map((y: O) => `${y.le}${y.qui ? `, ${y.qui}` : ""} : ${y.texte}`)) + bloc("Fichiers rangés dans DAEDALUS", d.fichiers.map((y: O) => `${y.nom}${y.le ? ` (${y.le})` : ""}`)) + texte("Besoin repéré au départ", d.besoin)
    + texte("Dernière étude de ChatGPT", etude ? net(etude.texte, 7000) : "") + (suiteChat.length ? `\n## Derniers échanges avec ChatGPT\n${suiteChat.map((m) => `**${m.role === "moi" ? "Hippolyte" : "ChatGPT"}** (${h(m.le)}) : ${net(m.texte, 900).replace(/^#/gm, "\\#")}`).join("\n\n")}\n` : "");
  return { id: x.id, nom: d.nom, maj_le: maj, etape, suite, bref: r?.bref ?? "", markdown: md };
}
