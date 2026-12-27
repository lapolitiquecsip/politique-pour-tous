import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { converser, reflechir, type Ctx } from "./cerveau.ts";

/**
 * Le co-CEO (24/11/2026) — passerelle entre les agents et le WhatsApp d'Hippolyte.
 *
 * Les agents déposent leurs demandes dans `qg_demandes` (migration 2026112402). Cette fonction :
 *  - les envoie sur WhatsApp : d'abord tout le contenu (chaque slide, la story, les photos proposées),
 *    puis un message avec trois boutons (Valider · Refuser · Modifier) qui dit ce que fait chacun ;
 *  - reçoit la réponse (webhook Meta) et écrit la décision dans la base — l'agent n'agit qu'après ;
 *  - après « Modifier », prend le message suivant d'Hippolyte comme consigne pour l'agent ;
 *  - envoie chaque soir le récap de la journée.
 *
 * WhatsApp n'autorise un message libre (et donc des boutons) que dans les 24 h qui suivent le
 * dernier message d'Hippolyte. Au-delà, il faut un modèle approuvé par Meta : `qg_demande`
 * (créé par ?action=creer_modeles). Une réponse d'Hippolyte rouvre la fenêtre.
 *
 * Appels :
 *   GET  (Meta)                       vérification du webhook (hub.challenge)
 *   POST (Meta, signé)                messages entrants
 *   POST ?action=passage  (x-qg-token) envoi des demandes en attente + récap du soir (pg_cron, chaque minute)
 *   POST ?action=test     (x-qg-token) premier contact : modèle « hello_world » de Meta, puis un message d'essai
 *   POST ?action=creer_modeles (x-qg-token) dépose les modèles qg_demande et qg_message chez Meta
 *
 * Secrets (supabase secrets set) : WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_WABA_ID,
 *   WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN, QG_WHATSAPP_NUMERO (le numéro d'Hippolyte, chiffres
 *   seuls, indicatif compris : 33612345678), QG_TOKEN ; facultatifs : WHATSAPP_API_VERSION (v23.0),
 *   QG_HEURE_RECAP (21), QG_URL (adresse de l'application QG).
 *
 * Déploiement : supabase functions deploy qg --no-verify-jwt (Meta n'envoie pas de jeton Supabase).
 */

const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const VERSION = env("WHATSAPP_API_VERSION", "v23.0");
const GRAPH = `https://graph.facebook.com/${VERSION}`;
const NUMERO = env("QG_WHATSAPP_NUMERO").replace(/\D/g, "");
const QG_URL = env("QG_URL");

const EQUIPES: Record<string, string> = {
  direction: "Direction", marketing: "Marketing", prospection: "Prospection",
  developpement: "Développement", production: "Production du site",
};
const RISQUE: Record<string, string> = { faible: "risque faible", normal: "", eleve: "⚠️ risque élevé" };

type Demande = {
  id: string; societe: string; equipe: string; agent: string; action: string; titre: string; resume: string | null;
  apercu: Record<string, unknown>; risque: string; cout_estime: number | null; urgence: boolean; statut: string;
};

function db(): SupabaseClient {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
}

/* ─────────────────────────────── WhatsApp ─────────────────────────────── */

