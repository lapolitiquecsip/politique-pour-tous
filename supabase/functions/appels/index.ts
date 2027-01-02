import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { refusSiHorsEquipe } from "../_shared/equipe.ts";

/**
 * Appels d'un client, enregistrés depuis sa fiche DAEDALUS (02/01/2027).
 * L'app envoie des passages d'environ 30 secondes ; Groq (Whisper) les met en texte, puis le son est oublié : rien d'autre que le texte n'est gardé.
 * À la fin, ChatGPT (serveur, ~/lpcs/chatgpt/parler.py) lit la transcription, écrit le compte rendu et met la fiche à jour.
 *   POST { action: "commencer", client, par, duree? }       → { id }   seulement après l'accord de l'autre personne (demandé dans l'app)
 *   POST ?appel=…&n=…&debut=…   corps = le son (webm, mp4, wav) → { texte }
 *   POST { action: "terminer", id, duree, titre?, contexte? }   → { etat }
 *   POST { action: "resumer", id, titre?, contexte? }       → { etat }   (re)demande le compte rendu
 *   POST { action: "lire", client }                         → { appels: [{ id, par, etat, duree, compte_rendu, debut, passages }] }
 *   POST { action: "supprimer", id } | { action: "effacer", client } → { ok }
 * ACCÈS : équipe DAEDALUS. Le compte rendu passe par le ChatGPT d'Hippolyte : un appel de Gabriel attend qu'Hippolyte ouvre la fiche.
 * Déploiement : --no-verify-jwt. Secret : ASR_API_KEY (Groq).
 */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const MOI = "hippolytebelyaev74@gmail.com", UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, CLIENT = /^[A-Za-z0-9_-]{1,80}$/;
const texte = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const entier = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));
// Le jeton est déjà vérifié par refusSiHorsEquipe : on y lit seulement qui parle. La clé service agit pour Hippolyte.
const quiParle = (req: Request) => { const j = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""); if (j === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return MOI; try { const p = j.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return String(JSON.parse(atob(p.padEnd(Math.ceil(p.length / 4) * 4, "="))).email ?? "").toLowerCase(); } catch { return ""; } };
// Ce que Whisper invente quand il n'entend presque rien.
const INVENTE = /sous-titr|amara\.org|radio-canada|merci d'avoir regardé|abonnez-vous|❤/i;

