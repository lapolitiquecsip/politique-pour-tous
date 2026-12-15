import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { refusSiHorsEquipe } from "../_shared/equipe.ts";

/**
 * Santé du système dans DAEDALUS (15/12/2026) : tout ce qui tourne, où que ce soit, en vert ou en rouge.
 * GET → JSON en lecture seule :
 *   resume  { total, ok, problemes, pannes, muettes, en_pause, sans_suivi, maj }
 *   problemes  les tâches en panne ou muettes, les plus anciennes d'abord (depuis quand, pourquoi)
 *   plateformes  par plateforme (github, pgcron, serveur, cycle, fonction, coffre) : la liste des tâches
 * « muette » = pas de passage depuis plus de silence_max_h heures (calculé ici, au moment de la lecture).
 * Registre : qg_agents, rempli par qg-etats.ts (GitHub + pg_cron, toutes les 30 min) et ~/lpcs/sante-serveur.py
 * (serveur, toutes les 10 min). Rien de secret.
 * Déploiement : supabase functions deploy sante --no-verify-jwt
 */
const env = (k: string) => Deno.env.get(k) ?? "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "authorization, content-type" };
const H = 3600e3;
const NOMS: Record<string, string> = {
  serveur: "Serveur (VPS)", pgcron: "Supabase (pg_cron)", github: "GitHub Actions", cycle: "Agents de cycle",
  fonction: "Fonctions Supabase", coffre: "Coffre Obsidian", pc: "PC",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const refus = await refusSiHorsEquipe(req, CORS);
  if (refus) return refus;
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  const s = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const { data, error } = await s.from("qg_agents")
    .select("id, prenom, role, societe, plateforme, source, planning, rythme, silence_max_h, en_pause, dernier_passage, dernier_etat, dernier_message, probleme_depuis, actif")
    .order("prenom");
  if (error) return json({ erreur: error.message }, 500);

  const maintenant = Date.now();
  const taches = (data ?? []).map((a: any) => {
    const ilya_h = a.dernier_passage ? (maintenant - Date.parse(a.dernier_passage)) / H : null;
    let statut: "ok" | "attention" | "panne" | "muette" | "pause" | "sans_suivi";
    let pourquoi: string | null = null;
    if (a.en_pause || a.actif === false) statut = "pause";
    else if (a.dernier_etat === "panne") { statut = "panne"; pourquoi = a.dernier_message ?? "dernier passage en échec"; }
    else if (a.silence_max_h != null && (ilya_h == null || ilya_h > a.silence_max_h)) {
      statut = "muette";
      pourquoi = ilya_h == null ? "n'a jamais tourné" : `aucun passage depuis ${ilya_h >= 48 ? Math.round(ilya_h / 24) + " j" : Math.round(ilya_h) + " h"}`;
    }
    else if (a.dernier_etat === "attention") { statut = "attention"; pourquoi = a.dernier_message; }
    else if (a.dernier_etat === "ok") statut = "ok";
    else statut = "sans_suivi";
    return {
      id: a.id, nom: a.prenom, role: a.role, societe: a.societe, plateforme: a.plateforme ?? "autre",
      planning: a.planning ?? a.rythme, dernier_passage: a.dernier_passage, statut, pourquoi,
      probleme_depuis: a.probleme_depuis, message: a.dernier_message,
    };
  });

  const ordre = { panne: 0, muette: 1, attention: 2, ok: 3, sans_suivi: 4, pause: 5 } as const;
  const problemes = taches.filter(t => t.statut === "panne" || t.statut === "muette")
    .sort((a, b) => Date.parse(a.probleme_depuis ?? a.dernier_passage ?? "2100") - Date.parse(b.probleme_depuis ?? b.dernier_passage ?? "2100"));
  const parPlateforme = new Map<string, typeof taches>();
  for (const t of taches) parPlateforme.set(t.plateforme, [...(parPlateforme.get(t.plateforme) ?? []), t]);
  const plateformes = [...parPlateforme.entries()]
    .map(([id, ts]) => ({
      id, nom: NOMS[id] ?? id,
      ok: ts.filter(t => t.statut === "ok").length, problemes: ts.filter(t => t.statut === "panne" || t.statut === "muette").length,
      taches: ts.sort((a, b) => ordre[a.statut] - ordre[b.statut] || a.nom.localeCompare(b.nom, "fr")),
    }))
    .sort((a, b) => b.problemes - a.problemes || Object.keys(NOMS).indexOf(a.id) - Object.keys(NOMS).indexOf(b.id));
  const derniere = taches.reduce((m, t) => (t.dernier_passage && t.dernier_passage > m ? t.dernier_passage : m), "");

  return json({
    resume: {
      total: taches.length, ok: taches.filter(t => t.statut === "ok").length, problemes: problemes.length,
      pannes: taches.filter(t => t.statut === "panne").length, muettes: taches.filter(t => t.statut === "muette").length,
      attention: taches.filter(t => t.statut === "attention").length, en_pause: taches.filter(t => t.statut === "pause").length,
      sans_suivi: taches.filter(t => t.statut === "sans_suivi").length, maj: derniere || null,
    },
    problemes, plateformes,
  });
});
