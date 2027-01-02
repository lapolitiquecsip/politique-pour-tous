import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { filtrer, type Unite, type Verdict } from "./filtrer.ts";

/**
 * Sortie du sas des e-mails (02/01/2027) : envoie les e-mails dont chaque information a son verdict, débarrassés de ce qui
 * est faux ou non confirmé. Après 90 minutes sans contrôle, l'e-mail part sans aucun texte d'IA (titres et liens).
 * Appelée par le serveur (clé service) et par pg_cron (x-qg-token). Le contrôle : backend, src/lib/sas.ts.
 *
 * Déploiement : supabase functions deploy sas-mails --no-verify-jwt
 */
const env = (k: string) => Deno.env.get(k) ?? "";
const DELAI_MAX = 90 * 60e3, ESSAIS_MAX = 5;

Deno.serve(async (req) => {
  const service = env("SUPABASE_SERVICE_ROLE_KEY");
  const permis = (service && req.headers.get("authorization") === `Bearer ${service}`) || (env("QG_TOKEN") && req.headers.get("x-qg-token") === env("QG_TOKEN"));
  if (!permis) return new Response("interdit", { status: 403 });
  const s = createClient(env("SUPABASE_URL"), service);
  const debut = Date.now();
  const bloque = new Date(Date.now() - 5 * 60e3).toISOString();
  const { data, error } = await s.from("mails_sas").select("*").or(`statut.eq.a_verifier,and(statut.eq.envoi,maj_le.lt.${bloque})`).order("cree_le").limit(60);
  if (error) return Response.json({ erreur: error.message }, { status: 500 });
  const r = { envoyes: 0, vides: 0, attente: 0, echecs: 0, sans_controle: 0 };
  for (const m of data ?? []) {
    if (Date.now() - debut > 50_000) break;   // la suite au passage suivant
    const unites = m.unites as Unite[];
    const verdicts = new Map<string, Verdict>();
    for (let i = 0; i < unites.length; i += 150) {
      const { data: v, error: e } = await s.from("mails_verdicts").select("h, titre, segments").in("h", unites.slice(i, i + 150).map((u) => u.h));
      if (e) return Response.json({ erreur: e.message }, { status: 500 });
      for (const x of v ?? []) verdicts.set(x.h, x as Verdict);
    }
    const complet = unites.every((u) => verdicts.has(u.h));
    if (!complet && Date.now() - Date.parse(m.cree_le) < DELAI_MAX) { r.attente++; continue; }
    // Réservé avant l'envoi : deux passages simultanés n'envoient pas deux fois.
    const { data: pris } = await s.from("mails_sas").update({ statut: "envoi", essais: m.essais + 1, maj_le: new Date().toISOString() }).eq("id", m.id).eq("statut", m.statut).eq("maj_le", m.maj_le).select("id").maybeSingle();
    if (!pris) continue;
    const f = filtrer(m.html ?? "", m.sujet, unites, verdicts);
    const fin = (statut: string, plus: Record<string, unknown> = {}) => s.from("mails_sas").update({ statut, maj_le: new Date().toISOString(), bilan: { ...f.bilan, complet, ...plus }, ...(statut === "a_verifier" ? {} : { html: null, destinataire: "" }) }).eq("id", m.id);
    if (!f.bilan.gardes) { await fin("vide"); r.vides++; continue; }
    const entetes: Record<string, string> = m.desabo ? { "List-Unsubscribe": `<${m.desabo}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : {};
    const rep = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json", "Idempotency-Key": `sas-${m.id}` },
      body: JSON.stringify({ from: m.expediteur, to: m.destinataire, subject: f.sujet, html: f.html, ...(m.desabo ? { headers: entetes } : {}) }),
      signal: AbortSignal.timeout(20_000),
    }).catch(() => null);
    if (rep?.ok) { await fin("envoye"); r.envoyes++; if (!complet) r.sans_controle++; }
    else {
      const detail = rep ? `HTTP ${rep.status} ${(await rep.text()).slice(0, 200)}` : "réseau";
      console.error(`[Sas] envoi refusé : ${detail}`);
      await fin(m.essais + 1 >= ESSAIS_MAX ? "echec" : "a_verifier", { erreur: detail });
      r.echecs++;
    }
    await new Promise((ok) => setTimeout(ok, 600));   // débit de Resend
  }
  return Response.json(r);
});