async function transcrire(son: ArrayBuffer, type: string, avant: string) {
  const ext = /mp4|m4a|aac/.test(type) ? "m4a" : /wav/.test(type) ? "wav" : /ogg/.test(type) ? "ogg" : "webm", f = new FormData();
  f.append("file", new Blob([son], { type }), "passage." + ext); f.append("model", "whisper-large-v3"); f.append("language", "fr"); f.append("temperature", "0"); f.append("response_format", "verbose_json");
  f.append("prompt", ("Appel entre Hippolyte, de l'agence DAEDALUS, et un client : site internet, Instagram, référencement, réservation, devis. " + avant.slice(-250)).trim());
  const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: "Bearer " + (Deno.env.get("ASR_API_KEY") ?? "") }, body: f, signal: AbortSignal.timeout(50000) });
  if (!r.ok) { console.error("groq", r.status, (await r.text()).slice(0, 200)); return { erreur: r.status === 429 ? "attente" : "panne", statut: r.status === 429 ? 429 : r.status === 400 ? 422 : 502 }; }
  // deno-lint-ignore no-explicit-any
  const j = await r.json(), S: any[] = j.segments ?? [];
  return { texte: S.filter((s) => !(s.no_speech_prob > .6 && s.avg_logprob < -.6) && !INVENTE.test(s.text)).map((s) => s.text.trim()).join(" ").trim() };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const refus = await refusSiHorsEquipe(req, CORS); if (refus) return refus;
  if (req.method !== "POST") return json({ erreur: "méthode refusée" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
  // deno-lint-ignore no-explicit-any
  const ok = async (p: any) => { const { data, error } = await p; if (error) throw error; return data; };
  const le = new Date().toISOString(), q = new URL(req.url).searchParams;
  try {
    if (q.has("appel")) {
      const id = String(q.get("appel")), n = entier(q.get("n"), 2000), type = req.headers.get("content-type") ?? "audio/webm"; if (!UUID.test(id)) return json({ erreur: "appel inconnu" }, 400);
      if (Number(req.headers.get("content-length") ?? 0) > 12e6) return json({ erreur: "passage trop long" }, 413);
      // Toujours lire le son avant de répondre : sinon l'envoi reste bloqué de l'autre côté.
      const son = await req.arrayBuffer();
      if (!await ok(db.from("daedalus_appels").select("id").eq("id", id).maybeSingle())) return json({ erreur: "appel supprimé" }, 404);
      const deja = await ok(db.from("daedalus_appels_passages").select("texte").eq("appel", id).eq("n", n).maybeSingle()); if (deja) return json({ texte: deja.texte });
      if (son.byteLength < 200 || son.byteLength > 12e6) return json({ erreur: "passage illisible" }, 422);
      const avant = await ok(db.from("daedalus_appels_passages").select("texte").eq("appel", id).lt("n", n).order("n", { ascending: false }).limit(1).maybeSingle());
      const t = await transcrire(son, type, avant?.texte ?? ""); if (t.erreur) return json({ erreur: t.erreur }, t.statut);
      await ok(db.from("daedalus_appels_passages").upsert({ appel: id, n, debut: entier(q.get("debut"), 36000), texte: t.texte })); return json({ texte: t.texte });
    }
    const b = await req.json().catch(() => ({})), moi = quiParle(req) === MOI;
    if (["commencer", "lire", "effacer"].includes(b.action) && !CLIENT.test(String(b.client))) return json({ erreur: "client inconnu" }, 400);
    if (b.action === "commencer") return json({ id: (await ok(db.from("daedalus_appels").insert({ client: b.client, par: texte(b.par, 40) }).select("id").single())).id });
    if (b.action === "effacer") { await ok(db.from("daedalus_appels").delete().eq("client", b.client)); return json({ ok: true }); }
    if (b.action === "lire") {
      const L = await ok(db.from("daedalus_appels").select("id,par,etat,duree,compte_rendu,debut,maj_le,passages:daedalus_appels_passages(n,debut,texte)").eq("client", b.client).order("debut", { ascending: false }).limit(50));
      // deno-lint-ignore no-explicit-any
      return json({ appels: L.map((a: any) => ({ ...a, passages: a.passages.sort((x: any, y: any) => x.n - y.n) })) });
    }
    if (!UUID.test(String(b.id))) return json({ erreur: "appel inconnu" }, 400);
    if (b.action === "supprimer") { await ok(db.from("daedalus_appels").delete().eq("id", b.id)); return json({ ok: true }); }
    if (b.action === "terminer" || b.action === "resumer") {
      const a = await ok(db.from("daedalus_appels").select("*").eq("id", b.id).maybeSingle()); if (!a) return json({ erreur: "appel supprimé" }, 404);
      if (b.action === "terminer" && a.etat !== "en_cours") return json({ etat: a.etat });
      const P = await ok(db.from("daedalus_appels_passages").select("debut,texte").eq("appel", b.id));
      // Un appel interrompu (page fermée) n'a pas de durée : on la déduit du dernier passage.
      const duree = a.etat === "en_cours" ? entier(b.duree, 36000) || Math.max(0, ...P.map((p: { debut: number }) => p.debut)) + 30 : a.duree;
      const fin = async (etat: string) => { await ok(db.from("daedalus_appels").update({ etat, duree, maj_le: le }).eq("id", b.id)); return json({ etat }); };
      // Rien d'audible : on garde la trace, sans rien faire inventer à ChatGPT.
      if (P.map((p: { texte: string }) => p.texte).join(" ").trim().length < 40) return fin("erreur");
      if (!moi) return fin("termine");
      let fil = (await ok(db.from("daedalus_chat_fils").select("id").eq("client", a.client).order("maj_le", { ascending: false }).limit(1).maybeSingle()))?.id;
      if (fil && (await ok(db.from("daedalus_chat_messages").select("id").eq("fil", fil).in("etat", ["attente", "en_cours"]).limit(1))).length) return fin("termine");   // il répond déjà : l'app redemande juste après
      const ctx = "contexte" in b ? { contexte: texte(b.contexte, 8000) } : {};
      if (fil) await ok(db.from("daedalus_chat_fils").update({ ...ctx, maj_le: le }).eq("id", fil));
      else fil = (await ok(db.from("daedalus_chat_fils").insert({ ...ctx, titre: texte(b.titre, 80) || "Appel", client: a.client }).select("id").single())).id;
      const jour = new Date(a.debut).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "Europe/Paris" });
      await ok(db.from("daedalus_chat_messages").insert([{ fil, role: "moi", texte: `Fais le compte rendu de mon appel du ${jour} (${Math.max(1, Math.round(duree / 60))} min).`, etat: "ok", images: [], appel: a.id }, { fil, role: "chatgpt", texte: "", etat: "attente", images: [], appel: a.id }]));
      return fin("resume");
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) { console.error(`appels : ${(e as Error).message}`); return json({ erreur: "service indisponible, réessaie" }, 500); }
});
