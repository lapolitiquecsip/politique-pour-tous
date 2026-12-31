import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "https://esm.sh/jose@5.9.6";

/**
 * Prospection par e-mail de DAEDALUS (24/12/2026). Une campagne = une idée de business.
 *   GET                       → { campagnes, contacts }          GET ?contact=<id> → { messages }
 *   POST { action: "campagne", slug?, champs }                   crée (sans slug) ou modifie une campagne
 *   POST { action: "contact", id, champs }                       statut, notes, rdv_le, a_traiter
 *   POST { action: "appel", id, issue, note?, rappeler_le?, email? }   résultat d'un appel : pas_de_reponse, rappeler, mail, refus, stop, interesse, whatsapp_non_envoye, pas_whatsapp, retour_whatsapp, sms, annuler_resultat
 *   POST { action: "repondre", id, objet, corps }                met une réponse dans la file ; le serveur l'envoie
 * ACCÈS : Hippolyte et Gabriel connectés à DAEDALUS (jeton Firebase). Déploiement : --no-verify-jwt.
 * L'envoi, la lecture des réponses et les relances sont faits par ~/lpcs/prospection sur le serveur : aucun mot de passe ici.
 */
const EQUIPE: Record<string, string> = { "hippolytebelyaev74@gmail.com": "Hippolyte", "gabrielkenabruno@gmail.com": "Gabriel" };
const PROJET = "daedalus-interne";
const CLES = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const STATUTS = ["a_envoyer", "a_appeler", "ecarte", "envoye", "repondu", "interesse", "question", "rdv", "client", "pas_interesse", "desinscrit", "absent", "echec", "sans_reponse"];
const FINIS = ["a_appeler", "ecarte", "interesse", "question", "rdv", "client", "pas_interesse", "desinscrit"];
const texte = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const slugDe = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  let qui = "";
  try {
    const { payload } = await jwtVerify((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), CLES, { issuer: `https://securetoken.google.com/${PROJET}`, audience: PROJET });
    const email = String(payload.email ?? "").toLowerCase();
    if (!payload.email_verified || !EQUIPE[email]) return json({ erreur: "réservé à l'équipe" }, 403);
    qui = EQUIPE[email];
  } catch { return json({ erreur: "connexion DAEDALUS requise" }, 401); }
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
  const maj = { maj_le: new Date().toISOString(), maj_par: qui };
  try {
    if (req.method === "GET") {
      const contact = new URL(req.url).searchParams.get("contact");
      if (contact) {
        const { data, error } = await db.from("prosp_messages").select("id,sens,objet,corps,le,erreur,par").eq("contact", contact).order("le"); if (error) throw error;
        return json({ messages: data });
      }
      const { data: campagnes, error } = await db.from("prosp_campagnes").select("*").order("cree_le"); if (error) throw error;
      const contacts: unknown[] = [];
      for (let i = 0; i < 10000; i += 1000) {
        const { data, error: e } = await db.from("prosp_contacts").select("*").order("a_traiter", { ascending: false }).order("maj_le", { ascending: false }).order("id").range(i, i + 999); if (e) throw e;
        contacts.push(...data); if (data.length < 1000) break;
      }
      return json({ maj_le: maj.maj_le, campagnes, contacts });
    }
    const b = await req.json().catch(() => ({}));
    if (b.action === "campagne") {
      const c = b.champs ?? {}, o: Record<string, unknown> = { ...maj };
      if ("nom" in c) o.nom = texte(c.nom, 80); if ("emoji" in c) o.emoji = texte(c.emoji, 8); if ("idee" in c) o.idee = texte(c.idee, 3000); if ("lien_rdv" in c) o.lien_rdv = /^https:\/\//.test(c.lien_rdv) ? texte(c.lien_rdv, 300) : null;
      if ("par_jour" in c) o.par_jour = Math.max(1, Math.min(60, Math.round(Number(c.par_jour)) || 15));
      if ("dispos" in c) o.dispos = texte(c.dispos, 300) || null;
      if (Array.isArray(c.zones)) o.zones = c.zones.map((z: unknown) => texte(z, 60)).filter(Boolean).slice(0, 20);
      if (c.modele && typeof c.modele === "object") o.modele = Object.fromEntries(["objet", "corps", "relance1", "relance2", "presentation", "question", "consigne"].filter(k => k in c.modele).map(k => [k, texte(c.modele[k], 3000)]));
      if (["en_cours", "pause", "terminee", "a_preparer"].includes(c.statut)) o.statut = c.statut;
      if (!b.slug) {
        if (!o.nom || !o.idee) return json({ erreur: "il faut un nom et une idée" }, 400);
        const { data, error } = await db.from("prosp_campagnes").insert({ ...o, slug: slugDe(String(o.nom)), statut: "a_preparer" }).select("*").single();
        return error ? json({ erreur: /duplicate/.test(error.message) ? "un projet porte déjà ce nom" : error.message }, 409) : json(data);
      }
      const { data: avant } = await db.from("prosp_campagnes").select("*").eq("slug", b.slug).single();
      if (o.statut === "en_cours") {
        const m: any = o.modele ?? avant?.modele ?? {}; if (avant?.perso ? !m.presentation || !m.question : !m.objet || !m.corps) return json({ erreur: "le mail n'est pas encore écrit" }, 400);
        if (!avant?.lancee_le) o.lancee_le = maj.maj_le;
      }
      const { data, error } = await db.from("prosp_campagnes").update(o).eq("slug", b.slug).select("*").single();
      return error ? json({ erreur: error.message }, 400) : json(data);
    }
    if (b.action === "contact" && b.id) {
      const c = b.champs ?? {}, o: Record<string, unknown> = { ...maj };
      if (STATUTS.includes(c.statut)) { o.statut = c.statut; if (FINIS.includes(c.statut)) o.prochain_le = null; }
      if ("notes" in c) o.notes = texte(c.notes, 4000); if ("a_traiter" in c) o.a_traiter = !!c.a_traiter;
      // Campagne « perso » : null = l'agent réécrit ce mail au prochain passage ; objet + corps = ta version, envoyée telle quelle.
      if ("perso" in c) {
        const { data: x } = await db.from("prosp_contacts").select("perso,nb_envois").eq("id", b.id).single();
        if (!x || x.nb_envois) return json({ erreur: "ce mail est déjà parti" }, 409);
        if (c.perso === null) o.perso = null;
        else { const objet = texte(c.perso?.objet, 150), corps = texte(c.perso?.corps, 4000); if (!objet || corps.length < 60) return json({ erreur: "objet ou mail trop court" }, 400); o.perso = { ...(x.perso ?? {}), objet, corps, par: qui }; }
      }
      if ("rdv_le" in c) { if (c.rdv_le && !Number.isFinite(Date.parse(c.rdv_le))) return json({ erreur: "date illisible" }, 400); o.rdv_le = c.rdv_le || null; if (c.rdv_le) { o.statut = "rdv"; o.prochain_le = null; o.rappeler_le = null; o.a_traiter = false; } }
      if ("telephone" in c) o.telephone = texte(c.telephone, 30).replace(/[^+\d .]/g, "") || null;
      // Rendez-vous fixé ou déplacé : le serveur confirme, rappelle la veille et envoie la fiche d'appel ; « agenda » = déjà dans le calendrier DAEDALUS.
      if (c.rdv_le || c.agenda) {
        const { data: x } = await db.from("prosp_contacts").select("suivi").eq("id", b.id).single(), { repond_a, ...reste } = (x?.suivi ?? {}) as Record<string, unknown>, wa = reste.wa ? { wa: reste.wa } : {};
        o.suivi = c.rdv_le ? { ...wa, ...(repond_a ? { repond_a } : {}), confirmer: c.confirmer === true, agenda: true } : { ...reste, ...(repond_a ? { repond_a } : {}), agenda: true };
      }
      const { data, error } = await db.from("prosp_contacts").update(o).eq("id", b.id).select("*").single(); if (error) return json({ erreur: error.message }, 400);
      if (data.statut === "desinscrit" && data.email) await db.from("prosp_refus").upsert({ email: data.email.toLowerCase(), motif: `marqué par ${qui}` });
      return json(data);
    }
    if (b.action === "appel" && b.id) {
      const { data: x } = await db.from("prosp_contacts").select("*").eq("id", b.id).single(); if (!x) return json({ erreur: "entreprise introuvable" }, 404);
      // Lien WhatsApp ouvert mais message pas envoyé : on l'efface, le commerce revient dans la liste.
      if (b.issue === "whatsapp_non_envoye") {
        const k = (x.appels ?? []).map((a: { issue?: string }) => a.issue).lastIndexOf("whatsapp"); if (k < 0) return json({ erreur: "aucun message WhatsApp noté" }, 400);
        const { data, error } = await db.from("prosp_contacts").update({ ...maj, appels: x.appels.filter((_: unknown, i: number) => i !== k) }).eq("id", b.id).select("*").single();
        return error ? json({ erreur: error.message }, 400) : json(data);
      }
      // Numéro absent de WhatsApp (30/12/2026) : l'ouverture ne compte pas, et le même message part par SMS. Un SMS compte comme un message WhatsApp (relance, réponses).
      if (["pas_whatsapp", "retour_whatsapp", "sms"].includes(b.issue)) {
        const { data: f } = await db.from("prosp_contacts").select("suivi").eq("id", b.id).single(), suivi = f?.suivi ?? {}, wa = suivi.wa ?? {}, L = (x.appels ?? []) as { issue?: string; le: string; canal?: string }[]; if (!wa.num || !wa.texte) return json({ erreur: "pas de message prêt pour ce commerce" }, 400);
        const recent = (a?: { le: string }) => !!a && Date.now() - Date.parse(a.le) < 2 * 864e5, k = L.map(a => a.issue).lastIndexOf("whatsapp"), o: Record<string, unknown> = { ...maj };
        if (b.issue === "sms") {
          const n = L.filter(a => a.issue === "whatsapp").length; if (recent(L[k])) return json(x); if (n >= 2) return json({ erreur: "déjà un message et une relance : on n'insiste pas" }, 409);
          if (["desinscrit", "pas_interesse", "ecarte"].includes(x.statut)) return json({ erreur: "ce commerce ne veut plus être contacté" }, 409);
          o.appels = [...L, { le: maj.maj_le, issue: "whatsapp", canal: "sms", par: qui, note: n ? "relance" : undefined }];
        } else {
          const { canal: _, ...reste } = wa; o.suivi = { ...suivi, wa: b.issue === "pas_whatsapp" ? { ...reste, canal: "sms" } : reste };
          if (b.issue === "pas_whatsapp" && k >= 0 && recent(L[k]) && L[k].canal !== "sms") o.appels = L.filter((_, i) => i !== k);
        }
        const { data, error } = await db.from("prosp_contacts").update(o).eq("id", b.id).select("*").single();
        return error ? json({ erreur: error.message }, 400) : json(data);
      }
      // Croix ou coche touchée par erreur (30/12/2026) : le commerce redevient « en attente ».
      if (b.issue === "annuler_resultat") {
        const k = (x.appels ?? []).length - 1; if (k < 0 || !["interesse", "refus"].includes(x.appels[k].issue)) return json({ erreur: "rien à annuler" }, 400);
        const precedent = x.appels[k].restauration;
        const { data, error } = await db.from("prosp_contacts").update({ ...maj, appels: x.appels.slice(0, k), statut: STATUTS.includes(x.appels[k].avant) ? x.appels[k].avant : x.nb_envois ? "sans_reponse" : "a_appeler", prochain_le: x.appels[k].prochain ?? null, ...(precedent ? { rappeler_le: precedent.rappeler_le, a_traiter: precedent.a_traiter, repondu_le: precedent.repondu_le, resume: precedent.resume } : x.appels[k].issue === "interesse" && Date.parse(x.repondu_le) === Date.parse(x.appels[k].le) ? { repondu_le: null, resume: null, a_traiter: false } : {}) }).eq("id", b.id).select("*").single();
        return error ? json({ erreur: error.message }, 400) : json(data);
      }
      const issue = String(b.issue), appels = [...(x.appels ?? []), { le: maj.maj_le, issue, par: qui, note: texte(b.note, 500) || undefined, ...(["interesse", "refus"].includes(issue) ? { avant: x.statut, prochain: x.prochain_le ?? undefined, restauration: { rappeler_le: x.rappeler_le, a_traiter: x.a_traiter, repondu_le: x.repondu_le, resume: x.resume } } : {}) }], o: Record<string, unknown> = { ...maj, appels };
      if (b.note) o.notes = [x.notes, `${new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })} : ${texte(b.note, 500)}`].filter(Boolean).join("\n").slice(0, 4000);
      if (issue === "pas_de_reponse") { o.rappeler_le = null; if (appels.length >= 3 && !x.repondu_le && !x.prochain_le) o.statut = "sans_reponse"; }
      else if (issue === "rappeler") { if (!Number.isFinite(Date.parse(b.rappeler_le))) return json({ erreur: "choisis le jour du rappel" }, 400); o.rappeler_le = new Date(b.rappeler_le).toISOString(); o.prochain_le = null; }
      else if (issue === "mail") {
        const email = texte(b.email || x.email, 120).toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) return json({ erreur: "il faut son adresse e-mail" }, 400);
        const { data: non } = await db.from("prosp_refus").select("email").eq("email", email).maybeSingle(); if (non) return json({ erreur: "cette adresse a demandé à ne plus être contactée" }, 409);
        const constats = ((x.audit?.constats ?? []) as string[]).slice(0, 2).join(" ");
        Object.assign(o, { email, statut: "question", a_traiter: true, prochain_le: null, rappeler_le: null, resume: "Au téléphone : veut recevoir un mail.", brouillon: `Bonjour,\n\nMerci pour notre échange au téléphone. Comme convenu, voici ce que j'ai relevé pour ${x.entreprise}. ${constats}\n\nNous pouvons nous occuper du site internet, des vidéos et de votre visibilité sur les IA comme ChatGPT, ensemble ou séparément. Le site coûte 99 €, à payer une seule fois, puis à partir de 20 € par mois. Vous payez au mois, jamais à l'année.${x.maquette ? `\n\nVoici un aperçu de ce que pourrait être le vôtre, avec des textes d'exemple :\nhttps://daedalus-site-eta.vercel.app/apercu.html?m=${x.maquette}` : ""}\n\nQuel jour vous arrangerait pour en parler dix minutes ?\n\nBonne journée,\n${qui}` });
      } else if (issue === "interesse") Object.assign(o, { statut: "interesse", repondu_le: x.repondu_le ?? maj.maj_le, prochain_le: null, rappeler_le: null, a_traiter: true, resume: "Intéressé, d'après sa réponse sur WhatsApp ou au téléphone." });
      else if (issue === "refus") Object.assign(o, { statut: "pas_interesse", prochain_le: null, rappeler_le: null, a_traiter: false });
      else if (issue === "stop") Object.assign(o, { statut: "desinscrit", prochain_le: null, rappeler_le: null, a_traiter: false });
      else return json({ erreur: "résultat inconnu" }, 400);
      const { data, error } = await db.from("prosp_contacts").update(o).eq("id", b.id).select("*").single(); if (error) return json({ erreur: /duplicate/.test(error.message) ? "cette adresse est déjà dans le projet" : error.message }, 400);
      if (issue === "stop") {
        const cles = [x.email?.toLowerCase(), ...[x.telephone, x.suivi?.wa?.num].map((t) => String(t ?? "").replace(/\D/g, "").slice(-9).replace(/^(\d{9})$/, "tel:$1"))].filter((z: string) => z && (z.includes("@") || z.startsWith("tel:")));
        if (cles.length) { const { error: e } = await db.from("prosp_refus").upsert(cles.map((email: string) => ({ email, motif: `par téléphone, noté par ${qui}` }))); if (e) throw e; }
      }
      return json(data);
    }
    if (b.action === "repondre" && b.id) {
      const corps = texte(b.corps, 6000); if (corps.length < 10) return json({ erreur: "message trop court" }, 400);
      const { data: c } = await db.from("prosp_contacts").select("email").eq("id", b.id).single(); if (!c?.email) return json({ erreur: "pas d'adresse e-mail pour cette entreprise" }, 404);
      const { data: refus } = await db.from("prosp_refus").select("email").eq("email", c.email.toLowerCase()).maybeSingle(); if (refus) return json({ erreur: "cette personne a demandé à ne plus être contactée" }, 409);
      const { error } = await db.from("prosp_messages").insert({ contact: b.id, sens: "a_envoyer", objet: texte(b.objet, 200) || null, corps, par: qui }); if (error) throw error;
      await db.from("prosp_contacts").update({ a_traiter: false, brouillon: null, prochain_le: null, ...maj }).eq("id", b.id);
      return json({ ok: true });
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) { console.error(`prospection : ${(e as Error).message}`); return json({ erreur: "prospection indisponible" }, 500); }
});
