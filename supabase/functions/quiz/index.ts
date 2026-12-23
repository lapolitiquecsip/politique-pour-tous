import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { refusSiHorsEquipe } from "../_shared/equipe.ts";

/**
 * Validation des positions du quiz présidentielle dans DAEDALUS (22/12/2026). Hippolyte relit candidat par candidat ce que
 * l'IA a proposé (citation, lien, contrôles automatiques) ; rien n'apparaît sur le site avant sa validation.
 *   GET                                   → { candidats: [{ id, slug, nom, parti, photo, statut, connues, verifiees, douteuses, validees }] }
 *   GET ?candidat=<id>                    → { candidat, questions: [...], positions: [...] }
 *   POST { action: "position", candidat, question, champs }   → modifie une position (position, source_type, source_url,
 *                                            extrait, explication, statut) ; une position modifiée à la main est « valide »
 *   POST { action: "valider_candidat", candidat, avec_non_verifiees? } → le candidat passe en ligne : ses positions proposées
 *                                            dont la citation a été retrouvée deviennent « valide » (les non vérifiées aussi si demandé) ;
 *                                            les DOUTEUSES (seconde lecture) restent proposées, à valider une par une
 *   POST { action: "retirer_candidat", candidat }              → le candidat sort du quiz (positions gardées)
 * ACCÈS : équipe connectée à DAEDALUS (jeton Firebase) ou clé service. Déploiement : --no-verify-jwt.
 */
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, x-qui", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const TYPES = ["programme", "vote", "declaration"];
const BANNIS = /valeursactuelles\.com|frontieres/i;

