import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * E-mail de bienvenue d'un COMPTE GRATUIT (audit conversion, 15/12/2026).
 *
 * Avant, un compte créé ne recevait rien : l'inscription était la fin du parcours. Cet e-mail
 * dit ce que le compte gratuit donne VRAIMENT (le brief du samedi, un élu suivi, la présidentielle)
 * et la seule chose qui reste à faire, selon où en est la personne :
 *   - brief pas encore activé → bouton « Activer mon brief » (/mon-brief) ;
 *   - brief activé sans élu suivi → bouton « Trouver mon député » ;
 *   - brief activé + élu suivi → « Votre premier brief arrive samedi ».
 * Une mention de l'essai Premium (7 jours, carte demandée, rien prélevé pendant l'essai) en bas.
 *
 * Appelée par le site, connecté (jeton de la personne) : une seule fois par compte, grâce à
 * profiles.bienvenue_envoyee_le posée dans la même requête qui la vérifie vide. Seulement pour un
 * compte de moins de 3 jours (les anciens membres n'en reçoivent pas), et jamais pour un abonné
 * ou un accès offert (ils ont déjà l'e-mail de confirmation de leur offre).
 *
 * Déploiement : supabase functions deploy bienvenue --no-verify-jwt
 * Test : POST {"test_email": "..."} avec la clé service (n'écrit rien, envoie l'aperçu à l'adresse).
 */

const SITE = "https://lapolitiquecestsimple.fr";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Etat = { brief: boolean; depute: { nom: string; slug: string } | null; ville: string | null };

function composer(etat: Etat) {
  const action = !etat.brief
    ? { titre: "Il vous reste une étape : activer votre brief", texte: "Indiquez votre code postal et vos sujets (1 minute). Chaque samedi, vous recevrez l'essentiel de la semaine politique, expliqué simplement.", bouton: "Activer mon brief du samedi", lien: `${SITE}/mon-brief/?via=bienvenue` }
    : !etat.depute
      ? { titre: "Votre brief est activé", texte: "Dernière chose utile : suivez votre député. Ses votes de la semaine apparaîtront dans votre brief.", bouton: "Trouver mon député", lien: `${SITE}/deputes/?via=bienvenue` }
      : { titre: "Votre premier brief arrive samedi", texte: `Vous y trouverez les votes de ${esc(etat.depute.nom)}, les textes adoptés sur vos sujets et les nouvelles de la présidentielle.`, bouton: `Voir la fiche de ${esc(etat.depute.nom)}`, lien: `${SITE}/deputes/${encodeURIComponent(etat.depute.slug)}/?via=bienvenue` };

  const atouts = [
    ["📬", "Mon brief politique, chaque samedi", "Les lois adoptées, les votes de vos élus et l'actualité de la semaine, en 5 minutes de lecture."],
    ["🏛️", "Un élu suivi gratuitement", "Ses votes à l'Assemblée ou au Sénat, expliqués dans votre brief."],
    ["🗳️", "La présidentielle 2027", "Les candidats, leurs programmes et les derniers sondages, avec leurs sources."],
  ];

  const html = `<!DOCTYPE html><html lang="fr"><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
<div style="max-width:600px;margin:0 auto;padding:24px 16px">
  <div style="background:#0f172a;border-radius:16px 16px 0 0;padding:28px 28px 24px">
    <div style="font-size:12px;font-weight:bold;letter-spacing:2px;color:#f87171;text-transform:uppercase">La Politique, c'est simple</div>
    <h1 style="margin:10px 0 0;font-size:26px;line-height:1.2;color:#ffffff">Bienvenue !</h1>
    <p style="margin:10px 0 0;font-size:15px;line-height:1.5;color:#cbd5e1">Votre compte gratuit est créé. Voici ce qu'il vous donne, sans carte bancaire et sans limite de durée.</p>
  </div>
  <div style="background:#ffffff;padding:24px 28px">
    ${atouts.map(([e, t, d]) => `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 14px"><tr>
      <td style="width:40px;vertical-align:top;font-size:24px">${e}</td>
      <td style="vertical-align:top"><div style="font-weight:bold;font-size:15px">${t}</div><div style="font-size:14px;line-height:1.5;color:#475569;margin-top:2px">${d}</div></td>
    </tr></table>`).join("")}
    <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:20px;margin-top:8px">
      <div style="font-weight:bold;font-size:17px;color:#991b1b">${action.titre}</div>
      <p style="margin:6px 0 16px;font-size:14px;line-height:1.5;color:#334155">${action.texte}</p>
      <a href="${action.lien}" style="display:inline-block;background:#dc2626;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 22px;border-radius:999px">${action.bouton}</a>
    </div>
    <div style="margin-top:22px;padding-top:18px;border-top:1px solid #e2e8f0;font-size:13px;line-height:1.55;color:#475569">
      <strong style="color:#0f172a">Envie d'aller plus loin ?</strong> Premium ajoute les alertes dès qu'un texte ou un vote vous concerne, autant d'élus suivis que vous voulez et l'analyse détaillée de chaque loi.
      7 jours d'essai gratuit (carte demandée, rien n'est prélevé pendant l'essai), puis 3,99 € par mois, sans engagement.
      <a href="${SITE}/premium/?via=bienvenue" style="color:#b45309;font-weight:bold">Voir Premium</a>
    </div>
  </div>
  <div style="background:#ffffff;border-radius:0 0 16px 16px;padding:0 28px 22px;font-size:12px;line-height:1.5;color:#94a3b8">
    Un site indépendant, sans parti, construit à partir des sources officielles (Assemblée nationale, Sénat, Journal officiel).<br>
    Vous recevez cet e-mail une seule fois, parce que vous venez de créer votre compte. <a href="${SITE}/dashboard/#preferences" style="color:#94a3b8">Gérer mes e-mails</a>
  </div>
</div></body></html>`;

  const text = `Bienvenue sur La Politique, c'est simple !

Votre compte gratuit vous donne :
- Mon brief politique, chaque samedi : lois adoptées, votes de vos élus, actualité de la semaine.
- Un élu suivi gratuitement.
- La présidentielle 2027 : candidats, programmes, sondages sourcés.

${action.titre}
${action.texte.replace(/&amp;/g, "&")}
${action.lien}

Premium : alertes immédiates, élus illimités, analyse détaillée des lois. 7 jours d'essai (carte demandée, rien prélevé pendant l'essai), puis 3,99 €/mois sans engagement : ${SITE}/premium/?via=bienvenue
`;
  const sujet = etat.brief ? "Bienvenue : votre brief politique arrive samedi" : "Bienvenue : une étape pour recevoir votre brief politique";
  return { html, text, sujet };
}

async function envoyer(to: string, m: { html: string; text: string; sujet: string }) {
  const cle = Deno.env.get("RESEND_API_KEY");
  if (!cle) throw new Error("RESEND_API_KEY absente");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "La Politique C'est Simple <brief@lapolitiquecestsimple.fr>", to: [to], subject: m.sujet, html: m.html, text: m.text }),
  });
  if (!r.ok) throw new Error(`Resend HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "méthode non autorisée" }, 405);
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, service, { auth: { persistSession: false } });
  try {
    const jeton = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const corps = await req.json().catch(() => ({}));

    // Aperçu (clé service seulement) : envoie les 3 variantes à une adresse, n'écrit rien.
    if (jeton === service && corps.test_email) {
      const dep = { nom: "Votre député", slug: "" };
      for (const e of [{ brief: false, depute: null, ville: null }, { brief: true, depute: null, ville: "Lyon" }, { brief: true, depute: dep, ville: "Lyon" }] as Etat[]) {
        const m = composer(e);
        await envoyer(String(corps.test_email), { ...m, sujet: `[TEST] ${m.sujet}` });
      }
      return json({ ok: true, test: 3 });
    }

    const { data: u } = await admin.auth.getUser(jeton);
    const user = u?.user;
    if (!user?.email) return json({ ok: false, raison: "non connecté" }, 401);
    if (Date.now() - new Date(user.created_at).getTime() > 3 * 864e5) return json({ ok: false, raison: "compte ancien" });

    const { data: profil } = await admin.from("profiles").select("subscription_tier, niveau_offert, bienvenue_envoyee_le").eq("id", user.id).maybeSingle();
    if (!profil) return json({ ok: false, raison: "pas de profil" });
    if (profil.bienvenue_envoyee_le) return json({ ok: false, raison: "déjà envoyé" });
    if (["pro", "elite"].includes(profil.subscription_tier) || profil.niveau_offert) return json({ ok: false, raison: "abonné" });

    // Verrou : la date posée seulement si elle était vide ; un second appel simultané ne trouve rien.
    const { data: pris } = await admin.from("profiles").update({ bienvenue_envoyee_le: new Date().toISOString() })
      .eq("id", user.id).is("bienvenue_envoyee_le", null).select("id");
    if (!pris?.length) return json({ ok: false, raison: "déjà envoyé" });

    const [{ data: prefs }, { data: suivi }] = await Promise.all([
      admin.from("user_preferences").select("brief_consenti_le, city").eq("user_id", user.id).maybeSingle(),
      admin.from("user_follows").select("deputy_id").eq("user_id", user.id).not("deputy_id", "is", null).limit(1),
    ]);
    let depute: Etat["depute"] = null;
    if (suivi?.[0]?.deputy_id) {
      const { data: d } = await admin.from("deputies").select("first_name, last_name, slug").eq("id", suivi[0].deputy_id).maybeSingle();
      if (d?.slug) depute = { nom: `${d.first_name} ${d.last_name}`.trim(), slug: d.slug };
    }
    const etat: Etat = { brief: !!prefs?.brief_consenti_le, depute, ville: prefs?.city || null };
    try {
      await envoyer(user.email, composer(etat));
    } catch (e) {
      // Envoi raté : on libère le verrou pour qu'une prochaine visite réessaie.
      await admin.from("profiles").update({ bienvenue_envoyee_le: null }).eq("id", user.id);
      throw e;
    }
    await admin.from("site_events").insert({ kind: "action", name: "bienvenue_envoyee", path: etat.brief ? "brief" : "sans_brief" }).then(() => {}, () => {});
    return json({ ok: true, brief: etat.brief, depute: !!depute });
  } catch (e) {
    console.error("bienvenue :", (e as Error).message);
    return json({ error: "échec" }, 500);
  }
});