async function graph(chemin: string, corps: unknown): Promise<{ ok: boolean; json: any }> {
  const r = await fetch(`${GRAPH}/${chemin}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify(corps),
  });
  return { ok: r.ok, json: await r.json().catch(() => ({})) };
}
const envoyer = (message: Record<string, unknown>) =>
  graph(`${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`, { messaging_product: "whatsapp", recipient_type: "individual", to: NUMERO, ...message });
const texte = (corps: string) => envoyer({ type: "text", text: { body: corps.slice(0, 4096), preview_url: true } });
/** Code 131047 : plus de 24 h depuis le dernier message d'Hippolyte → modèle obligatoire. */
const horsFenetre = (json: any) => [131047, 131026].includes(Number(json?.error?.code));

const coupe = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");

type Vue = { url: string; legende: string };
const estUrl = (u: unknown): u is string => typeof u === "string" && /^https:\/\//.test(u);

/**
 * Tout ce qu'Hippolyte doit voir avant de décider (demande du 03/12/2026 : « tout le post, pas
 * seulement la couverture ») : chaque slide du post et sa story, les photos proposées… Envoyées AVANT
 * le message à boutons, une image par message (WhatsApp les regroupe en album à partir de 4).
 * `apercu.galerie` [{ url, legende }] si l'agent la fournit ; sinon déduite de l'aperçu.
 */
function galerie(d: Demande): Vue[] {
  const a = d.apercu || {};
  if (Array.isArray(a.galerie)) return (a.galerie as any[]).filter((g) => estUrl(g?.url)).map((g) => ({ url: g.url, legende: String(g.legende ?? "") }));
  // Post Instagram : les slides et la story de la couleur proposée (la planche des couleurs sert d'en-tête).
  const variantes = a.variantes as any[] | undefined;
  if (Array.isArray(variantes) && variantes.length) {
    const n = Number(a.couleur) || 1;
    const v = variantes[n - 1] ?? variantes[0];
    const slides = ((v?.slides ?? []) as unknown[]).filter(estUrl);
    const nom = variantes.length > 1 ? ` · couleur ${n}${v?.libelle ? ` (${v.libelle})` : ""}` : "";
    return [
      ...slides.map((u, i) => ({ url: u, legende: `Slide ${i + 1}/${slides.length}${nom}` })),
      ...(estUrl(v?.story) ? [{ url: v.story as string, legende: `Story${nom}` }] : []),
    ];
  }
  const images = ((a.images as unknown[]) ?? []).filter(estUrl);
  // Portrait : les photos proposées, avec date, auteur et licence (lignes « 1 : … » de apercu.texte).
  if (Array.isArray(a.options) && images.length) {
    const lignes = typeof a.texte === "string" ? a.texte.split("\n").filter(Boolean) : [];
    return images.map((u, i) => ({ url: u, legende: `Photo ${lignes[i] ?? i + 1}` }));
  }
  const autres = images.filter((u) => u !== a.image);
  return autres.map((u, i) => ({ url: u, legende: `${i + 1}/${autres.length}` }));
}

/** « samedi 5/12 à 12:00 », heure de Paris. */
function quand(iso: unknown): string {
  const t = Date.parse(String(iso));
  if (!Number.isFinite(t)) return "";
  const f = (o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleString("fr-FR", { timeZone: "Europe/Paris", ...o });
  return `${f({ weekday: "long" })} ${f({ day: "numeric" })}/${f({ month: "numeric" })} à ${f({ hour: "2-digit", minute: "2-digit" })}`;
}

/**
 * Ce que fait chaque bouton, en clair (03/12 : « si je dis valider, je ne sais pas ce qu'il se passe »).
 * `apercu.effet` si l'agent le fournit ; sinon le texte connu de l'action.
 */
function effets(d: Demande): string {
  const a = d.apercu || {};
  if (typeof a.effet === "string" && a.effet) return a.effet;
  const ou = (n: number) => [2, 3, 4].slice(0, Math.max(0, n - 1)).map((k) => `« ${k} »`).join(", ").replace(/, ([^,]*)$/, " ou $1");
  if (d.action === "publier_instagram") {
    const nb = Array.isArray(a.variantes) ? a.variantes.length : 1;
    const essai = (a.sujet as any)?.essai;
    return [
      essai ? "✅ = Instagram contrôle le post, RIEN n'est publié (test)"
        : a.format === "reel"
          // 09/12 (soir) : Hippolyte poste lui-même. ✅ = bon ; 15 min avant le créneau, la vidéo et la légende
          // reviennent sur WhatsApp prêtes à poster, et le reel part en brouillon sur TikTok (mode manuel du backend).
          ? `✅ = bon pour ${quand(a.heure) || "le créneau prévu"} : 15 min avant, je te renvoie la vidéo et la légende à poster sur Instagram (et il part en brouillon sur TikTok)`
          : `✅ = bon pour ${quand(a.heure) || "le créneau prévu"}${nb > 1 ? ` en couleur ${Number(a.couleur) || 1}` : ""} : 15 min avant, je te renvoie les images et la légende à poster (carrousel${galerie(d).some((v) => v.legende.startsWith("Story")) ? " + story" : ""})`,
      nb > 1 ? `✏️ puis ${ou(nb)} = cette couleur ; ✏️ puis un texte = post refait selon ta consigne` : "✏️ puis un texte = post refait selon ta consigne",
      "❌ = post abandonné",
    ].join("\n");
  }
  if (d.action === "choisir_portrait") {
    const nb = Array.isArray(a.options) ? a.options.length : 1;
    const nom = /^Portrait de (.+?) :/.exec(d.titre)?.[1] ?? "ce candidat";
    return [
      `✅ = la photo 1 devient le portrait de ${nom} dans ses posts « programme » (rien n'est publié maintenant)`,
      `✏️ puis ${nb > 1 ? `${ou(nb)} = cette photo ; ou ` : ""}une vraie photo = Rose la détoure`,
      `❌ = aucune ne va (pas de post programme pour ${nom} sans portrait ; tu peux envoyer une photo avec la légende « portrait ${nom} »)`,
    ].join("\n");
  }
  return "";
}

function corpsDemande(d: Demande, vues = 0): string {
  const a = d.apercu || {};
  const effet = effets(d);
  const fin = [
    effet ? `\n${effet}` : "",
    [RISQUE[d.risque] || "", d.cout_estime ? `coût ${d.cout_estime} €` : ""].filter(Boolean).join(" · "),
    QG_URL ? `Détail dans le QG : ${QG_URL}/#${d.id}` : "",
  ].filter(Boolean).join("\n");
  const tete = [
    `*${coupe(d.titre, 200)}*`,
    vues ? `👆 ${vues} image${vues > 1 ? "s" : ""} juste au-dessus` : "",
    d.resume ? coupe(d.resume, 400) : "",
    typeof a.destinataire === "string" ? `Destinataire : ${a.destinataire}` : "",
    typeof a.lien === "string" ? `Voir : ${a.lien}` : "",
  ].filter(Boolean).join("\n");
  // Les boutons expliqués et le lien du QG passent avant l'extrait (corps limité à 1 024 signes).
  const place = Math.min(450, 1024 - tete.length - fin.length - 8);
  const extrait = typeof a.texte === "string" && a.texte && place > 80 ? `\n« ${coupe(a.texte, place)} »` : "";
  return [tete + extrait, fin].filter(Boolean).join("\n").slice(0, 1024);
}

async function envoyerDemande(d: Demande): Promise<{ ok: boolean; id?: string; erreur?: string }> {
  const a = d.apercu || {};
  const entete = `${d.urgence ? "🔴 " : ""}${EQUIPES[d.equipe] || d.equipe}${d.societe === "daedalus" ? " · DAEDALUS" : ""}`;
  // D'abord tout le contenu, image par image et dans l'ordre ; le message à boutons arrive en dernier.
  const vues = galerie(d);
  let montrees = 0;
  for (const v of vues) {
    const r = await envoyer({ type: "image", image: { link: v.url, ...(v.legende ? { caption: coupe(v.legende, 1000) } : {}) } });
    if (r.ok) montrees++;
    else if (horsFenetre(r.json)) break;
  }
  // Une vidéo (reel d'Oscar, 04/12) : la vidéo entière, lisible dans WhatsApp (16 Mo au plus, Oscar s'y tient).
  if (estUrl(a.video)) await envoyer({ type: "video", video: { link: a.video, caption: "Le reel complet : regarde-le avant de valider." } });
  // Un texte à copier tel quel (commentaire proposé par Manon) : seul dans son message, pour l'appui long → Copier.
  if (typeof a.a_copier === "string" && a.a_copier.trim()) await texte(a.a_copier.trim());
  // En-tête : l'image qui n'est pas déjà dans la galerie (la planche des couleurs), sinon un titre.
  const image = estUrl(a.image) && !vues.some((v) => v.url === a.image) ? a.image : null;
  const r = await envoyer({
    type: "interactive",
    interactive: {
      type: "button",
      header: image ? { type: "image", image: { link: image } } : { type: "text", text: coupe(entete, 60) },
      body: { text: corpsDemande(d, montrees) },
      footer: { text: coupe(`${image ? entete + " · " : ""}${d.agent}`, 60) },
      action: {
        buttons: [
          { type: "reply", reply: { id: `v:${d.id}`, title: "✅ Valider" } },
          { type: "reply", reply: { id: `r:${d.id}`, title: "❌ Refuser" } },
          { type: "reply", reply: { id: `m:${d.id}`, title: "✏️ Modifier" } },
        ],
      },
    },
  });
  if (r.ok) return { ok: true, id: r.json?.messages?.[0]?.id };
  if (!horsFenetre(r.json)) return { ok: false, erreur: JSON.stringify(r.json?.error ?? r.json).slice(0, 500) };
  // Fenêtre fermée : le modèle approuvé, avec les mêmes trois boutons (charge utile fixée à l'envoi).
  const m = await envoyer({
    type: "template",
    template: {
      name: env("QG_MODELE_DEMANDE", "qg_demande"), language: { code: "fr" },
      components: [
        { type: "body", parameters: [{ type: "text", text: coupe(entete, 60) }, { type: "text", text: coupe(d.titre, 300) }] },
        ...["v", "r", "m"].map((k, i) => ({ type: "button", sub_type: "quick_reply", index: String(i), parameters: [{ type: "payload", payload: `${k}:${d.id}` }] })),
      ],
    },
  });
  return m.ok ? { ok: true, id: m.json?.messages?.[0]?.id } : { ok: false, erreur: `hors fenêtre de 24 h, modèle refusé : ${JSON.stringify(m.json?.error ?? m.json).slice(0, 400)}` };
}

/**
 * La fenêtre de 24 h est-elle ouverte (dernier message d'Hippolyte il y a moins de 23 h 30) ?
 * PIÈGE découvert le 02/12/2026 : fenêtre fermée, Meta ACCEPTE quand même un message libre (réponse 200
 * et identifiant wamid) puis le jette sans rien dire (erreur 131047 envoyée plus tard, en statut
 * « failed »). Rien n'était arrivé sur WhatsApp du 28/11 au soir au 02/12, récaps compris : il faut
 * savoir AVANT d'envoyer.
 */
async function fenetreOuverte(s: SupabaseClient): Promise<boolean> {
  const f = await lireEtat(s, "fenetre");
  return !!f?.dernier_recu && Date.now() - Date.parse(f.dernier_recu) < 23.5 * 3600e3;
}

/** Message libre ; hors fenêtre, le modèle générique `qg_message`. */
async function message(corps: string, ouverte = true): Promise<boolean> {
  if (ouverte) {
    const r = await texte(corps);
    if (r.ok) return true;
    if (!horsFenetre(r.json)) return false;
  }
  const m = await envoyer({
    type: "template",
    template: { name: env("QG_MODELE_MESSAGE", "qg_message"), language: { code: "fr" }, components: [{ type: "body", parameters: [{ type: "text", text: coupe(corps.replace(/\n+/g, " · "), 900) }] }] },
  });
  return m.ok;
}

/* ─────────────────────────────── État ─────────────────────────────── */

/** Les comptes de DAEDALUS (slugs), du plus long au plus court pour qu'un slug n'en masque pas un autre. */
async function slugsComptes(s: SupabaseClient): Promise<string[]> {
  const { data } = await s.from("comptes").select("slug").neq("statut", "arrete");
  const l = (data ?? []).map((x: any) => String(x.slug));
  return (l.length ? l : ["lpcs"]).sort((a, b) => b.length - a.length);
}

async function lireEtat(s: SupabaseClient, cle: string): Promise<any> {
  const { data } = await s.from("qg_etat").select("valeur").eq("cle", cle).maybeSingle();
  return data?.valeur ?? null;
}
const ecrireEtat = (s: SupabaseClient, cle: string, valeur: unknown) =>
  s.from("qg_etat").upsert({ cle, valeur, maj_le: new Date().toISOString() });
const activite = (s: SupabaseClient, a: Record<string, unknown>) => s.from("qg_activite").insert(a);

/* ─────────────────────────────── Passage (chaque minute) ─────────────────────────────── */

const heureParis = () => Number(new Date().toLocaleString("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hour12: false }));
const jourParis = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });

async function passage(s: SupabaseClient) {
  // 1. Les demandes en attente, les urgentes d'abord ; cinq au plus par minute.
  // Demandes expirées encore « à valider » : closes (elles ne feraient plus rien), notées dans l'activité.
  // « À modifier » aussi, et une demande sans date d'expiration se ferme au bout de 7 jours :
  // le 15/12/2026, des choix de portrait du 25/11 et une relecture expirée le 10/12 (restée
  // « à modifier ») gonflaient encore la liste des décisions en attente.
  const { data: expirees } = await s.from("qg_demandes").update({ statut: "annulee", resultat: { expiree: true } })
    .in("statut", ["a_valider", "a_modifier"])
    .or(`expire_le.lt.${new Date().toISOString()},and(expire_le.is.null,cree_le.lt.${new Date(Date.now() - 7 * 864e5).toISOString()})`)
    .select("id, titre, societe, equipe, agent");
  for (const d of expirees ?? []) await activite(s, { societe: d.societe, equipe: d.equipe, agent: d.agent, genre: "info", demande: d.id, message: `Expirée sans décision : ${d.titre}` });
  const { data: attente } = await s.from("qg_demandes").select("*")
    .eq("statut", "a_valider").is("whatsapp_envoye_le", null)
    .order("urgence", { ascending: false }).order("cree_le").limit(5);
  const ouverte = await fenetreOuverte(s);
  // Fenêtre fermée : les demandes (images, boutons) ne peuvent pas partir. Un modèle approuvé prévient
  // Hippolyte (au plus toutes les 6 h, de 8 h à 22 h) ; sa réponse rouvre la fenêtre et elles partent.
  let relance = false;
  // Messages d'information en attente (chasse d'Iris, bilan du compte : 09/12) : ils comptent aussi pour la relance.
  const { count: infosEnAttente } = await s.from("qg_messages").select("id", { count: "exact", head: true }).is("envoye_le", null);
  if (!ouverte && (attente?.length || infosEnAttente)) {
    const derniere = (await lireEtat(s, "relance"))?.le;
    const h = heureParis();
    if (h >= 8 && h < 22 && (!derniere || Date.now() - Date.parse(derniere) > 6 * 3600e3)) {
      const { count } = await s.from("qg_demandes").select("id", { count: "exact", head: true }).eq("statut", "a_valider").is("whatsapp_envoye_le", null);
      const n = count ?? attente?.length ?? 0;
      relance = await message(n
        ? `📬 ${n} demande(s) t'attendent, dont « ${coupe(attente?.[0]?.titre ?? "", 90)} »${infosEnAttente ? `, et ${infosEnAttente} compte(s) rendu(s) des agents` : ""}. Réponds « ok » pour les recevoir ici avec leurs images et leurs boutons.`
        : `📬 ${infosEnAttente} compte(s) rendu(s) des agents t'attendent (chasse d'Iris, bilan du compte). Réponds « ok » pour les recevoir ici.`, false);
      // Noté même en cas d'échec (modèle refusé) : pas un essai par minute.
      await ecrireEtat(s, "relance", { le: new Date().toISOString(), ok: relance });
    }
  }
  let envoyees = 0;
  const debut = Date.now();
  for (const d of (ouverte ? attente ?? [] : []) as Demande[]) {
    // Une demande, c'est maintenant jusqu'à 9 messages (slides, story, boutons) : pg_net coupe à 10 s,
    // on n'en commence pas une nouvelle après 4 s ; la suite part à la minute suivante.
    if (Date.now() - debut > 4000) break;
    const r = await envoyerDemande(d);
    await s.from("qg_demandes").update(r.ok
      ? { whatsapp_envoye_le: new Date().toISOString(), whatsapp_message_id: r.id, whatsapp_erreur: null }
      // Échec : on note l'erreur et on marque l'envoi pour ne pas réessayer en boucle chaque minute ;
      // la demande reste à valider dans le QG.
      : { whatsapp_envoye_le: new Date().toISOString(), whatsapp_erreur: r.erreur }).eq("id", d.id);
    if (r.ok) envoyees++;
    else await activite(s, { societe: d.societe, equipe: "direction", agent: "co-ceo", genre: "attention", message: `WhatsApp n'a pas pu envoyer « ${d.titre} » : ${r.erreur}`, demande: d.id });
  }

  // 1 bis. Les messages d'information des agents (table qg_messages, 09/12 : « je veux recevoir sur WhatsApp les
  // résultats de la chasse d'Iris ») : images puis texte, sans bouton. Réservés avant l'envoi (pas deux fois le même
  // si deux passages se chevauchent) ; fenêtre fermée → ils attendent la réponse d'Hippolyte (relance ci-dessus).
  let infos = 0;
  if (ouverte && infosEnAttente) {
    const { data: msgs } = await s.from("qg_messages").select("*").is("envoye_le", null).order("cree_le").limit(3);
    for (const m of msgs ?? []) {
      if (Date.now() - debut > 6000) break;
      const { data: pris } = await s.from("qg_messages").update({ envoye_le: new Date().toISOString() }).eq("id", m.id).is("envoye_le", null).select("id").maybeSingle();
      if (!pris) continue;
      for (const im of (Array.isArray(m.images) ? m.images : []) as { url?: string; legende?: string }[]) {
        if (!estUrl(im.url)) continue;
        // 14/12 : une vidéo (la vidéo du jour) part en vidéo lisible dans WhatsApp (16 Mo au plus).
        const media = /\.mp4(\?|$)/i.test(im.url!) ? "video" : "image";
        await envoyer({ type: media, [media]: { link: im.url, ...(im.legende ? { caption: coupe(im.legende, 1000) } : {}) } });
      }
      // Un long compte rendu part en plusieurs messages, coupés entre deux lignes (WhatsApp : 4 096 signes au plus).
      const morceaux: string[] = [];
      let courant = "";
      for (const ligne of String(m.texte).split("\n")) {
        if (courant && (courant + "\n" + ligne).length > 3800) { morceaux.push(courant); courant = ""; }
        courant = courant ? `${courant}\n${ligne}` : ligne.slice(0, 3800);
      }
      if (courant) morceaux.push(courant);
      let erreur: string | null = null, ferme = false;
      for (const morceau of morceaux) {
        const r = await texte(morceau);
        if (!r.ok) { erreur = JSON.stringify(r.json?.error ?? r.json).slice(0, 400); ferme = horsFenetre(r.json); break; }
      }
      if (erreur) {
        // Fenêtre refermée entre-temps : le message repart au prochain passage ; autre refus : noté, pas de boucle.
        await s.from("qg_messages").update(ferme ? { envoye_le: null } : { erreur }).eq("id", m.id);
        await activite(s, { societe: m.societe, equipe: "direction", agent: "co-ceo", genre: "attention", message: `WhatsApp n'a pas pu envoyer le compte rendu de ${m.agent} : ${erreur}` });
      } else infos++;
    }
  }

  // 2. Le récap du soir, une fois par jour.
  let recap = false;
  const jour = jourParis();
  if (heureParis() === Number(env("QG_HEURE_RECAP", "21")) && (await lireEtat(s, "recap"))?.jour !== jour) {
    await ecrireEtat(s, "recap", { jour });
    recap = await message(await texteRecap(s), ouverte);
  }
  // 3. Les soldes (Treg, DeepSeek, Anthropic), chaque matin : message d'information, sans bouton.
  let treg = false;
  if (heureParis() === Number(env("QG_HEURE_TREG", "9")) && (await lireEtat(s, "treg"))?.jour !== jour) treg = await soldeTreg(s, ouverte);
  // 4. Les rappels aux abonnés (fonction abonnement) : fin d'essai gratuit à 3 jours (lien « résilier en un clic »)
  // et échéance des abonnements annuels (C. conso. L215-1). Rien ne les lançait avant le 07/12 : une fois par jour, à 10 h.
  if (heureParis() === 10 && (await lireEtat(s, "rappels_abonnes"))?.jour !== jour) {
    await ecrireEtat(s, "rappels_abonnes", { jour, lance_le: new Date().toISOString() });
    const r = await fetch(`${env("SUPABASE_URL")}/functions/v1/abonnement`, {
      method: "POST", headers: { Authorization: `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}`, "Content-Type": "application/json" }, body: "{}",
    }).catch(e => ({ ok: false, status: 0, text: async () => String(e) }) as any);
    const corps = await r.text().catch(() => "");
    await ecrireEtat(s, "rappels_abonnes", { jour, lance_le: new Date().toISOString(), ok: r.ok, reponse: corps.slice(0, 300) });
    if (!r.ok) await activite(s, { equipe: "developpement", agent: "co-ceo", genre: "attention", message: `Rappels aux abonnés (essais, échéances) non envoyés : HTTP ${r.status} ${corps.slice(0, 120)}` });
  }
  return { envoyees, infos, relance, ouverte, recap, treg };
}

/**
 * Les soldes du matin, en un message d'information sans bouton (demandes d'Hippolyte du 02/12) : Treg,
 * DeepSeek et Anthropic. Les clés restent dans les secrets GitHub : le backend relève (lib/soldes.ts, à
 * chaque passage d'Iris) et range dans qg_etat ; ici, on met en forme et on envoie, une fois par jour.
 * Anthropic ne publie pas le crédit prépayé par API : état du crédit (appel test du matin), dépense du
 * mois d'après le journal, et reste estimé si Hippolyte a donné un solde de référence.
 */
async function soldeTreg(s: SupabaseClient, ouverte: boolean): Promise<boolean> {
  const jour = jourParis();
  await ecrireEtat(s, "treg", { jour, envoye_le: new Date().toISOString() });   // un seul message par jour
  const usd = (n: number) => `${n.toFixed(2).replace(".", ",")} $`;
  const heure = (iso: string) => new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const alertes: string[] = [];
  /** Une ligne pour un solde suivi au jour le jour (Treg, DeepSeek). */
  const ligne = (nom: string, e: any, seuil: number, consequence: string) => {
    if (!e || !Number.isFinite(Number(e.solde))) return `• ${nom} : inconnu (pas encore relevé)`;
    const solde = Number(e.solde);
    const age = (Date.now() - Date.parse(e.le)) / 3600e3;
    // Un vieux chiffre ne se fait plus passer pour celui du jour (27/12 : 13 jours de retard sans alerte).
    if (!(age < 26)) { alertes.push(`⚠️ ${nom} : le relevé automatique est arrêté depuis le ${heure(e.le)}, à réparer de notre côté.`); return `• ${nom} : solde du jour inconnu (dernier relevé : ${usd(solde)} le ${heure(e.le)})`; }
    const vieux = age > 4 ? ` (relevé du ${heure(e.le)})` : "";
    let evolution = "";
    // « depuis hier » seulement si le relevé précédent date bien de la veille.
    if (e.hier && Number.isFinite(Number(e.hier.solde)) && Date.parse(e.jour) - Date.parse(e.hier.jour) <= 86400e3) {
      const d = Number(e.hier.solde) - Number(e.debut ?? solde);   // premier relevé d'hier → premier relevé d'aujourd'hui
      if (d > 0.005) { const n = Math.floor(solde / d); evolution = ` ; ${usd(d)} dépensés depuis hier${solde > 0 ? `, soit environ ${n} jour${n > 1 ? "s" : ""} à ce rythme` : ""}`; }
      else if (d < -0.005) evolution = ` ; +${usd(-d)} depuis hier (recharge reçue)`;
      else evolution = " ; stable depuis hier";
    }
    if (solde < seuil) alertes.push(`⚠️ ${nom} ${solde > 0 ? "à recharger bientôt" : "est à sec, à recharger"} : ${consequence}`);
    return `• ${nom} : ${usd(solde)}${vieux}${evolution}`;
  };
  const lignes = [
    ligne("Treg", await lireEtat(s, "treg_solde"), 0.3, "sans crédit, X, Facebook et TikTok s'arrêtent sur le site Pro, et TikTok dans la veille d'Iris."),
    ligne("DeepSeek", await lireEtat(s, "deepseek_solde"), 1, "c'est le relais payant quand Gemini gratuit est à court (rédaction, analyses)."),
  ];
  const a = await lireEtat(s, "anthropic_etat");
  if (a) {
    const etat = a.etat === "ok" ? "crédit OK" : a.etat === "refuse" ? "⚠️ appel refusé, crédit sans doute épuisé" : a.etat === "cle" ? "⚠️ clé refusée" : "état inconnu";
    const estime = a.estimation != null && Number.isFinite(Number(a.estimation));   // Number(null) vaut 0 : fausse alerte jusqu'au 27/12
    const reste = estime && a.reference
      ? ` ; environ ${usd(Number(a.estimation))} restants (estimation depuis ton solde de ${usd(Number(a.reference.solde))} du ${heure(a.reference.le).slice(0, 5)})`
      : " ; solde exact non lisible par l'API (donne-le moi une fois pour une estimation)";
    lignes.push(`• Anthropic (Claude) : ${etat} ; ${usd(Number(a.depense_mois ?? 0))} dépensés ce mois-ci d'après le journal du site${reste}`);
    if (a.etat === "refuse" || a.etat === "cle") alertes.push("⚠️ Anthropic : sans crédit, les analyses de l'Exécutif, le récapitulatif Pro et les secours de lecture s'arrêtent.");
    else if (estime && Number(a.estimation) < 2) alertes.push("⚠️ Anthropic à recharger bientôt (estimation sous 2 $).");
  } else lignes.push("• Anthropic (Claude) : inconnu (pas encore relevé)");
  const soldes = `💳 *Soldes*\n${lignes.join("\n")}${alertes.length ? `\n${alertes.join("\n")}` : ""}`;
  let nuit = "";
  try { nuit = await texteNuit(s); } catch (e) { nuit = `🌙 Récap de la nuit indisponible (${String(e).slice(0, 120)}).`; }
  return message(coupe(`☀️ *Bilan du matin*\n\n${nuit}\n\n${soldes}`, 3900), ouverte);
}

/** Les agents IA (ceux qui travaillent seuls sur le serveur ou le PC), dans l'ordre de la journée. */
const AGENTS_IA: [string, string][] = [
  ["claude:mecanicien", "Gustave (réparations du site)"], ["codex:leon", "Léon (chiffres, santé, code)"],
  ["gemini:vigie", "Vigie (veille)"], ["claude:redacteur", "Edgar (rédaction)"], ["claude:rose", "Rose (design, reels)"],
];
const nomAgent = (id: string, prenom?: string | null) => AGENTS_IA.find(a => a[0] === id)?.[1].split(" (")[0] ?? prenom ?? id.replace(/^tache:(back|front):|\.yml.*$/g, "");

/**
 * Ce que l'équipe a fait depuis la veille au soir (demande d'Hippolyte du 07/12 : « tous les matins, en plus des
 * dépenses, un récap de ce que les agents ont fait dans la nuit, sur le site, en réseaux… »). Tout vient du QG :
 * passages et notes des agents, tâches finies, demandes créées, posts publiés, tâches automatiques en panne.
 */
async function texteNuit(s: SupabaseClient): Promise<string> {
  const depuis = new Date(Date.now() - 13 * 3600e3).toISOString();   // message à 9 h → depuis 20 h la veille
  const hm = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).replace(":", " h ");
  const [{ data: agents }, { data: act }, { data: taches }, { data: dem }, { data: posts }, { data: pannes }, { count: tournees }] = await Promise.all([
    s.from("qg_agents").select("id, prenom, dernier_passage, dernier_etat, dernier_message").in("id", AGENTS_IA.map(a => a[0])),
    s.from("qg_activite").select("agent, genre, message, le").gte("le", depuis).order("le"),
    s.from("qg_taches").select("agent, statut, consigne, resultat").in("statut", ["faite", "echec"]).gte("maj_le", depuis),
    s.from("qg_demandes").select("titre, equipe, agent").gte("cree_le", depuis).order("cree_le"),
    s.from("instagram_posts").select("format, legende").gte("publie_le", depuis),
    s.from("qg_agents").select("id, prenom, dernier_message").eq("dernier_etat", "panne").like("id", "tache:%").limit(8),
    s.from("qg_agents").select("id", { count: "exact", head: true }).like("id", "tache:%").gte("dernier_passage", depuis).neq("dernier_etat", "panne"),
  ]);
  const icone = (e?: string | null) => e === "panne" ? "⛔" : e === "attention" ? "⚠️" : "✅";
  const out: string[] = ["🌙 *Cette nuit, l'équipe*"];

  // 1. Les agents IA : passé ou non, et ce qu'ils disent
  for (const [id, nom] of AGENTS_IA) {
    const a = (agents ?? []).find(x => x.id === id);
    const notes = (act ?? []).filter(x => x.agent === id).map(x => x.message);
    const passe = a?.dernier_passage && a.dernier_passage >= depuis;
    if (!passe && !notes.length) { out.push(`— ${nom} : pas de passage`); continue; }
    const dit = coupe(String(notes.at(-1) ?? a?.dernier_message ?? "passage sans note"), 170);
    out.push(`${icone(passe ? a?.dernier_etat : "ok")} ${nom}${passe ? ` (${hm(a!.dernier_passage)})` : ""} : ${dit}`);
  }

  // 2. Les tâches confiées, finies ou échouées
  const finies = (taches ?? []).filter(t => t.statut === "faite"), ratees = (taches ?? []).filter(t => t.statut === "echec");
  if (finies.length || ratees.length) {
    out.push(`\n🛠️ *Tâches* : ${finies.length} faite${finies.length > 1 ? "s" : ""}${ratees.length ? `, ${ratees.length} en échec` : ""}`);
    for (const t of [...ratees, ...finies].slice(0, 4)) out.push(`${t.statut === "echec" ? "⛔" : "•"} ${nomAgent(t.agent)} : ${coupe(String(t.resultat || t.consigne).replace(/\s+/g, " "), 130)}`);
  }

  // 3. Réseaux : publié, proposé à ta validation, modération et veille
  const reseaux: string[] = [];
  if (posts?.length) reseaux.push(`• Publié : ${posts.length} post${posts.length > 1 ? "s" : ""} (${posts.map(p => `${p.format} « ${coupe(String(p.legende ?? "").split("\n")[0], 50)} »`).join(", ")})`);
  const proposes = (dem ?? []).filter(d => d.equipe === "marketing" || /instagram|reseaux|oscar|rose/.test(String(d.agent)));
  if (proposes.length) reseaux.push(`• À valider : ${proposes.slice(0, 3).map(d => coupe(d.titre, 60)).join(" · ")}${proposes.length > 3 ? ` (+${proposes.length - 3})` : ""}`);
  for (const [agent, nom] of [["tache:back:instagram-manon.yml", "Manon (modération)"], ["tache:back:instagram-apprentissage.yml", "Iris (veille)"]]) {
    const n = (act ?? []).filter(x => x.agent === agent);
    const alerte = n.find(x => x.genre === "attention" || x.genre === "panne");
    if (n.length) reseaux.push(`• ${nom} : ${coupe(String((alerte ?? n.at(-1))!.message), 110)}`);
  }
  out.push(`\n📱 *Réseaux*\n${reseaux.length ? reseaux.join("\n") : "• Rien de publié ni de proposé cette nuit."}`);

  // 4. Le site : tâches automatiques
  out.push(`\n🌐 *Site* : ${tournees ?? 0} tâches automatiques passées sans souci${pannes?.length ? ` ; en panne : ${pannes.map(p => nomAgent(p.id, p.prenom)).join(", ")}` : " ; aucune en panne"}.`);
  return out.join("\n");
}

