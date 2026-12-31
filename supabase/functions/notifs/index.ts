import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "https://esm.sh/jose@5.9.6";
import webpush from "npm:web-push@3.6.7";

/**
 * Notifications de l'app DAEDALUS sur téléphone et ordinateur (30/12/2026).
 *   GET                                          → { cle }  clé publique d'abonnement
 *   POST { action: "abonner", abonnement, appareil }   cet appareil recevra les notifications de la personne connectée
 *   POST { action: "desabonner", endpoint }
 *   POST { action: "essai", endpoint }           une notification d'essai sur cet appareil
 *   POST { action: "rappels", liste }            l'app recopie deadlines, rendez-vous et actions à venir (remplace la copie précédente)
 *   POST { action: "prevenir", titre, corps, url }     prévient l'AUTRE associé
 *   POST { action: "passage" }                   clé service seulement, toutes les 5 min (serveur) : envoie ce qui est dû
 * Déploiement : --no-verify-jwt. Secrets : DAEDALUS_VAPID_PUBLIQUE, DAEDALUS_VAPID_PRIVEE.
 */
const EQUIPE: Record<string, string> = { "hippolytebelyaev74@gmail.com": "Hippolyte", "gabrielkenabruno@gmail.com": "Gabriel" };
const PROJET = "daedalus-interne";
const CLES = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const texte = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const PUBLIQUE = Deno.env.get("DAEDALUS_VAPID_PUBLIQUE") ?? "", PRIVEE = Deno.env.get("DAEDALUS_VAPID_PRIVEE") ?? "";
// Uniquement les vrais services de notification : cette fonction ne doit pas pouvoir appeler n'importe quelle adresse.
const SERVICE_PUSH = /^https:\/\/(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;
const interne = (u: unknown) => /^\/(?!\/)[\w\-/?=&#%.]*$/.test(String(u)) ? String(u).slice(0, 200) : "/";

type Notif = { titre: string; corps: string; url: string; tag?: string };
// deno-lint-ignore no-explicit-any
async function envoyer(db: any, abonnes: any[], n: Notif) {
  let ok = 0;
  await Promise.all(abonnes.map(async (a) => {
    try {
      const r = webpush.generateRequestDetails({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify(n), { TTL: 43200, urgency: "high", vapidDetails: { subject: "https://daedalus-interne.vercel.app", publicKey: PUBLIQUE, privateKey: PRIVEE } });
      const rep = await fetch(r.endpoint, { method: "POST", headers: r.headers as Record<string, string>, body: r.body, signal: AbortSignal.timeout(10000) });
      if (rep.ok) ok++;
      else if (rep.status === 404 || rep.status === 410) await db.from("daedalus_push").delete().eq("endpoint", a.endpoint);   // app supprimée ou notifications coupées
      else console.error(`notifs : ${rep.status} ${(await rep.text()).slice(0, 150)}`);
    } catch (e) { console.error(`notifs : ${(e as Error).message}`); }
  }));
  return ok;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method === "GET") return json({ cle: PUBLIQUE });
  const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), cleService = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const service = !!cleService && jeton === cleService; let qui = "";
  if (!service) try {
    const { payload } = await jwtVerify(jeton, CLES, { issuer: `https://securetoken.google.com/${PROJET}`, audience: PROJET });
    qui = payload.email_verified ? EQUIPE[String(payload.email ?? "").toLowerCase()] ?? "" : ""; if (!qui) return json({ erreur: "réservé à l'équipe" }, 403);
  } catch { return json({ erreur: "connexion DAEDALUS requise" }, 401); }
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", cleService, { auth: { persistSession: false } });
  const abonnes = async () => { const { data, error } = await db.from("daedalus_push").select("*"); if (error) throw error; return data; };
  try {
    const b = await req.json().catch(() => ({}));
    if (service) {
      if (b.action !== "passage") return json({ erreur: "action inconnue" }, 400);
      return json(await passage(db, await abonnes()));
    }
    if (b.action === "abonner") {
      const a = b.abonnement ?? {}; if (!SERVICE_PUSH.test(String(a.endpoint)) || !a.keys?.p256dh || !a.keys?.auth) return json({ erreur: "appareil non pris en charge" }, 400);
      const { error } = await db.from("daedalus_push").upsert({ endpoint: texte(a.endpoint, 1000), qui, p256dh: texte(a.keys.p256dh, 200), auth: texte(a.keys.auth, 100), appareil: texte(b.appareil, 80), vu_le: new Date().toISOString() }); if (error) throw error;
      return json({ ok: true });
    }
    if (b.action === "desabonner") { const { error } = await db.from("daedalus_push").delete().eq("endpoint", texte(b.endpoint, 1000)).eq("qui", qui); if (error) throw error; return json({ ok: true }); }
    if (b.action === "essai") {
      const L = (await abonnes()).filter((a) => a.qui === qui && a.endpoint === b.endpoint); if (!L.length) return json({ erreur: "cet appareil n'est pas abonné" }, 404);
      return await envoyer(db, L, { titre: "Les notifications marchent", corps: "Tu seras prévenu ici.", url: "/", tag: "essai" }) ? json({ ok: true }) : json({ erreur: "la notification n'est pas partie" }, 502);
    }
    if (b.action === "prevenir") {
      const titre = texte(b.titre, 100); if (!titre) return json({ erreur: "titre manquant" }, 400);
      return json({ envoyees: await envoyer(db, (await abonnes()).filter((a) => a.qui !== qui), { titre, corps: texte(b.corps, 200), url: interne(b.url) }) });
    }
    if (b.action === "rappels") {
      if (!Array.isArray(b.liste) || b.liste.length > 400) return json({ erreur: "liste de rappels absente ou trop longue" }, 400);
      const m = Date.now(), L = b.liste.filter((x: any) => /^[\w:.-]{3,140}$/.test(String(x?.id ?? "")) && Number.isFinite(Date.parse(x.le)) && ["Hippolyte", "Gabriel", "Nous 2"].includes(x.qui) && texte(x.titre, 1))
        .map((x: any) => ({ id: x.id, qui: x.qui, le: new Date(x.le).toISOString(), titre: texte(x.titre, 100), corps: texte(x.corps, 200), url: interne(x.url), source: "app" }));
      if (L.length !== b.liste.length || new Set(L.map((x: any) => x.id)).size !== L.length) return json({ erreur: "rappel invalide ou en double" }, 400);
      const futurs = L.filter((x: any) => Date.parse(x.le) > m);
      // Ce qui a été fait, déplacé ou supprimé dans l'app ne doit plus sonner. L'heure fait partie de l'identifiant : rien ne sonne deux fois.
      const { data: avant, error } = await db.from("daedalus_rappels").select("id").eq("source", "app").is("envoye_le", null).gt("le", new Date(m).toISOString()); if (error) throw error;
      const garde = new Set(futurs.map((x: any) => x.id)), vieux = avant.map((x) => x.id).filter((i) => !garde.has(i));
      if (futurs.length) { const { error: e } = await db.from("daedalus_rappels").upsert(futurs); if (e) throw e; }
      for (let i = 0; i < vieux.length; i += 50) { const { error: e } = await db.from("daedalus_rappels").delete().eq("source", "app").is("envoye_le", null).in("id", vieux.slice(i, i + 50)); if (e) throw e; }
      return json({ ok: true, rappels: futurs.length });
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) { console.error(`notifs : ${(e as Error).message}`); return json({ erreur: "notifications indisponibles" }, 500); }
});

// deno-lint-ignore no-explicit-any
async function passage(db: any, abonnes: any[]) {
  const m = new Date(), paris = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(m).map((p) => [p.type, p.value]));
  const jour = `${paris.year}-${paris.month}-${paris.day}`, neufs: Record<string, unknown>[] = [];
  // 1. Les WhatsApp du jour, une fois la liste prête (9 h)
  if (+paris.hour >= 9 && +paris.hour < 12) {
    const { data, error } = await db.from("prosp_contacts").select("id,appels,statut").eq("suivi->wa->>propose_le", jour).not("statut", "in", "(desinscrit,pas_interesse,ecarte)"); if (error) throw error;
    // deno-lint-ignore no-explicit-any
    const n = data.filter((x: any) => !(x.appels ?? []).some((a: any) => a.issue === "whatsapp" && m.getTime() - Date.parse(a.le) < 864e5)).length;
    if (n) neufs.push({ id: `wa-jour-${jour}`, qui: "Hippolyte", le: m.toISOString(), titre: `${n} message${n > 1 ? "s" : ""} WhatsApp à envoyer`, corps: "Ils sont déjà écrits. Tu relis et tu envoies.", url: "/?onglet=whatsapp", source: "serveur" });
  }
  // 2. Une réponse arrivée par mail (les réponses WhatsApp, c'est toi qui les notes)
  const { data: rep, error: e1 } = await db.from("prosp_contacts").select("id,entreprise,resume,repondu_le,appels").eq("a_traiter", true).gt("repondu_le", new Date(m.getTime() - 6 * 36e5).toISOString()); if (e1) throw e1;
  // deno-lint-ignore no-explicit-any
  for (const x of rep) if (!(x.appels ?? []).some((a: any) => a.issue === "interesse")) neufs.push({ id: `reponse-${x.id}-${Date.parse(x.repondu_le)}`, qui: "Nous 2", le: m.toISOString(), titre: `${x.entreprise} a répondu`, corps: texte(x.resume, 200) || "Ouvre sa fiche pour lire la réponse.", url: `/?prospect=${x.id}`, source: "serveur" });
  if (neufs.length) { const { error } = await db.from("daedalus_rappels").upsert(neufs, { onConflict: "id", ignoreDuplicates: true }); if (error) throw error; }
  // 3. Tout ce qui est dû. Marqué AVANT l'envoi : deux passages qui se croisent n'envoient pas deux fois.
  const { data: dus, error } = await db.from("daedalus_rappels").update({ envoye_le: m.toISOString() }).is("envoye_le", null).lte("le", m.toISOString()).select("*"); if (error) throw error;
  let envoyees = 0;
  for (const qui of ["Hippolyte", "Gabriel"]) {
    const cibles = abonnes.filter((a) => a.qui === qui);
    // deno-lint-ignore no-explicit-any
    const L = dus.filter((x: any) => (x.qui === qui || x.qui === "Nous 2") && m.getTime() - Date.parse(x.le) < 6 * 36e5).sort((a: any, b: any) => a.le.localeCompare(b.le)); if (!cibles.length || !L.length) continue;
    // Plusieurs rappels en même temps : une seule notification, pas une rafale.
    envoyees += await envoyer(db, cibles, L.length === 1 ? { titre: L[0].titre, corps: L[0].corps, url: L[0].url, tag: L[0].id } : { titre: `${L.length} choses pour toi`, corps: L.map((x: any) => x.titre).join(" · ").slice(0, 200), url: "/", tag: `groupe-${m.getTime()}` });
  }
  await db.from("daedalus_rappels").delete().lt("le", new Date(m.getTime() - 60 * 864e5).toISOString());
  return { dus: dus.length, envoyees };
}
