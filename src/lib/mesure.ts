"use client";

import { supabase } from "@/lib/supabase";

/**
 * Mesure d'audience du site, sans cookie et sans service tiers.
 *
 * Deux identifiants tirés au hasard, qui ne disent rien de la personne : un par
 * navigateur (« visiteur », gardé 13 mois au plus) et un par onglet (« session »).
 * Les événements vont dans la base du site par une fonction qui ne fait
 * qu'écrire ; seuls les administrateurs peuvent en lire les totaux. La CNIL
 * exempte de consentement ce type de mesure, anonyme et limitée à l'audience.
 *
 * LIENS DE SUIVI (02/12/2026) : « ?via=ig-bio » (liste dans lib/liens-suivi.ts) dit par quel lien
 * d'un réseau social la visite arrive. Le code accompagne la visite (onglet) ; les inscriptions et
 * paiements des 30 jours suivants lui sont attribués. Mesure d'audience du site seul, comme le reste.
 *
 * Le module porte aussi le PARRAINAGE : un lien « ?ref=CODE » est mémorisé 90
 * jours, puis le nouveau membre est rattaché à son parrain après son inscription.
 */

const CLE_VISITEUR = "lpcs.visiteur";
const CLE_SESSION = "lpcs.session";
const CLE_PARRAIN = "lpcs.parrain";
const CLE_VIA = "lpcs.via";            // sessionStorage : le lien de la visite en cours
const CLE_VIA_30J = "lpcs.via-30j";    // localStorage : le dernier lien suivi, 30 jours
const TRENTE_JOURS = 30 * 864e5;
const TREIZE_MOIS = 395 * 864e5;
const QUATRE_VINGT_DIX_JOURS = 90 * 864e5;

const hasard = () =>
  (crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, "");

function lire<T>(stockage: Storage | undefined, cle: string): T | null {
  try { const v = stockage?.getItem(cle); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
}
function ecrire(stockage: Storage | undefined, cle: string, valeur: unknown) {
  try { stockage?.setItem(cle, JSON.stringify(valeur)); } catch { /* navigation privée : tant pis */ }
}

function visiteur(): string {
  const v = lire<{ id: string; depuis: number }>(window.localStorage, CLE_VISITEUR);
  if (v && Date.now() - v.depuis < TREIZE_MOIS) return v.id;
  const neuf = { id: hasard(), depuis: Date.now() };
  ecrire(window.localStorage, CLE_VISITEUR, neuf);
  return neuf.id;
}

function session(): string {
  const s = lire<string>(window.sessionStorage, CLE_SESSION);
  if (s) return s;
  const neuve = hasard();
  ecrire(window.sessionStorage, CLE_SESSION, neuve);
  return neuve;
}

function appareil(): string {
  const ua = navigator.userAgent;
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) return "tablette";
  if (/Mobi|iPhone|Android/i.test(ua)) return "mobile";
  return "ordinateur";
}

/** Robots, navigateurs pilotés, pré-rendus : rien à compter. */
function estRobot(): boolean {
  return (navigator as Navigator & { webdriver?: boolean }).webdriver === true
    || /bot|crawl|spider|slurp|headless|lighthouse|preview/i.test(navigator.userAgent);
}

/** Domaine d'où vient la visite, s'il est extérieur au site. */
function provenance(): string {
  try {
    if (!document.referrer) return "";
    const h = new URL(document.referrer).hostname.replace(/^www\./, "");
    return h === window.location.hostname.replace(/^www\./, "") ? "" : h;
  } catch { return ""; }
}

/**
 * À l'arrivée : un « ?via=<code> » (ou des paramètres utm_*) est relevé puis retiré de la barre
 * d'adresse, pour qu'un visiteur qui partage la page ne fasse pas compter ses amis sur ce lien.
 */