async function texteRecap(s: SupabaseClient): Promise<string> {
  const depuis = new Date(Date.now() - 24 * 3600e3).toISOString();
  const [{ data: act }, { data: enAttente }, { data: pannes }] = await Promise.all([
    s.from("qg_activite").select("equipe, genre").gte("le", depuis),
    s.from("qg_demandes").select("titre, equipe").in("statut", ["a_valider", "a_modifier"]).order("cree_le").limit(8),
    s.from("qg_agents").select("prenom, equipe, dernier_message").eq("dernier_etat", "panne").limit(8),
  ]);
  const parEquipe = new Map<string, number>();
  for (const a of act ?? []) parEquipe.set(a.equipe || "direction", (parEquipe.get(a.equipe || "direction") || 0) + 1);
  const succes = (act ?? []).filter(a => a.genre === "succes").length;
  return [
    `*Récap du ${new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" })}*`,
    `${(act ?? []).length} événements, dont ${succes} actions réussies.`,
    [...parEquipe].map(([e, n]) => `• ${EQUIPES[e] || e} : ${n}`).join("\n"),
    enAttente?.length ? `\n*En attente de ta décision (${enAttente.length})*\n${enAttente.map(d => `• ${d.titre}`).join("\n")}` : "\nAucune décision en attente.",
    pannes?.length ? `\n*En panne*\n${pannes.map(p => `• ${p.prenom} (${EQUIPES[p.equipe] || p.equipe}) : ${p.dernier_message ?? ""}`).join("\n")}` : "",
    QG_URL ? `\nLe QG : ${QG_URL}` : "",
  ].filter(Boolean).join("\n");
}

