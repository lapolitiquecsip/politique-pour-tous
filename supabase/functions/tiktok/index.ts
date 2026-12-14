import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * TikTok (09/12/2026, demande d'Hippolyte : « brancher TikTok pour qu'on puisse poster automatiquement ») — connexion
 * du compte (OAuth « Login Kit ») et jeton toujours valide pour l'API de publication (Content Posting API).
 *
 *   POST ?action=lien    → { url } : le lien de connexion, valable 1 h (état aléatoire anti-détournement).
 *   GET  ?code=&state=   → retour de TikTok : échange du code, jetons rangés dans jetons_reseaux (plateforme « tiktok »),
 *                          compte rendu WhatsApp (qg_messages).
 *   POST ?action=jeton   → { jeton, scopes, compte, open_id } : jeton d'accès (24 h) rafraîchi au besoin (jeton de
 *                          rafraîchissement : 365 jours). Les secrets de l'application ne quittent jamais cette fonction.
 *   POST ?action=etat    → état de la connexion, sans jeton.
 *   GET  ?action=lien_whatsapp&compte=chinois → envoie le lien de connexion sur le WhatsApp d'Hippolyte (bouton de
 *                          DAEDALUS) ; le lien ne va qu'à lui, il ne sort jamais dans la réponse.
 *
 * Plusieurs comptes (14/12/2026, l'analyste) : `compte` = « lpcs » (par défaut, publication des reels, ligne
 * « tiktok » de jetons_reseaux) ou « chinois » (@chinois_chaque_jour, lecture des statistiques pour l'analyste,
 * ligne « tiktok_chinois »). Droits demandés par compte : TIKTOK_SCOPES (lpcs) et TIKTOK_SCOPES_ANALYSE (chinois).
 *
 * Appels internes (POST) : clé « service » de Supabase en Authorization (celle du backend), vérifiée en lisant une
 * table fermée au public. Redirection à déclarer dans l'application TikTok (page public/tiktok/ du site, qui renvoie ici) :
 *   https://lapolitiquecestsimple.fr/tiktok/
 * Secrets : TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET (supabase secrets set …) ; TIKTOK_SCOPES facultatif.
 * Déploiement : supabase functions deploy tiktok --no-verify-jwt (TikTok revient sans jeton Supabase).
 */

const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const API = "https://open.tiktokapis.com/v2";
// Adresse de retour déclarée chez TikTok : sur le domaine du site (vérifié), qui renvoie ici code et état.
const REDIRECTION = env("TIKTOK_REDIRECTION", "https://lapolitiquecestsimple.fr/tiktok/");
const SCOPES = env("TIKTOK_SCOPES", "user.info.basic,video.upload,video.publish");
// Lecture des statistiques (Display API) : profil, abonnés, likes, vidéos et leurs chiffres.
const SCOPES_ANALYSE = env("TIKTOK_SCOPES_ANALYSE", "user.info.basic,user.info.profile,user.info.stats,video.list");
const COMPTES: Record<string, { plateforme: string; scopes: string; nom: string }> = {
  lpcs: { plateforme: "tiktok", scopes: SCOPES, nom: "La Politique c'est Simple" },
  chinois: { plateforme: "tiktok_chinois", scopes: SCOPES_ANALYSE, nom: "Chinois chaque jour" },
};
const compteDe = (v: string | null) => COMPTES[v ?? "lpcs"] ? (v ?? "lpcs") : null;

const db = (): SupabaseClient => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json" } });
const page = (texte: string, status = 200) => new Response(texte, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

/** La clé envoyée est-elle une clé « service » ? (le format des clés change : on la juge à ce qu'elle peut lire). */
async function cleService(req: Request): Promise<boolean> {
  const cle = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!cle) return false;
  if (cle === env("SUPABASE_SERVICE_ROLE_KEY")) return true;
  const c = createClient(env("SUPABASE_URL"), cle, { auth: { persistSession: false } });
  const { data, error } = await c.from("jetons_reseaux").select("plateforme").limit(1);
  return !error && (data?.length ?? 0) > 0;   // table fermée au public (RLS) : seule une clé service y lit une ligne
}

