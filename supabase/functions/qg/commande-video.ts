/**
 * « Je veux aujourd'hui une vidéo sur … » (28/12/2026, demande d'Hippolyte). Lecture SANS IA de sa phrase, pour que la
 * commande parte même quand l'IA gratuite du co-CEO est à sa limite. Le serveur fabrique (~/lpcs/videos-choc).
 */
export type Commande = { genre: "sujet"; sujet: string } | { genre: "numero"; n: number } | { genre: "annuler" } | { genre: "vide" };

// Apostrophes droites et espaces simples ; la longueur ne change pas après cette étape, on peut donc couper l'original.
const propre = (t: string) => t.normalize("NFC").replace(/[’ʼ]/g, "'").replace(/[\s\u00a0\u202f]+/g, " ").trim();
const plat = (t: string) => [...t].map((c) => c.normalize("NFD").replace(/[\u0300-\u036f]/g, "") || c).join("").toLowerCase();

const POLI = "(?:(?:salut|bonjour|hello|coucou|yo|ok|oui|bon|alors|stp|svp|et|go)[ ,!.]*)*";
const VEUX = "(?:(?:je|j') ?(?:veux|voudrais|voudrai|aimerais|aimerai|souhaite|souhaiterais)(?: bien)?(?: que tu(?: me)? (?:fasses|prepares|crees))?|(?:tu )?(?:peux|pourrais)[- ]tu(?: me)? (?:faire|preparer|creer)|tu peux(?: me)? (?:faire|preparer|creer)|(?:fais|fait|prepare|cree|lance|genere)(?:[- ]moi)?)";
const QUAND = "(?:[ ,]*(?:pour )?(?:aujourd'?hui|ajd|auj|ce matin|ce soir|cet aprem|cet apres-midi|maintenant|mtn|vite|stp|svp))*";
const DEMANDE = new RegExp(`^${POLI}${VEUX}${QUAND}[ ,]*(?:une|la|un|ma)?(?: nouvelle| petite)? ?(?:video|reel|tiktok)\\b${QUAND}`);
const COURTE = new RegExp(`^${POLI}(?:une |nouvelle )?(?:video|idee)\\b${QUAND}`);

export function lireCommande(brut: string): Commande | null {
  const t = propre(brut), p = plat(t);
  if (/^(?:stop|annule[rz]?|arrete[rz]?)\b.{0,12}\bvideo\b/.test(p)) return { genre: "annuler" };
  const m = DEMANDE.exec(p) ?? COURTE.exec(p);
  if (!m) return null;
  const reste = p.slice(m[0].length);
  const num = /^[ :,]*(?:sur |de |avec )?(?:l'|la |le )?(?:idee |sujet |numero |n ?[°o] ?)*(\d{1,2})[ .!]*(?:stp|svp|merci)?[ .!]*$/.exec(reste);
  if (num) return { genre: "numero", n: Number(num[1]) };
  const lien = /^[ :,-]*(?:qui (?:parle|explique|traite)(?: de| du| des)?|(?:qui parle )?a propos (?:de|du|des)|au sujet (?:de|du|des)|sur le (?:sujet|theme)(?: de| du| des)?|sur|pour expliquer|:)[ :]+/.exec(reste);
  if (!lien) return DEMANDE.test(p) && /^[ .!]*$/.test(reste) ? { genre: "vide" } : null;
  const sujet = t.slice(m[0].length + lien[0].length).replace(new RegExp("[ ,.!]*(?:stp|svp|merci)?[ ,.!]*$", "i"), "").trim();
  return sujet.length < 3 ? { genre: "vide" } : { genre: "sujet", sujet: sujet.slice(0, 600) };
}

export const AGENT_VIDEO = "serveur:video-choc";
/** Durée mesurée le 28/12/2026, de la demande à l'envoi. */
const DELAI = "environ 1 h 30";
type Idee = { n: number; sujet: string; depart?: string };
const jourParis = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });

/** Exécute la commande et rend la réponse à écrire ; null = ce n'était pas une commande de vidéo. */
// deno-lint-ignore no-explicit-any
export async function commanderVideo(s: any, brut: string, lireEtat: (cle: string) => Promise<any>): Promise<string | null> {
  const c = lireCommande(brut);
  if (!c) return null;
  const { data: enFile, error } = await s.from("qg_taches").select("id, parametres, statut").eq("agent", AGENT_VIDEO).in("statut", ["a_faire", "en_cours"]).order("cree_le");
  if (error) return "Je n'arrive pas à lire la liste des vidéos en cours. Renvoie ton message dans une minute stp.";
  if (c.genre === "annuler") {
    if (!enFile.length) return "Aucune vidéo demandée n'est en cours : rien à annuler.";
    const { error: e } = await s.from("qg_taches").update({ statut: "annulee", resultat: "annulée par Hippolyte sur WhatsApp", maj_le: new Date().toISOString() }).in("id", enFile.map((t: { id: string }) => t.id));
    return e ? "Je n'ai pas réussi à annuler, réessaie stp." : `🛑 Annulé : ${enFile.map((t: any) => `« ${t.parametres?.sujet} »`).join(", ")}.`;
  }
  if (c.genre === "vide") return "🎬 Une vidéo sur quoi ? Écris par exemple « je veux une vidéo sur la carte de séjour à 700 € », ou *vidéo 3* pour une idée de la liste du matin.";
  let sujet = "", depart = "";
  if (c.genre === "numero") {
    const l = await lireEtat("idees_du_matin");
    const idees: Idee[] = l?.jour === jourParis() ? l.idees ?? [] : [];
    const i = idees.find((x) => x.n === c.n);
    if (!i) return idees.length ? `La liste de ce matin va de 1 à ${idees.length} : il n'y a pas d'idée ${c.n}.` : "Je n'ai pas de liste d'idées pour aujourd'hui. Écris-moi directement le sujet : « je veux une vidéo sur… ».";
    sujet = i.sujet; depart = i.depart ?? "";
  } else sujet = c.sujet;
  // Le même message reçu deux fois ne lance qu'une vidéo.
  if (enFile.some((t: any) => plat(String(t.parametres?.sujet ?? "")) === plat(sujet))) return `🎬 C'est déjà en route : « ${sujet} ». Je te l'envoie dès qu'elle est prête.`;
  const { error: e } = await s.from("qg_taches").insert({ agent: AGENT_VIDEO, consigne: `Vidéo : ${sujet}`.slice(0, 1000), parametres: { sujet, depart }, donnee_par: "hippolyte" });
  if (e) return "Je n'ai pas réussi à lancer la vidéo. Renvoie ton message dans une minute stp.";
  return [
    `🎬 C'est parti : « ${sujet} ».`,
    enFile.length ? `${enFile.length === 1 ? "Une vidéo passe" : `${enFile.length} vidéos passent`} avant elle.` : "Je vérifie les faits, je cherche les vraies prises de parole, puis je monte.",
    `Compte ${DELAI}. Laisse ton PC allumé : c'est lui qui va chercher les extraits.`,
    "Pour arrêter : *annule la vidéo*.",
  ].join("\n");
}
