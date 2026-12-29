/**
 * Les ordres d'Hippolyte sur WhatsApp (29/12/2026) : « ordre : … », « claude, … », « annule ce changement ». Lecture SANS IA,
 * pour que l'ordre parte même quand l'IA gratuite est à sa limite. Une phrase libre passe par l'assistant (outil donner_ordre).
 * Le serveur exécute (~/lpcs/ordres/ordre.py) : Claude Sonnet sur un abonnement, contrôles et mise en ligne par script.
 */
export const AGENT_ORDRE = "serveur:ordre";
export const PROJETS: Record<string, string> = {
  site: "le site lapolitiquecestsimple.fr", backend: "les robots de LPCS", daedalus: "l'appli DAEDALUS", "daedalus-site": "le site vitrine DAEDALUS",
};
const plat = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’ʼ]/g, "'").toLowerCase();

/** Enregistre un ordre ; rend la phrase à répondre. */
// deno-lint-ignore no-explicit-any
export async function enregistrerOrdre(s: any, ordre: string, projet: string, action = "faire", image = ""): Promise<{ ok: boolean; message: string }> {
  const { data: file, error } = await s.from("qg_taches").select("id, consigne").eq("agent", AGENT_ORDRE).in("statut", ["a_faire", "en_cours"]);
  if (error) return { ok: false, message: "Je n'arrive pas à enregistrer ton ordre. Renvoie-le dans une minute stp." };
  if (file.some((t: { consigne: string }) => plat(t.consigne) === plat(ordre))) return { ok: true, message: "🛠️ C'est déjà en route, je te dis quand c'est fait." };
  const { error: e } = await s.from("qg_taches").insert({ agent: AGENT_ORDRE, consigne: ordre.slice(0, 3000), parametres: { projet, action, ...(image ? { image } : {}) }, donnee_par: "hippolyte" });
  if (e) return { ok: false, message: "Je n'arrive pas à enregistrer ton ordre. Renvoie-le dans une minute stp." };
  const avant = file.length ? ` ${file.length} autre${file.length > 1 ? "s" : ""} avant.` : "";
  return { ok: true, message: action === "annuler" ? `↩️ J'annule le dernier changement fait depuis WhatsApp.${avant}` : `🛠️ C'est parti, sur ${PROJETS[projet]}.${avant} Je t'écris quand c'est en ligne.` };
}

/** null = ce n'est pas un ordre explicite : l'assistant prend la suite. */
export function lireOrdre(brut: string): { ordre: string; projet: string; action: string } | null {
  const t = brut.trim(), p = plat(t);
  if (/^(?:annule[rz]?|enleve|retire|defais)\s+(?:moi )?(?:ce|le|ton|mon)(?: dernier)? (?:changement|ordre|modif(?:ication)?)\s*[.!]*$/.test(p)) return { ordre: "Annuler le dernier changement", projet: "site", action: "annuler" };
  const m = /^(?:ordre|claude(?: code)?)\s*[:,]\s*([\s\S]{6,})$/i.exec(t);
  if (!m) return null;
  const o = plat(m[1]);
  const projet = /daedalus/.test(o) ? (/vitrine|site/.test(o) ? "daedalus-site" : "daedalus") : /\brobots?\b|\bworkflow|\bcron\b/.test(o) ? "backend" : "site";
  return { ordre: m[1].trim(), projet, action: "faire" };
}