export function capterVia() {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const p = url.searchParams;
  const utm = [p.get("utm_source"), p.get("utm_medium"), p.get("utm_content")].filter(Boolean).join("-");
  const code = (p.get("via") || utm || "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  if (!p.has("via") && !p.has("utm_source")) return;
  for (const k of ["via", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) p.delete(k);
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  if (code.length < 2) return;
  try { if (window.localStorage.getItem("lpcs.sans-mesure") === "1") return; } catch { /* rien */ }   // droit d'opposition
  ecrire(window.sessionStorage, CLE_VIA, code);
  ecrire(window.localStorage, CLE_VIA_30J, { code, depuis: Date.now() });
}

/** Le lien de la visite en cours ; pour une action, à défaut, le dernier lien suivi (30 jours). */
function via(kind: "vue" | "action"): string {
  if (typeof window === "undefined") return "";
  const visite = lire<string>(window.sessionStorage, CLE_VIA);
  if (visite || kind === "vue") return visite ?? "";
  const v = lire<{ code: string; depuis: number }>(window.localStorage, CLE_VIA_30J);
  return v && Date.now() - v.depuis < TRENTE_JOURS ? v.code : "";
}

/** Le code de parrainage en cours de validité, s'il y en a un. */
export function codeParrain(): string | null {
  if (typeof window === "undefined") return null;
  const p = lire<{ code: string; depuis: number }>(window.localStorage, CLE_PARRAIN);
  return p && Date.now() - p.depuis < QUATRE_VINGT_DIX_JOURS ? p.code : null;
}

let niveauConnu = "anonyme";
export function definirNiveau(niveau: string) { niveauConnu = niveau; }

/**
 * Navigateur INTERNE (15/12/2026, audit conversion) : un administrateur ou un accès offert s'y est connecté
 * au moins une fois. Toutes ses visites, même déconnectées, partent avec le niveau « interne » et sortent
 * des chiffres commerciaux (entonnoir de conversion). Retenu dans le navigateur, sans date limite.
 */
const CLE_INTERNE = "lpcs.interne";
export function marquerInterne() { try { window.localStorage.setItem(CLE_INTERNE, "1"); } catch { /* rien */ } }
function estInterne() { try { return window.localStorage.getItem(CLE_INTERNE) === "1"; } catch { return false; } }

async function envoyer(kind: "vue" | "action", name: string | null, path: string) {
  if (typeof window === "undefined" || estRobot()) return;
  if (/^(localhost|127\.)/.test(window.location.hostname)) return;   // pas les essais en local
  try { if (window.localStorage.getItem("lpcs.sans-mesure") === "1") return; } catch { /* rien */ }   // droit d'opposition
  try {
    const base = {
      p_kind: kind, p_name: name, p_path: path, p_referrer: kind === "vue" ? provenance() : "",
      p_visiteur: visiteur(), p_session: session(), p_device: appareil(),
      p_ref: codeParrain() ?? "", p_niveau: estInterne() ? "interne" : niveauConnu,
    };
    const code = via(kind);
    const { error } = await supabase.rpc("enregistrer_evenement", code ? { ...base, p_via: code } : base);
    // Base pas encore à jour (fonction sans p_via) : l'événement est compté quand même, sans le lien.
    if (error && code) await supabase.rpc("enregistrer_evenement", base);
  } catch { /* la mesure ne doit jamais gêner la navigation */ }
}

/**
 * Robots qui se font passer pour un navigateur (28/12/2026 : ~1 200 fausses visites en trois jours, toutes sur ordinateur,
 * sans provenance, une seule page, par rafales). Une première page dans ces conditions n'est comptée qu'au premier geste
 * (souris, défilement, clavier, toucher). Un lecteur en fait un en quelques secondes ; un robot, jamais.
 */
let humain = false;
const enAttente: string[] = [];
const GESTES = ["pointermove", "pointerdown", "wheel", "keydown", "touchstart"] as const;
function geste() {
  humain = true;
  for (const g of GESTES) window.removeEventListener(g, geste);
  void enAttente.splice(0).reduce((p, x) => p.then(() => envoyer("vue", null, x)), Promise.resolve());
}
export function mesurerVue(path: string) {
  if (typeof window === "undefined") return;
  if (humain || appareil() !== "ordinateur" || provenance() || lire<string>(window.sessionStorage, CLE_VIA)) { void envoyer("vue", null, path); return; }
  if (!enAttente.length) for (const g of GESTES) window.addEventListener(g, geste, { passive: true });
  enAttente.push(path);
}

/** Une action qui compte : inscription, clic vers le paiement, partage…
 *  Renvoie la promesse de l'envoi : avant de quitter le site (Stripe), passer par
 *  `mesurerPuisPartir`, sinon la navigation coupe la requête et l'action n'est jamais comptée. */
export function mesurerAction(nom: string, path?: string): Promise<void> {
  return envoyer("action", nom, path ?? (typeof window !== "undefined" ? window.location.pathname : "/"));
}

/** Compte l'action puis quitte la page : 800 ms d'attente au plus, le visiteur passe avant la mesure. */
export async function mesurerPuisPartir(nom: string, url: string) {
  await Promise.race([mesurerAction(nom), new Promise(r => setTimeout(r, 800))]);
  window.location.href = url;
}

/**
 * À l'arrivée sur le site : un « ?ref=CODE » dans l'adresse est relevé, puis retiré
 * de la barre d'adresse (s'il est accepté, le dernier lien suivi l'emporte), pour qu'un
 * membre qui partage la page ne propage pas le code de quelqu'un d'autre.
 */
export function capterParrainage(): string | null {
  if (typeof window === "undefined") return null;
  const url = new URL(window.location.href);
  const code = (url.searchParams.get("ref") || "").trim().toUpperCase();
  if (!/^[A-Z0-9-]{3,40}$/.test(code)) return null;
  url.searchParams.delete("ref");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  // Rien n'est écrit dans le navigateur à ce stade : un traceur de parrainage n'est pas
  // de ceux que la CNIL exempte de consentement. Le code est rendu à l'appelant, qui
  // demande l'accord du visiteur (BandeauParrainage) avant de le mémoriser.
  return code;
}

/** Le visiteur accepte que son arrivée par un lien de parrainage soit retenue 90 jours. */
export function accepterParrainage(code: string) {
  if (typeof window === "undefined") return;
  ecrire(window.localStorage, CLE_PARRAIN, { code, depuis: Date.now() });
  mesurerAction("arrivee_parrainage");
}

/**
 * Après connexion : rattache le compte à son parrain, une fois. Le serveur refuse
 * seul ce qui ne doit pas passer (code inconnu, soi-même, compte de plus de 30
 * jours, déjà rattaché) ; dans ces cas aussi, inutile de redemander.
 */
export async function rattacherParrainSiBesoin() {
  // Le code mémorisé ici, sinon celui enregistré dans le compte à l'inscription.
  let code = codeParrain();
  if (!code) {
    const { data } = await supabase.auth.getSession();
    const meta = data.session?.user?.user_metadata?.parrain;
    const neuf = data.session?.user?.created_at && Date.now() - new Date(data.session.user.created_at).getTime() < 30 * 864e5;
    if (typeof meta === "string" && neuf) code = meta;
  }
  if (!code) return;
  // Pas de compte connecté : on garde le code pour après l'inscription. (Le
  // supprimer ici faisait perdre le filleul avant même qu'il crée son compte.)
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return;
  const { data, error } = await supabase.rpc("rattacher_parrain", { p_code: code });
  if (error || data === "non_connecte") return;   // on retentera à la prochaine connexion
  if (data === "ok") mesurerAction("parrainage_rattache");
  try { window.localStorage.removeItem(CLE_PARRAIN); } catch { /* rien */ }
}