/* ─────────────────────────────── Réponses d'Hippolyte ─────────────────────────────── */

async function signatureValide(brut: string, signature: string | null): Promise<boolean> {
  const secret = env("WHATSAPP_APP_SECRET");
  if (!secret || !signature?.startsWith("sha256=")) return false;
  const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(brut)));
  const attendu = [...mac].map(b => b.toString(16).padStart(2, "0")).join("");
  const recu = signature.slice(7);
  if (recu.length !== attendu.length) return false;
  let diff = 0;
  for (let i = 0; i < recu.length; i++) diff |= recu.charCodeAt(i) ^ attendu.charCodeAt(i);
  return diff === 0;
}

const MOTS: Record<string, string> = { v: "validee", r: "refusee" };

/** Pourquoi une décision n'a pas été prise : déjà décidée, ou expirée (03/12 : un test validé après son expiration ne faisait rien, en silence). */
async function pasDecidee(s: SupabaseClient, id: string): Promise<string> {
  const { data } = await s.from("qg_demandes").select("statut, expire_le, titre").eq("id", id).maybeSingle();
  if (data?.expire_le && Date.parse(data.expire_le) <= Date.now() && ["a_valider", "a_modifier", "annulee"].includes(data.statut))
    return `⌛ Cette demande a expiré (${new Date(data.expire_le).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}) : rien n'a été fait. Demande-moi de la refaire si besoin.`;
  return "Cette demande est déjà décidée.";
}