async function jetons(corps: Record<string, string>) {
  const r = await fetch(`${API}/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" },
    body: new URLSearchParams({ client_key: env("TIKTOK_CLIENT_KEY"), client_secret: env("TIKTOK_CLIENT_SECRET"), ...corps }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`TikTok jeton : ${j.error ?? r.status} ${j.error_description ?? ""}`.trim());
  return j as { access_token: string; expires_in: number; open_id: string; refresh_token: string; refresh_expires_in: number; scope: string };
}

async function ranger(s: SupabaseClient, j: Awaited<ReturnType<typeof jetons>>, compte?: string, plateforme = "tiktok") {
  const maintenant = Date.now();
  const { error } = await s.from("jetons_reseaux").upsert({
    plateforme, jeton: j.access_token, compte: compte ?? null,
    expire_le: new Date(maintenant + j.expires_in * 1000).toISOString(),
    rafraichir: j.refresh_token, rafraichir_expire_le: new Date(maintenant + j.refresh_expires_in * 1000).toISOString(),
    details: { open_id: j.open_id, scopes: j.scope }, maj_le: new Date().toISOString(),
  });
  if (error) throw new Error(`jetons_reseaux : ${error.message}`);
}

async function nomDuCompte(jeton: string): Promise<string | undefined> {
  const r = await fetch(`${API}/user/info/?fields=open_id,display_name`, { headers: { Authorization: `Bearer ${jeton}` } });
  const j = await r.json().catch(() => ({}));
  return j?.data?.user?.display_name || undefined;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const s = db();

  // Bouton « Connecter TikTok » de DAEDALUS : le lien part sur le WhatsApp d'Hippolyte, jamais dans la réponse.
  if (req.method === "GET" && url.searchParams.get("action") === "lien_whatsapp") {
    const cle = compteDe(url.searchParams.get("compte"));
    const entetes = { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" };
    if (!cle) return new Response(JSON.stringify({ erreur: "compte inconnu" }), { status: 400, headers: entetes });
    if (!env("TIKTOK_CLIENT_KEY") || !env("TIKTOK_CLIENT_SECRET"))
      return new Response(JSON.stringify({ ok: false, raison: "appli TikTok pas encore créée (secrets absents)" }), { headers: entetes });
    // Un lien encore valable depuis moins de 10 minutes : on ne renvoie rien (pas de rafale de messages).
    const { data: e } = await s.from("qg_etat").select("valeur").eq("cle", "tiktok_oauth").maybeSingle();
    const v: any = e?.valeur ?? {};
    if (v.compte === cle && v.cree_le && Date.now() - Date.parse(v.cree_le) < 600e3)
      return new Response(JSON.stringify({ ok: true, deja: true }), { headers: entetes });
    const state = crypto.randomUUID().replace(/-/g, "");
    await s.from("qg_etat").upsert({ cle: "tiktok_oauth", valeur: { state, compte: cle, cree_le: new Date().toISOString(), expire_le: new Date(Date.now() + 3600e3).toISOString() }, maj_le: new Date().toISOString() });
    const q = new URLSearchParams({ client_key: env("TIKTOK_CLIENT_KEY"), scope: COMPTES[cle].scopes, response_type: "code", redirect_uri: REDIRECTION, state });
    await s.from("qg_messages").insert({
      agent: "tiktok", equipe: "marketing", societe: cle === "chinois" ? "daedalus" : "lpcs",
      texte: `🔗 Connexion TikTok « ${COMPTES[cle].nom} » : ouvre ce lien sur ton téléphone, connecte-toi au BON compte TikTok, puis « Autoriser » (valable 1 h).\nhttps://www.tiktok.com/v2/auth/authorize/?${q}`,
    });
    return new Response(JSON.stringify({ ok: true }), { headers: entetes });
  }

  // Retour de TikTok après « Autoriser ».
  if (req.method === "GET") {
    const code = url.searchParams.get("code"), state = url.searchParams.get("state");
    if (url.searchParams.get("error")) return page(`TikTok a refusé la connexion : ${url.searchParams.get("error_description") ?? url.searchParams.get("error")}`, 400);
    if (!code || !state) return page("La politique, c'est Simple — connexion TikTok. Rien à faire ici.");
    const { data: e } = await s.from("qg_etat").select("valeur").eq("cle", "tiktok_oauth").maybeSingle();
    const attendu: any = e?.valeur ?? {};
    const cle = compteDe(attendu.compte ?? "lpcs") ?? "lpcs", cfg = COMPTES[cle];
    if (!attendu.state || attendu.state !== state || Date.parse(attendu.expire_le) < Date.now()) return page("Lien de connexion expiré ou inconnu : redemande-le.", 403);
    try {
      const j = await jetons({ code, grant_type: "authorization_code", redirect_uri: REDIRECTION });
      const compte = await nomDuCompte(j.access_token);
      await ranger(s, j, compte, cfg.plateforme);
      await s.from("qg_etat").delete().eq("cle", "tiktok_oauth");
      await s.from("qg_messages").insert({
        agent: "tiktok", equipe: "marketing", societe: cle === "chinois" ? "daedalus" : "lpcs",
        texte: cle === "chinois"
          ? `🎵 TikTok « ${cfg.nom} » connecté (compte « ${compte ?? "?"} »). L'analyste lit maintenant tes statistiques toutes les 20 minutes : il verra seul chaque nouveau post et l'analysera.`
          : `🎵 TikTok connecté : compte « ${compte ?? "?"} ». Droits accordés : ${j.scope}.\nLes reels que tu valides (✅) partiront aussi sur TikTok${/video\.publish/.test(j.scope) ? "" : " en brouillon (boîte de réception TikTok : tu n'as qu'à appuyer sur Publier)"}.`,
      });
      return page(`TikTok est connecté (${compte ?? "compte"}). Tu peux fermer cette page.`);
    } catch (err) {
      return page(`Connexion TikTok impossible : ${(err as Error).message}`, 500);
    }
  }

  if (req.method !== "POST") return page("méthode", 405);
  if (!(await cleService(req))) return page("interdit", 403);
  const action = url.searchParams.get("action");
  const cle = compteDe(url.searchParams.get("compte"));
  if (!cle) return json({ erreur: "compte inconnu" }, 400);
  const cfg = COMPTES[cle];

  if (action === "lien") {
    if (!env("TIKTOK_CLIENT_KEY") || !env("TIKTOK_CLIENT_SECRET")) return json({ erreur: "secrets TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET absents" }, 400);
    const state = crypto.randomUUID().replace(/-/g, "");
    await s.from("qg_etat").upsert({ cle: "tiktok_oauth", valeur: { state, compte: cle, cree_le: new Date().toISOString(), expire_le: new Date(Date.now() + 3600e3).toISOString() }, maj_le: new Date().toISOString() });
    const q = new URLSearchParams({ client_key: env("TIKTOK_CLIENT_KEY"), scope: cfg.scopes, response_type: "code", redirect_uri: REDIRECTION, state });
    return json({ url: `https://www.tiktok.com/v2/auth/authorize/?${q}`, redirection: REDIRECTION, scopes: cfg.scopes });
  }

  const { data: ligne } = await s.from("jetons_reseaux").select("*").eq("plateforme", cfg.plateforme).maybeSingle();
  if (action === "etat") {
    return json(ligne ? {
      connecte: true, compte: ligne.compte, scopes: ligne.details?.scopes ?? null, expire_le: ligne.expire_le, rafraichir_expire_le: ligne.rafraichir_expire_le,
      secrets: !!env("TIKTOK_CLIENT_KEY") && !!env("TIKTOK_CLIENT_SECRET"),
    } : { connecte: false, secrets: !!env("TIKTOK_CLIENT_KEY") && !!env("TIKTOK_CLIENT_SECRET"), redirection: REDIRECTION });
  }
  if (action === "jeton") {
    if (!ligne) return json({ erreur: "TikTok pas connecté" }, 404);
    let jeton = ligne.jeton as string;
    // Rafraîchi une heure avant la fin (le jeton d'accès vit 24 h).
    if (!ligne.expire_le || Date.parse(ligne.expire_le) - Date.now() < 3600e3) {
      if (!ligne.rafraichir || Date.parse(ligne.rafraichir_expire_le) < Date.now()) return json({ erreur: "connexion TikTok expirée : refaire le lien" }, 401);
      try {
        const j = await jetons({ grant_type: "refresh_token", refresh_token: ligne.rafraichir });
        await ranger(s, j, ligne.compte ?? undefined, cfg.plateforme);
        jeton = j.access_token;
        ligne.details = { open_id: j.open_id, scopes: j.scope };
      } catch (err) {
        return json({ erreur: (err as Error).message }, 502);
      }
    }
    return json({ jeton, scopes: ligne.details?.scopes ?? "", compte: ligne.compte, open_id: ligne.details?.open_id ?? null });
  }
  return json({ erreur: "action inconnue" }, 400);
});
