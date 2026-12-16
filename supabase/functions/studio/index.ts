import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "https://esm.sh/jose@5.9.6";

/**
 * Studio DAEDALUS (16/12/2026, « go le studio dans DAEDALUS ») : voir les vidéos motion design et demander une correction ciblée.
 *   GET                                               → { videos: { lpcs: [...], chinois: [...] }, demandes: [...] }
 *   POST { action: "corriger", projet, source, demande } → ajoute une demande « a_faire » (table studio_demandes, 17/12)
 *   POST { action: "annuler", id }                    → retire une demande pas encore commencée
 * Le serveur (minuterie lpcs-studio-corrections, toutes les 3 min, ~/lpcs/systeme/studio.py) fait la correction :
 * rédacteur (Opus LPCS / Sonnet Chinois) sur la vidéo actuelle + la demande, mêmes vérificateurs que la nuit, voix
 * réutilisée si le texte dit ne change pas, rendu, « version n » sur WhatsApp. Rien n'est publié : Hippolyte poste à la main.
 * ACCÈS : équipe connectée à DAEDALUS (jeton Firebase vérifié) ou clé service. Déploiement : --no-verify-jwt.
 */
const EQUIPE: Record<string, string> = { "hippolytebelyaev74@gmail.com": "Hippolyte", "gabrielkenabruno@gmail.com": "Gabriel" };
const PROJET = "daedalus-interne";
const CLES = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, x-qui", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const SOURCES: Record<string, RegExp> = { lpcs: /^lpcs-video:\d{4}-\d{2}-\d{2}$/, chinois: /^chinois:jour-\d{2,3}$/ };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const cleService = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  let qui = "";
  if (jeton && jeton === cleService) qui = req.headers.get("x-qui") ?? "IA";
  else {
    try {
      const { payload } = await jwtVerify(jeton, CLES, { issuer: `https://securetoken.google.com/${PROJET}`, audience: PROJET });
      const email = String(payload.email ?? "").toLowerCase();
      if (!payload.email_verified || !EQUIPE[email]) return json({ erreur: "réservé à l'équipe" }, 403);
      qui = EQUIPE[email];
    } catch { return json({ erreur: "connexion DAEDALUS requise" }, 401); }
  }
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", cleService, { auth: { persistSession: false } });
  try {
    if (req.method === "GET") {
      const videos: Record<string, unknown[]> = {};
      for (const compte of ["lpcs", "chinois"]) {
        const { data, error } = await db.from("contenus").select("id,compte,source,numero,jour,titre,format,duree_s,etape,fichiers,legende,controle,maj_le")
          .eq("compte", compte).not("fichiers", "is", null).order("jour", { ascending: false }).order("maj_le", { ascending: false }).limit(30);
        if (error) throw new Error(error.message);
        videos[compte] = (data ?? []).filter((c: any) => SOURCES[compte].test(c.source) && c.fichiers?.video).slice(0, 12).map((c: any) => ({
          source: c.source, jour: c.jour, numero: c.numero, titre: c.titre, format: c.format, duree_s: c.duree_s, etape: c.etape, legende: c.legende,
          video: c.fichiers.video, whatsapp: c.fichiers.whatsapp ?? null, version: c.fichiers.version ?? 1, maj_le: c.maj_le,
          // Le studio ne corrige que les vidéos du nouveau moteur (LPCS : toutes ; Chinois : moteur v2, à partir du 17/12).
          corrigeable: compte === "lpcs" || c.controle?.moteur === "v2",
        }));
      }
      const { data: dem, error: e2 } = await db.from("studio_demandes").select("*").order("cree_le", { ascending: false }).limit(40);
      if (e2) throw new Error(e2.message);
      const demandes = dem ?? [];
      return json({ videos, demandes });
    }
    const corps = await req.json().catch(() => ({}));
    if (corps.action === "corriger") {
      const projet = String(corps.projet ?? ""), source = String(corps.source ?? ""), demande = String(corps.demande ?? "").trim().replace(/\s+/g, " ");
      if (!SOURCES[projet] || !SOURCES[projet].test(source)) return json({ erreur: "vidéo inconnue" }, 400);
      if (demande.length < 3 || demande.length > 600) return json({ erreur: "décris la correction en une ou deux phrases (600 caractères au plus)" }, 400);
      const { data: c } = await db.from("contenus").select("titre,jour,controle").eq("source", source).maybeSingle();
      if (!c) return json({ erreur: "vidéo introuvable" }, 404);
      if (projet === "chinois" && (c as any).controle?.moteur !== "v2") return json({ erreur: "vidéo faite par l'ancien moteur : le studio corrige les vidéos du nouveau moteur (à partir du 17/12)" }, 400);
      const { data: ouv, error: e3 } = await db.from("studio_demandes").select("source").in("statut", ["a_faire", "en_cours"]);
      if (e3) throw new Error(e3.message);
      const ouvertes = ouv ?? [];
      if (ouvertes.length >= 5) return json({ erreur: "5 corrections déjà en attente : attends qu'elles soient faites" }, 429);
      if (ouvertes.some((d) => d.source === source)) return json({ erreur: "une correction de cette vidéo est déjà en cours : attends la nouvelle version, puis demande la suite" }, 409);
      const { data: d, error: e4 } = await db.from("studio_demandes").insert({ projet, source, titre: c.titre ?? null, jour: c.jour ?? null, demande, par: qui }).select().single();
      if (e4) return e4.code === "23505" ? json({ erreur: "une correction de cette vidéo est déjà en cours : attends la nouvelle version, puis demande la suite" }, 409) : json({ erreur: e4.message }, 500);
      return json({ ok: true, demande: d });
    }
    if (corps.action === "annuler") {
      // Mise à jour conditionnelle : si le serveur l'a prise entre-temps, rien n'est annulé (aucune course possible).
      const { data: d, error: e5 } = await db.from("studio_demandes").update({ statut: "annulee", maj_le: new Date().toISOString() })
        .eq("id", String(corps.id ?? "")).eq("statut", "a_faire").select("id");
      if (e5) return json({ erreur: "demande introuvable" }, 404);
      if (!d?.length) return json({ erreur: "trop tard : la correction a déjà commencé (ou demande introuvable)" }, 409);
      return json({ ok: true });
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) {
    return json({ erreur: String((e as Error).message ?? e).slice(0, 300) }, 500);
  }
});