async function decider(s: SupabaseClient, id: string, statut: string, commentaire?: string) {
  const { data: d } = await s.from("qg_demandes")
    .update({ statut, decide_le: new Date().toISOString(), decide_par: "whatsapp", ...(commentaire ? { commentaire } : {}) })
    .eq("id", id).in("statut", ["a_valider", "a_modifier"]).or(`expire_le.is.null,expire_le.gt.${new Date().toISOString()}`).select("*").maybeSingle();
  if (!d) return null;
  // 09/12 : un sujet choisi dans la sélection d'Iris (✅, ou ✏️ puis un numéro / une consigne) part tout de suite à
  // Edgar : la décision lance iris-chasse.yml en mode « decisions » (sans attendre le passage horaire).
  if (d.action === "choisir_sujet" && (statut === "validee" || (statut === "a_modifier" && commentaire))) {
    await s.rpc("gh_declencher", { fichier: "iris-chasse.yml", entrees: { mode: "decisions" } }).then(() => null, () => null);
  }
  await activite(s, {
    societe: d.societe, equipe: d.equipe, agent: d.agent, genre: "decision", demande: d.id,
    message: `${statut === "validee" ? "Validé" : statut === "refusee" ? "Refusé" : "À modifier"} sur WhatsApp : ${d.titre}${commentaire ? ` — « ${commentaire} »` : ""}`,
  });
  return d as Demande;
}

/**
 * Télécharge une image ou un fichier reçu sur WhatsApp (l'URL de Meta expire en quelques minutes
 * et exige le jeton) et le range dans le stockage, sous un chemin impossible à deviner. Renvoie
 * son adresse publique, ou null.
 */
async function mediaRecu(s: SupabaseClient, m: any): Promise<string | null> {
  const media = m.image ?? m.document;
  if (!media?.id) return null;
  const auth = { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}` };
  try {
    const info = await fetch(`${GRAPH}/${media.id}`, { headers: auth }).then((r) => r.json());
    if (!info?.url) return null;
    const contenu = await fetch(info.url, { headers: auth }).then((r) => (r.ok ? r.arrayBuffer() : null));
    if (!contenu) return null;
    const type = String(info.mime_type || media.mime_type || "image/jpeg").split(";")[0];
    const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" } as Record<string, string>)[type] ?? "bin";
    const chemin = `qg/recus/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
    const { error } = await s.storage.from("publications").upload(chemin, contenu, { contentType: type, upsert: false });
    if (error) return null;
    return s.storage.from("publications").getPublicUrl(chemin).data.publicUrl;
  } catch {
    return null;
  }
}

