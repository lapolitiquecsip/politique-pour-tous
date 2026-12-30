import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * Lien « WhatsApp en un geste » de la prospection DAEDALUS (30/12/2026).
 *   GET ?c=<id du commerce> → ouvre la discussion avec le message déjà écrit, et note le message. RIEN n'est envoyé ici : c'est Hippolyte qui appuie.
 * Liens reçus chaque matin sur WhatsApp ou ouverts depuis DAEDALUS. L'identifiant est impossible à deviner. Déploiement : --no-verify-jwt.
 */
const dire = (t: string, status = 200) => new Response(t, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
const JOUR = 864e5;

Deno.serve(async (req) => {
  const c = new URL(req.url).searchParams.get("c") ?? "";
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(c)) return dire("Lien incomplet.", 404);
  if (req.method !== "GET") return dire("");
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
    const { data: x, error } = await db.from("prosp_contacts").select("id,entreprise,statut,suivi,appels").eq("id", c).maybeSingle(); if (error) throw error;
    const wa = x?.suivi?.wa ?? {};
    if (!x || !/^33[67]\d{8}$/.test(wa.num ?? "") || !wa.texte) return dire("Pas de message prêt pour ce commerce.", 404);
    if (["desinscrit", "pas_interesse", "ecarte"].includes(x.statut)) return dire(`${x.entreprise} ne veut plus être contacté : rien à envoyer.`);
    const { data: non, error: e1 } = await db.from("prosp_refus").select("email").eq("email", "tel:" + wa.num.slice(-9)).maybeSingle(); if (e1) throw e1;
    if (non) return dire(`${x.entreprise} a demandé à ne plus être contacté : rien à envoyer.`);
    const deja = (x.appels ?? []).filter((a: { issue?: string }) => a.issue === "whatsapp"), der = deja.at(-1);
    if (wa.canal === "sms") return new Response(null, { status: 302, headers: { Location: "https://daedalus-interne.vercel.app/?onglet=whatsapp", "Cache-Control": "no-store" } });   // pas sur WhatsApp : le SMS est prêt dans DAEDALUS
    // Rouvrir le lien dans les deux jours redonne le même message ; après, c'est la relance, une seule fois.
    const encore = der && Date.now() - Date.parse(der.le) < 2 * JOUR, etape = encore ? deja.length : deja.length + 1;
    if (etape > 2) return dire(`${x.entreprise} a déjà reçu un message et une relance : on n'insiste pas.`);
    // Les robots d'aperçu (WhatsApp prépare une vignette du lien) ne comptent pas comme une ouverture.
    if (!encore && !/whatsapp|facebook|bot|crawl|preview|curl/i.test(req.headers.get("user-agent") ?? "")) {
      const { error: e2 } = await db.from("prosp_contacts").update({ appels: [...(x.appels ?? []), { le: new Date().toISOString(), issue: "whatsapp", par: "Hippolyte", note: etape === 2 ? "relance" : undefined }], maj_le: new Date().toISOString(), maj_par: "Hippolyte" }).eq("id", x.id); if (e2) throw e2;
    }
    return new Response(null, { status: 302, headers: { Location: `https://wa.me/${wa.num}?text=${encodeURIComponent(etape === 2 ? wa.relance : wa.texte)}`, "Cache-Control": "no-store" } });
  } catch (e) { console.error(`wa : ${(e as Error).message}`); return dire("Indisponible, réessaie dans une minute.", 500); }
});