function quiDe(req: Request) {
  const x = req.headers.get("x-qui");
  return x ? x.slice(0, 40) : "Hippolyte";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const refus = await refusSiHorsEquipe(req, CORS);
  if (refus) return refus;
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
  const maintenant = new Date().toISOString();
  try {
    if (req.method === "GET") {
      const id = new URL(req.url).searchParams.get("candidat");
      if (id) {
        const [c, q, p, k] = await Promise.all([
          db.from("presidential_candidates").select("id, slug, full_name, party, photo_url").eq("id", id).single(),
          db.from("quiz_questions").select("num, theme, affirmation, explication, dans_30").eq("actif", true).order("num"),
          db.from("quiz_positions").select("*").eq("candidate_id", id).order("question"),
          db.from("quiz_candidats").select("*").eq("candidate_id", id).maybeSingle(),
        ]);
        if (c.error) throw c.error;
        return json({ candidat: { ...c.data, statut: k.data?.statut ?? "a_valider", valide_le: k.data?.valide_le ?? null }, questions: q.data ?? [], positions: p.data ?? [] });
      }
      // 23/12 : PostgREST rend 1 000 lignes au plus (3 600 positions) : sans pages, les candidats après « C » affichaient 0.
      const toutesPositions = async () => {
        const data: any[] = [];
        for (let de = 0; ; de += 1000) {
          const r = await db.from("quiz_positions").select("candidate_id, position, verifie, relecture, statut").order("candidate_id").order("question").range(de, de + 999);
          if (r.error) return { data: null, error: r.error };
          data.push(...(r.data ?? []));
          if ((r.data ?? []).length < 1000) return { data, error: null };
        }
      };
      const [c, k, p] = await Promise.all([
        db.from("presidential_candidates").select("id, slug, full_name, party, photo_url").eq("status", "declared").order("full_name"),
        db.from("quiz_candidats").select("candidate_id, statut, valide_le"),
        toutesPositions(),
      ]);
      if (c.error) throw c.error;
      const stat = new Map<string, { connues: number; verifiees: number; douteuses: number; validees: number }>();
      for (const x of p.data ?? []) {
        const s = stat.get(x.candidate_id) ?? { connues: 0, verifiees: 0, douteuses: 0, validees: 0 };
        if (x.position !== null) {
          s.connues++;
          if (x.verifie) s.verifiees++;
          if (String(x.relecture ?? "").startsWith("douteux")) s.douteuses++;
          if (x.statut === "valide") s.validees++;
        }
        stat.set(x.candidate_id, s);
      }
      const ks = new Map((k.data ?? []).map((x) => [x.candidate_id, x]));
      return json({
        candidats: (c.data ?? []).map((x) => ({
          id: x.id, slug: x.slug, nom: x.full_name, parti: x.party, photo: x.photo_url,
          statut: ks.get(x.id)?.statut ?? "pas_encore", valide_le: ks.get(x.id)?.valide_le ?? null,
          ...(stat.get(x.id) ?? { connues: 0, verifiees: 0, douteuses: 0, validees: 0 }),
        })),
      });
    }

    const b = await req.json().catch(() => ({}));
    const qui = quiDe(req);
    if (b.action === "position" && b.candidat && b.question) {
      const ch = b.champs ?? {};
      const maj: Record<string, unknown> = {};
      if ("position" in ch) maj.position = [2, 1, -1, -2].includes(Number(ch.position)) ? Number(ch.position) : null;
      if ("source_type" in ch) maj.source_type = TYPES.includes(ch.source_type) ? ch.source_type : null;
      for (const k of ["source_url", "extrait", "explication"]) if (k in ch) maj[k] = typeof ch[k] === "string" && ch[k].trim() ? ch[k].trim().slice(0, k === "extrait" ? 1200 : 1000) : null;
      if (typeof maj.source_url === "string" && BANNIS.test(maj.source_url)) return json({ erreur: "source bannie du site (Valeurs actuelles, Frontières)" }, 400);
      const statut = ch.statut === "rejete" ? "rejete" : ch.statut === "propose" ? "propose" : "valide";
      if (statut === "rejete") maj.position = null;
      maj.statut = statut;
      if (statut === "valide") { maj.valide_par = qui; maj.valide_le = maintenant; }
      // une position connue doit garder sa source : on complète avec l'existant avant d'écrire
      const { data: avant } = await db.from("quiz_positions").select("*").eq("candidate_id", b.candidat).eq("question", b.question).maybeSingle();
      const final = { ...(avant ?? {}), ...maj };
      if (final.position !== null && final.position !== undefined && (!final.source_url || !final.extrait || !final.source_type))
        return json({ erreur: "une position connue doit avoir un type de source, un lien et une citation" }, 400);
      const { data, error } = await db.from("quiz_positions")
        .upsert({ candidate_id: b.candidat, question: b.question, ...final, propose_par: avant?.propose_par ?? qui }, { onConflict: "candidate_id,question" })
        .select("*").single();
      if (error) return json({ erreur: error.message }, 400);
      return json(data);
    }
    if (b.action === "valider_candidat" && b.candidat) {
      let q = db.from("quiz_positions").update({ statut: "valide", valide_par: qui, valide_le: maintenant })
        .eq("candidate_id", b.candidat).eq("statut", "propose").not("position", "is", null);
      if (!b.avec_non_verifiees) q = q.eq("verifie", true);
      // les positions jugées douteuses à la seconde lecture restent « proposées » : à valider une par une
      q = q.or("relecture.is.null,relecture.not.like.douteux*");
      const { error: e1 } = await q;
      if (e1) throw e1;
      const { error: e2 } = await db.from("quiz_candidats").upsert({ candidate_id: b.candidat, statut: "valide", valide_par: qui, valide_le: maintenant, maj_le: maintenant }, { onConflict: "candidate_id" });
      if (e2) throw e2;
      return json({ ok: true });
    }
    if (b.action === "retirer_candidat" && b.candidat) {
      const { error } = await db.from("quiz_candidats").upsert({ candidate_id: b.candidat, statut: "retire", maj_le: maintenant }, { onConflict: "candidate_id" });
      if (error) throw error;
      return json({ ok: true });
    }
    return json({ erreur: "action inconnue" }, 400);
  } catch (e) {
    console.error(`quiz : ${(e as Error).message}`);
    return json({ erreur: "quiz indisponible" }, 500);
  }
});