async function recevoir(s: SupabaseClient, m: any) {
  if (String(m.from || "").replace(/\D/g, "") !== NUMERO) return;   // un inconnu : ignoré
  const etaitFermee = !(await fenetreOuverte(s));
  await ecrireEtat(s, "fenetre", { dernier_recu: new Date().toISOString() });
  if (etaitFermee && /^\s*(ok|oui|go|vas-y|envoie)\b/i.test(m.text?.body ?? "")) {
    const { count } = await s.from("qg_demandes").select("id", { count: "exact", head: true }).eq("statut", "a_valider").is("whatsapp_envoye_le", null);
    if (count) { await texte(`📬 Je t'envoie ${count > 1 ? `les ${count} demandes en attente` : "la demande en attente"} (dans la minute).`); return; }
  }

  // Bouton : réponse à un message (interactive) ou à un modèle (button).
  const charge: string | undefined = m.interactive?.button_reply?.id ?? m.button?.payload;
  if (charge && /^[vrm]:[0-9a-f-]{36}$/.test(charge)) {
    const [k, id] = charge.split(":");
    if (k === "m") {
      const { data: d } = await s.from("qg_demandes").select("titre, statut").eq("id", id).maybeSingle();
      if (!d || !["a_valider", "a_modifier"].includes(d.statut)) { await texte(await pasDecidee(s, id)); return; }
      await ecrireEtat(s, "modification", { demande: id, depuis: new Date().toISOString() });
      await texte(`✏️ Écris ta consigne en un message, je la transmets à l'agent.\n(${coupe(d.titre, 120)})`);
      return;
    }
    const d = await decider(s, id, MOTS[k]);
    await texte(d ? `${k === "v" ? "✅ Validé" : "❌ Refusé"} : ${coupe(d.titre, 150)}` : await pasDecidee(s, id));
    return;
  }

  // Une image pour la bibliothèque de Rose (26/11) : légende « objet <nom> » (ex. « objet sante »).
  // Envoyée en FICHIER (document), un PNG garde sa transparence ; en photo, WhatsApp le convertit en JPEG.
  const legende: string = (m.image?.caption ?? m.document?.caption ?? "").trim();
  // « portrait <nom> » : une VRAIE photo d'un candidat (jamais retouchée par une IA), que Rose détoure
  // et passe en noir et blanc au prochain passage d'Iris (detourer.py --recus, sur GitHub).
  // Captures de la rétention TikTok (16/12) : le matin de l'analyse d'Iris (tous les 3 jours), Hippolyte envoie la courbe de ses vidéos,
  // légende « rétention lpcs » (ou juste « lpcs » pendant la fenêtre ouverte
  // par le rappel de 10 h). Rangées dans qg_etat retention_<projet>.
  if (m.type === "image" || m.type === "document") {
    const attente = await lireEtat(s, "retention_attente");
    const fenetre = attente?.jusqu_a && Date.now() < Date.parse(attente.jusqu_a);
    const plat = legende.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const dite = /^retention\b/.test(plat);
    if (dite || fenetre) {
      // 17/12 : tous les comptes de DAEDALUS (le slug du compte dans la légende) ; « politique » = lpcs.
      const slugs = await slugsComptes(s);
      const projet = slugs.find((x) => plat.includes(x)) ?? (/politique/.test(plat) ? "lpcs" : null);
      if (!projet && (dite || !legende)) {
        await texte(`📉 Capture de rétention : pour quel compte ? Renvoie-la avec la légende ${slugs.map((x) => `« ${x} »`).join(", ")}.`);
        return;
      }
      if (projet) {
        const url = await mediaRecu(s, m);
        if (!url) { await texte("Je n'ai pas pu récupérer cette capture, renvoie-la stp."); return; }
        const p = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Paris" }));
        p.setDate(p.getDate() - ((p.getDay() + 6) % 7));
        const lundi = p.toLocaleDateString("sv-SE");
        const cle = `retention_${projet}`;
        const avant = await lireEtat(s, cle);
        // 26/12 : l'analyse tombe tous les 3 jours ; on garde les captures des 7 derniers jours, Iris ne lit que les nouvelles.
        const images = (avant?.images ?? []).filter((i: any) => Date.now() - Date.parse(i.recu_le) < 7 * 864e5);
        const note = legende.replace(/^r[ée]tention\s*/iu, "").replace(new RegExp(`\\b${projet}\\b`, "iu"), "").trim();
        images.push({ url, note: note || null, recu_le: new Date().toISOString() });
        await ecrireEtat(s, cle, { semaine: lundi, images });
        await texte(`📉 Capture ${images.length} reçue pour ${projet === "lpcs" ? "LPCS" : projet}. Iris la lira dans sa prochaine analyse.${note ? "" : " (Tu peux préciser la vidéo en légende, ex. « lpcs Villepin ».)"}`);
        return;
      }
    }
  }
  const portrait = /^portrait\s+(.+)/iu.exec(legende);
  if (portrait && (m.type === "image" || m.type === "document")) {
    const cherche = portrait[1].trim();
    const plat = cherche.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-");
    const { data: gens } = await s.from("presidential_candidates").select("slug, full_name").or(`slug.ilike.%${plat}%,full_name.ilike.%${cherche.replace(/[,()]/g, " ")}%`).limit(5);
    if (!gens?.length || gens.length > 1) {
      await texte(gens?.length ? `Plusieurs candidats correspondent (${gens.map((g: any) => g.full_name).join(", ")}) : précise le nom en légende.` : `Je ne trouve aucun candidat « ${cherche} » : écris son nom complet en légende (ex. « portrait Dominique de Villepin »).`);
      return;
    }
    const url = await mediaRecu(s, m);
    if (!url) { await texte("Je n'ai pas pu récupérer cette photo, renvoie-la stp."); return; }
    const g = gens[0] as { slug: string; full_name: string };
    await s.from("qg_demandes").insert({
      agent: "tache:back:publications-reseaux.yml", equipe: "marketing", action: "choisir_portrait", statut: "annulee",
      titre: `Portrait de ${g.full_name} : ta photo`, apercu: { slug: g.slug, image: url }, resultat: { a_detourer: url },
      cle: `portrait-envoye-${g.slug}-${Date.now()}`, decide_par: "whatsapp", decide_le: new Date().toISOString(),
    });
    await texte(`📸 Photo reçue pour ${g.full_name}. Rose la détoure en noir et blanc au prochain passage (6 h au plus) ; le résultat sera dans le QG.`);
    return;
  }
  const objet = /^(objet|image)\s+([\p{L}\d-]+)/iu.exec(legende);
  if (objet && (m.type === "image" || m.type === "document")) {
    const nom = objet[2].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9-]/g, "");
    const media = m.image ?? m.document;
    const auth = { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}` };
    try {
      const info = await fetch(`${GRAPH}/${media.id}`, { headers: auth }).then((r) => r.json());
      const contenu = await fetch(info.url, { headers: auth }).then((r) => r.arrayBuffer());
      const type = String(info.mime_type || media.mime_type || "").split(";")[0];
      if (type !== "image/png") {
        await texte("⚠️ Reçu en photo : WhatsApp l'a convertie en JPEG et la transparence est perdue. Renvoie le PNG en *Fichier* (trombone → Document), avec la même légende.");
        return;
      }
      const { error } = await s.storage.from("publications").upload(`objets/${nom}.png`, contenu, { contentType: "image/png", upsert: true });
      if (error) throw error;
      await activite(s, { societe: "lpcs", equipe: "marketing", agent: "co-ceo", genre: "succes", message: `Nouvelle image pour Rose : ${nom}`, lien: s.storage.from("publications").getPublicUrl(`objets/${nom}.png`).data.publicUrl });
      await texte(`🎨 Image « ${nom} » ajoutée à la bibliothèque de Rose.`);
    } catch {
      await texte("Je n'ai pas pu ranger cette image, renvoie-la stp.");
    }
    return;
  }

  // Une image (ou un fichier) : un exemple à suivre, une maquette… Elle rejoint la consigne.
  const image = m.type === "image" || m.type === "document" ? await mediaRecu(s, m) : null;
  const corps: string = (m.text?.body ?? m.image?.caption ?? m.document?.caption ?? "").trim();
  if (m.type === "image" || m.type === "document") {
    if (!image) { await texte("Je n'ai pas pu récupérer ce fichier, renvoie-le stp."); return; }
  } else if (!corps) return;
  // L'avis d'Hippolyte sur une vidéo (16/12) : « avis … » (ou « avis lpcs … ») est rangé avec les
  // scènes types de la dernière vidéo livrée ; le serveur le rattache aux scènes avant la fabrication suivante
  // (avis-videos.ts). Deux avis négatifs sur une même scène type la mettent de côté.
  if (!image && /^avis\b/i.test(corps)) {
    const avis = corps.replace(/^avis\s*[:\-–]?\s*/i, "").trim();
    if (!avis) { await texte("Écris ton avis après le mot « avis » (ex. « avis trop lent au début, super la carte »)."); return; }
    const plat = avis.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const cible = (await slugsComptes(s)).find((x) => plat.startsWith(x) && !/[a-z0-9]/.test(plat[x.length] ?? "")) ?? null;
    const v = await lireEtat(s, cible ? `derniere_video_${cible}` : "derniere_video");
    if (!v?.projet) { await texte("Je ne trouve pas de vidéo récente à laquelle rattacher cet avis."); return; }
    const etat = (await lireEtat(s, "avis_videos")) ?? { liste: [] };
    const liste = [...(etat.liste ?? []), {
      id: crypto.randomUUID(), projet: v.projet, video: v.video, titre: v.titre, scenes: v.scenes ?? [],
      texte: cible ? avis.slice(cible.length).replace(/^\s*[:\-–]?\s*/, "") : avis, recu_le: new Date().toISOString(), traite: false,
    }].slice(-60);
    await ecrireEtat(s, "avis_videos", { liste });
    await texte(`📝 Avis noté pour ${v.projet === "lpcs" ? "LPCS" : v.projet} · ${coupe(String(v.titre ?? v.video), 80)}. Je le rattache aux scènes avant la prochaine vidéo.`);
    return;
  }
  // Consigne attendue après « Modifier » (pendant une heure) ; les images reçues entre-temps la suivent.
  const modif = await lireEtat(s, "modification");
  if (modif?.demande && Date.now() - Date.parse(modif.depuis) < 3600e3) {
    const images: string[] = [...(modif.images ?? []), ...(image ? [image] : [])];
    if (!corps) {
      await ecrireEtat(s, "modification", { ...modif, images });
      await texte("📎 Image reçue. Écris maintenant ta consigne (ou envoie d'autres images).");
      return;
    }
    await ecrireEtat(s, "modification", {});
    const consigne = [corps, ...images.map((u) => `📎 ${u}`)].join("\n");
    const d = await decider(s, modif.demande, "a_modifier", consigne);
    await texte(d ? `Noté. L'agent reprend avec ta consigne : « ${coupe(corps, 200)} »${images.length ? ` (+ ${images.length} image${images.length > 1 ? "s" : ""})` : ""}` : await pasDecidee(s, modif.demande));
    return;
  }
  // Rose attend une illustration pour un post (28/11) : une image envoyée seule va à sa demande la plus
  // ancienne encore ouverte (36 h). Pas besoin d'appuyer sur ✏️.
  if (image) {
    const { data: att } = await s.from("qg_demandes").select("id, titre").eq("action", "publier_instagram").eq("statut", "a_valider")
      .eq("apercu->>etape", "image").gte("cree_le", new Date(Date.now() - 36 * 3600e3).toISOString()).order("cree_le").limit(1).maybeSingle();
    if (att) {
      const d = await decider(s, att.id, "a_modifier", [`📎 ${image}`, corps].filter(Boolean).join("\n"));
      await texte(d ? `🖼️ Image reçue. Rose prépare le post avec (quelques minutes) : ${coupe(att.titre, 120)}` : "Cette demande est déjà décidée.");
      return;
    }
  }
  // Image envoyée APRÈS la consigne : jointe à la dernière demande renvoyée à un agent (24 h).
  if (image) {
    const { data: der } = await s.from("qg_demandes").select("id, titre, commentaire, agent, equipe, societe").eq("statut", "a_modifier")
      .gte("decide_le", new Date(Date.now() - 24 * 3600e3).toISOString()).order("decide_le", { ascending: false }).limit(1).maybeSingle();
    if (der) {
      await s.from("qg_demandes").update({ commentaire: [der.commentaire, `📎 ${image}${corps ? ` — ${corps}` : ""}`].filter(Boolean).join("\n") }).eq("id", der.id);
      await activite(s, { societe: der.societe, equipe: der.equipe, agent: der.agent, genre: "decision", demande: der.id, message: `Image jointe à la consigne : ${der.titre}`, lien: image });
      await texte(`📎 Image jointe à ta consigne : ${coupe(der.titre, 120)}`);
      return;
    }
    await activite(s, { societe: "lpcs", equipe: "direction", agent: "co-ceo", genre: "info", message: `Image reçue${corps ? ` : ${corps}` : ""}`, lien: image });
    await texte("📎 Image rangée dans le QG (onglet Activité). Pour la joindre à une demande, appuie d'abord sur ✏️ Modifier.");
    return;
  }
  // « attente » tout seul : renvoyer les demandes en attente (instantané, sans IA).
  const mot = corps.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (/^(attente|en attente|demandes)\s*[.!?]?$/.test(mot)) {
    const { data } = await s.from("qg_demandes").select("*").eq("statut", "a_valider").order("cree_le").limit(5);
    if (!data?.length) { await texte("Aucune demande en attente. 👌"); return; }
    for (const d of data as Demande[]) await envoyerDemande(d);
    return;
  }
  // Tout le reste : le cerveau (03/12). « … est en train d'écrire » pendant qu'il réfléchit.
  if (m.id) await graph(`${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`, { messaging_product: "whatsapp", status: "read", message_id: m.id, typing_indicator: { type: "text" } }).catch(() => null);
  const reponse = await converser(contexte(s), corps).catch((e) => { console.error("cerveau", e); return null; });
  if (reponse) { await texte(reponse); return; }
  // Sans modèle disponible (IA gratuite à sa limite) : la question est gardée, le tour horaire y répondra.
  await ecrireEtat(s, "cerveau_question", { texte: corps, le: new Date().toISOString() });
  if (/^(etat|recap|bilan)\b/.test(mot)) { await texte(await texteRecap(s)); return; }
  await texte([
    "🧠 Mon IA gratuite est à sa limite pour le moment. Je garde ta question et je te réponds dès que ça se libère (au plus tard dans l'heure). En attendant :",
    "• *état* : le récap de la journée",
    "• *attente* : te renvoyer les demandes en attente",
    "• les boutons ✅ ❌ ✏️ sous chaque demande",
    QG_URL ? `Tout le reste est dans le QG : ${QG_URL}` : "",
  ].filter(Boolean).join("\n"));
}

