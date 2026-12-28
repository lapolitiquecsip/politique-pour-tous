import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * Outil de revente d'Hippolyte (28/12/2026).
 *   GET                                       → { offres, stock, cotes, reglages, sources, signaux, recherches }
 *   POST { action: "offre", id, champs }      suivi, masque
 *   POST { action: "cote", offre? | stock? | signal? (adresse du bon plan), prix, vendu?, ou? }   prix de revente observé ; recalcule les offres du même modèle
 *   POST { action: "cote_suppr", id }
 *   POST { action: "stock", champs }          nouvel achat          POST { action: "stock", id, champs } modification
 *   POST { action: "stock_suppr", id }
 *   POST { action: "reglages", champs }
 * ACCÈS : code personnel dans l'en-tête x-code (secret REVENTE_CODE). Déploiement : --no-verify-jwt.
 * Un prix d'annonce compte pour 90 % (négociation) : même règle que prix_cote() dans ~/lpcs/revente/calcul.py.
 */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, x-code", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
async function bonCode(c: string) {
  const v = Deno.env.get("REVENTE_CODE") ?? ""; if (v.length < 16) return false;
  const [a, b] = await Promise.all([sha(c), sha(v)]); let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0;
}
class Faute extends Error {}
const texte = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n) || null;
const lien = (v: unknown) => { const t = texte(v, 600); if (t && !/^https:\/\//.test(t)) throw new Faute("le lien doit commencer par https://"); return t; };
const montant = (v: unknown, nom: string, min = 0) => { const x = typeof v === "string" ? Number(v.replace(",", ".")) : Number(v); if (v === null || v === "" || !Number.isFinite(x) || x < min || x > 50000) throw new Faute(`${nom} : montant incorrect`); return Math.round(x * 100) / 100; };
const jour = (v: unknown, nom: string) => { if (v === null || v === "") return null; const t = String(v); if (!/^\d{4}-\d\d-\d\d$/.test(t) || Number.isNaN(Date.parse(t))) throw new Faute(`${nom} : date incorrecte`); return t; };
const BORNES: Record<string, [number, number]> = { cotis: [0, 60], canal: [0, 40], emballage: [0, 50], port: [0, 60], marge_min: [0, 500], rendement_min: [0, 300], achat_max: [10, 10000] };
const NOMS: Record<string, string> = { cotis: "cotisations", canal: "commission de vente", emballage: "emballage", port: "livraison", marge_min: "gain minimum", rendement_min: "rendement minimum", achat_max: "prix d'achat maximum" };
const mediane = (L: number[]) => { const s = [...L].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!(await bonCode(req.headers.get("x-code") ?? ""))) return json({ erreur: "code incorrect" }, 401);
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
  const maintenant = new Date().toISOString();
  const tout = async (table: string, tri: string) => { const L: any[] = []; for (let i = 0; i < 10000; i += 1000) { const { data, error } = await db.from(table).select("*").order(tri).range(i, i + 999); if (error) throw error; L.push(...data); if (data.length < 1000) break; } return L; };
  /** Les offres du même modèle suivent aussitôt les prix observés. */
  const recalculer = async (modele: string | null) => {
    if (!modele) return;
    const { data, error } = await db.from("rev_cotes").select("prix,vendu").eq("modele", modele); if (error) throw error;
    // Plus aucun prix noté : estimation provisoire et basse, sans garder l'ancien prix. Le prochain relevé refait la vraie.
    if (!data.length) { const { data: O, error: x } = await db.from("rev_offres").select("id,prix,barre").eq("modele", modele); if (x) throw x; for (const o of O) { const { error: y } = await db.from("rev_offres").update({ base: "estime", revente: Math.round(Math.min(o.barre * .5, o.prix * 1.4)), explication: "estimation provisoire, refaite au prochain relevé" }).eq("id", o.id); if (y) throw y; } return; }
    const n = data.length, champs = { base: "releve", revente: Math.round(mediane(data.map((c: any) => Number(c.prix) * (c.vendu ? 1 : .9)))), explication: `${n} prix relevé${n > 1 ? "s" : ""} sur ce modèle` };
    const { error: e } = await db.from("rev_offres").update(champs).eq("modele", modele); if (e) throw e;
  };
  try {
    if (req.method === "GET") {
      const [offres, stock, cotes, sources, signaux, recherches, r] = await Promise.all([tout("rev_offres", "id"), tout("rev_stock", "id"), tout("rev_cotes", "id"), tout("rev_sources", "dom"), tout("rev_signaux", "url"), tout("rev_recherches", "cle"), db.from("rev_reglages").select("valeurs").eq("id", 1).single()]);
      if (r.error) throw r.error;
      return json({ le: maintenant, offres, stock, cotes, sources, signaux, recherches, reglages: r.data.valeurs });
    }
    if (req.method !== "POST") return json({ erreur: "méthode inconnue" }, 405);
    const b = await req.json().catch(() => ({})), c = b.champs ?? {};
    if (b.action === "offre") {
      const o: Record<string, boolean> = {}; for (const k of ["suivi", "masque"]) if (typeof c[k] === "boolean") o[k] = c[k];
      if (!Object.keys(o).length) throw new Faute("rien à modifier");
      const { data, error } = await db.from("rev_offres").update(o).eq("id", String(b.id)).select("*").maybeSingle(); if (error) throw error;
      return data ? json(data) : json({ erreur: "cette promo n'existe plus" }, 404);
    }
    if (b.action === "cote") {
      const { data: x, error } = b.stock ? await db.from("rev_stock").select("titre,marque,type,modele,neuf").eq("id", String(b.stock)).maybeSingle() : b.signal ? await db.from("rev_signaux").select("titre,marque:recherche,modele").eq("url", String(b.signal)).maybeSingle() : await db.from("rev_offres").select("titre,marque,type,modele,neuf:barre").eq("id", String(b.offre)).maybeSingle();
      if (error) throw error; if (!x) return json({ erreur: "cet article n'existe plus" }, 404);
      const { data, error: e } = await db.from("rev_cotes").insert({ ...(x as any), marque: (x as any).marque ?? "autre", type: b.signal ? "signal" : (x as any).type ?? "autre", modele: (x as any).modele ?? (b.signal ? ("offre:" + b.signal).slice(0, 200) : null), prix: montant(b.prix, "prix observé", 1), vendu: b.vendu === true, ou: texte(b.ou, 40) }).select("*").single(); if (e) throw e;
      await recalculer(data.modele); return json(data);
    }
    if (b.action === "cote_suppr") {
      const { data, error } = await db.from("rev_cotes").delete().eq("id", Number(b.id)).select("modele").maybeSingle(); if (error) throw error;
      if (data) await recalculer(data.modele); return json({ ok: true });
    }
    if (b.action === "stock") {
      const o: Record<string, unknown> = { maj_le: maintenant };
      for (const [k, n] of [["titre", 200], ["marque", 60], ["type", 30], ["modele", 200], ["boutique", 80], ["taille", 30], ["canal", 40], ["notes", 2000], ["offre", 200]] as const) if (k in c) o[k] = texte(c[k], n);
      for (const k of ["image", "url", "annonce"]) if (k in c) o[k] = lien(c[k]);
      if ("prix_achat" in c) o.prix_achat = montant(c.prix_achat, "prix d'achat");
      for (const [k, n] of [["port_achat", "livraison"], ["frais", "frais"], ["cotis", "cotisations"]]) if (k in c) o[k] = montant(c[k] === "" ? 0 : c[k], n);
      for (const [k, n] of [["neuf", "prix neuf"], ["prix_vise", "prix visé"], ["prix_vendu", "prix de vente"]]) if (k in c) o[k] = c[k] === null || c[k] === "" ? null : montant(c[k], n);
      for (const [k, n] of [["achete_le", "date d'achat"], ["retour_avant", "date limite de retour"], ["vendu_le", "date de vente"]]) if (k in c) o[k] = jour(c[k], n);
      if ("retour_avant" in c) o.rappele = false;
      if ("statut" in c) { if (!["achete", "en_vente", "vendu", "rendu"].includes(c.statut)) throw new Faute("statut inconnu"); o.statut = c.statut; if (c.statut !== "vendu") { o.prix_vendu = null; o.vendu_le = null; } else if (o.prix_vendu == null || !o.vendu_le) throw new Faute("il faut le prix et la date de vente"); }
      if ("titre" in o && !o.titre) throw new Faute("il faut un nom d'article"); if ("achete_le" in o && !o.achete_le) throw new Faute("il faut la date d'achat");
      if (!b.id && (!o.titre || o.prix_achat === undefined)) throw new Faute("il faut un nom et un prix d'achat");
      const { data, error } = b.id ? await db.from("rev_stock").update(o).eq("id", String(b.id)).select("*").maybeSingle() : await db.from("rev_stock").insert(o).select("*").single();
      if (error) throw error; return data ? json(data) : json({ erreur: "cet achat n'existe plus" }, 404);
    }
    if (b.action === "stock_suppr") { const { error } = await db.from("rev_stock").delete().eq("id", String(b.id)); if (error) throw error; return json({ ok: true }); }
    if (b.action === "reglages") {
      const { data: a, error } = await db.from("rev_reglages").select("valeurs").eq("id", 1).single(); if (error) throw error;
      const v: Record<string, unknown> = { ...a.valeurs };
      for (const [k, [min, max]] of Object.entries(BORNES)) if (k in c) { const x = Number(String(c[k]).replace(",", ".")); if (String(c[k]).trim() === "" || !Number.isFinite(x) || x < min || x > max) throw new Faute(`${NOMS[k]} : entre ${min} et ${max}`); v[k] = x; }
      if (typeof c.alertes === "boolean") v.alertes = c.alertes;
      const { error: e } = await db.from("rev_reglages").update({ valeurs: v, maj_le: maintenant }).eq("id", 1); if (e) throw e; return json(v);
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) {
    if (e instanceof Faute) return json({ erreur: e.message }, 400);
    console.error(e); return json({ erreur: "le serveur n'a pas pu enregistrer, réessaie" }, 500);
  }
});