/** Ce que le cerveau peut faire (cerveau.ts) : lire et écrire l'état, parler, renvoyer et décider une demande. */
function contexte(s: SupabaseClient): Ctx {
  return {
    s, qgUrl: QG_URL,
    dire: async (t) => message(t, await fenetreOuverte(s)),
    lireEtat: (k) => lireEtat(s, k),
    ecrireEtat: async (k, v) => { await ecrireEtat(s, k, v); },
    activite: async (a) => { await activite(s, a); },
    decider: (id, statut, commentaire) => decider(s, id, statut, commentaire),
    renvoyerDemande: async (id) => {
      const { data } = await s.from("qg_demandes").select("*").eq("id", id).maybeSingle();
      if (!data || !["a_valider", "a_modifier"].includes(data.statut)) return false;
      const r = await envoyerDemande(data as Demande);
      if (r.ok) await s.from("qg_demandes").update({ whatsapp_envoye_le: new Date().toISOString(), whatsapp_message_id: r.id, whatsapp_erreur: null }).eq("id", id);
      return r.ok;
    },
  };
}

/** Meta veut un 200 rapide : le travail long (le cerveau) continue après la réponse. */
function enFond(p: Promise<unknown>): Promise<unknown> | null {
  const er = (globalThis as any).EdgeRuntime;
  if (er?.waitUntil) { er.waitUntil(p); return null; }
  return p;
}

/* ─────────────────────────────── Modèles Meta ─────────────────────────────── */

async function creerModeles() {
  const waba = env("WHATSAPP_WABA_ID");
  const modeles = [
    {
      name: env("QG_MODELE_DEMANDE", "qg_demande"), language: "fr", category: "UTILITY",
      components: [
        { type: "BODY", text: "Nouvelle demande de validation ({{1}}) : {{2}}. Réponds avec un des boutons ci-dessous.", example: { body_text: [["Marketing", "Publier le post Instagram sur la loi fin de vie"]] } },
        { type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "Valider" }, { type: "QUICK_REPLY", text: "Refuser" }, { type: "QUICK_REPLY", text: "Modifier" }] },
      ],
    },
    {
      name: env("QG_MODELE_MESSAGE", "qg_message"), language: "fr", category: "UTILITY",
      // Meta refuse une variable au début ou à la fin du texte.
      components: [{ type: "BODY", text: "Point du co-CEO de tes agents : {{1}}. Tout le détail est dans le QG.", example: { body_text: [["3 actions réussies aujourd'hui, 1 décision en attente"]] } }],
    },
  ];
  const resultats = [];
  for (const m of modeles) resultats.push({ modele: m.name, ...(await graph(`${waba}/message_templates`, m)).json });
  return resultats;
}

/* ─────────────────────────────── Entrée ─────────────────────────────── */

const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // Vérification du webhook par Meta.
  if (req.method === "GET") {
    const ok = url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === env("WHATSAPP_VERIFY_TOKEN");
    return ok ? new Response(url.searchParams.get("hub.challenge") ?? "") : new Response("interdit", { status: 403 });
  }
  if (req.method !== "POST") return new Response("méthode", { status: 405 });

  const action = url.searchParams.get("action");
  const s = db();

  // Appels internes (pg_cron, essais) : jeton exigé.
  if (action) {
    if (!env("QG_TOKEN") || req.headers.get("x-qg-token") !== env("QG_TOKEN")) return new Response("interdit", { status: 403 });
    if (action === "passage") return json(await passage(s));
    // Le tour de l'équipe par le cerveau (pg_cron « qg-cerveau », toutes les heures) : réponse immédiate.
    if (action === "reflechir") {
      const p = reflechir(contexte(s)).catch((e) => ({ erreur: String(e?.message ?? e) }));
      const attendre = enFond(p);
      return json(attendre ? await attendre : { lance: true });
    }
    // Diagnostic des clés Gemini du cerveau : statut et début de la réponse de Google, JAMAIS la clé.
    if (action === "diagnostic_ia") {
      const res: Record<string, unknown> = {};
      for (const [nom, k] of [["COCEO_GEMINI_KEY", env("COCEO_GEMINI_KEY")], ["LLM_FREE_API_KEY", env("LLM_FREE_API_KEY")]]) {
        if (!k) { res[nom] = "absente"; continue; }
        const essais: Record<string, string> = {};
        for (const [mode, url, entetes, corps] of [
          ["openai", "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", { Authorization: `Bearer ${k}` }, { model: "gemini-flash-lite-latest", messages: [{ role: "user", content: "Réponds OK" }], max_tokens: 20 }],
          ["natif", "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent", { "x-goog-api-key": k }, { contents: [{ parts: [{ text: "Réponds OK" }] }] }],
        ] as [string, string, Record<string, string>, unknown][]) {
          const r = await fetch(url, { method: "POST", headers: { ...entetes, "Content-Type": "application/json" }, body: JSON.stringify(corps) }).catch((e) => ({ status: 0, text: async () => String(e) } as any));
          const t = String(await r.text()).replace(/\s+/g, " ");
          // 429 : seulement le détail de la limite (métrique, identifiant, valeur, délai), pas le texte générique.
          essais[mode] = `${r.status} ${r.status === 429 ? [...t.matchAll(/"(quotaMetric|quotaId|quotaValue|retryDelay)": ?"?([^",}]*)/g)].map((x) => `${x[1]}=${x[2]}`).join(" ; ") : t.slice(0, 160)}`;
        }
        // Vitesse de chaque modèle (clé dédiée seulement) : pour choisir l'ordre de la cascade.
        if (nom === "COCEO_GEMINI_KEY") {
          for (const m of ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-flash-latest", "gemini-3.1-flash-lite", "gemini-flash-lite-latest"]) {
            const t0 = Date.now();
            const r = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", { method: "POST", signal: AbortSignal.timeout(45000),
              headers: { Authorization: `Bearer ${k}`, "Content-Type": "application/json" },
              body: JSON.stringify({ model: m, messages: [{ role: "user", content: "En une phrase : qu'est-ce que le Sénat ?" }], max_tokens: 400, reasoning_effort: "low" }) }).catch(() => null);
            essais[`vitesse ${m}`] = `${r?.status ?? "délai"} en ${((Date.now() - t0) / 1000).toFixed(1)} s`;
          }
        }
        res[nom] = { format: k.startsWith("AIza") ? "AIza…" : k.slice(0, 3) + "…", ...essais };
      }
      return json(res);
    }
    // Essai du cerveau sans WhatsApp : { texte } → sa réponse (rien n'est envoyé ni gardé dans le fil).
    if (action === "converser") {
      const { texte: t } = await req.json().catch(() => ({}));
      if (!t) return json({ erreur: "texte manquant" }, 400);
      return json({ reponse: await converser(contexte(s), String(t), false) });
    }
    if (action === "treg" || action === "soldes") return json({ envoye: await soldeTreg(s, await fenetreOuverte(s)) });
    if (action === "creer_modeles") return json(await creerModeles());
    if (action === "test") {
      // Premier contact : seul un modèle peut ouvrir la conversation. « hello_world » existe d'office.
      const modele = await envoyer({ type: "template", template: { name: "hello_world", language: { code: "en_US" } } });
      const libre = await texte("Bonjour, je suis le co-CEO de tes agents. Réponds-moi un mot (« ok ») pour ouvrir notre conversation : je pourrai alors t'envoyer les demandes avec leurs boutons.");
      return json({ modele: modele.json, message_libre: libre.ok ? "envoyé" : libre.json });
    }
    return json({ erreur: "action inconnue" }, 400);
  }

  // Webhook Meta : signé avec le secret de l'application.
  const brut = await req.text();
  if (!(await signatureValide(brut, req.headers.get("x-hub-signature-256")))) return new Response("signature", { status: 401 });
  let corps: any = {};
  try { corps = JSON.parse(brut); } catch { return new Response("ok"); }
  // Le cerveau peut réfléchir une minute : le travail continue après le 200 (EdgeRuntime.waitUntil).
  const travail = traiterWebhook(s, corps);
  const attendre = enFond(travail);
  if (attendre) await attendre;
  // Meta attend un 200 rapide, sinon il renvoie le message.
  return new Response("ok");
});

async function traiterWebhook(s: SupabaseClient, corps: any) {
  for (const entree of corps.entry ?? []) {
    for (const changement of entree.changes ?? []) {
      for (const m of changement.value?.messages ?? []) {
        // Un message déjà traité (Meta renvoie parfois) : ignoré, pas deux réponses.
        if (m.id) {
          const vus: string[] = (await lireEtat(s, "messages_vus"))?.ids ?? [];
          if (vus.includes(m.id)) continue;
          await ecrireEtat(s, "messages_vus", { ids: [...vus, m.id].slice(-40) });
        }
        try { await recevoir(s, m); } catch (e) { console.error("qg recevoir", e); }
      }
      // Message non remis (fenêtre fermée, image illisible…) : Meta le dit APRÈS coup, ici.
      for (const st of changement.value?.statuses ?? []) {
        if (st.status !== "failed") continue;
        const e = st.errors?.[0];
        const erreur = `non remis : ${e?.code ?? "?"} ${e?.title ?? ""} ${e?.error_data?.details ?? ""}`.trim().slice(0, 400);
        try {
          const { data: d } = await s.from("qg_demandes").update({ whatsapp_erreur: erreur, ...(e?.code === 131047 ? { whatsapp_envoye_le: null } : {}) })
            .eq("whatsapp_message_id", st.id).select("id, titre, societe").maybeSingle();
          await activite(s, { societe: d?.societe ?? "lpcs", equipe: "direction", agent: "co-ceo", genre: "attention", demande: d?.id ?? null, message: `WhatsApp n'a pas remis ${d ? `« ${d.titre} »` : "un message"} : ${erreur}` });
        } catch (x) { console.error("qg statut", x); }
      }
    }
  }
}
