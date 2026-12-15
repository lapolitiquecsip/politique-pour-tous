import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { refusSiHorsEquipe } from "../_shared/equipe.ts";

/**
 * La carte des agents pour l'app interne DAEDALUS (14/12/2026, demande d'Hippolyte : « un schéma très ergonomique qui
 * me détaille comment fonctionne chaque agent, avec quelle IA ; mis à jour en temps réel dès qu'on modifie un rôle ou
 * qu'on ajoute un agent »).
 * GET → JSON en lecture seule, rien de secret :
 *   - qg_etat « carte_agents » : les 7 agents principaux tels que le serveur les définit (rôle, IA et modèle, passages,
 *     à qui ils passent la main, taille de ce qu'ils lisent), refait par le serveur toutes les 5 min s'il y a du neuf
 *     (~/lpcs/carte-agents.py) ;
 *   - qg_agents, lu à l'instant : chaque « petite main » (tâche GitHub, fonction Supabase, agent de cycle), son état,
 *     son dernier passage, rattachée à l'agent principal qui en répond ; l'IA de chaque tâche GitHub vient de la carte.
 * Déploiement : supabase functions deploy carte-agents --no-verify-jwt
 */
const env = (k: string) => Deno.env.get(k) ?? "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "authorization, content-type" };

const SENIORS = ["co-ceo", "codex:leon", "claude:mecanicien", "gemini:vigie", "claude:redacteur", "codex:iris", "claude:rose"];

/** À qui répond une petite main (ORGANISATION.md : « chaque outil appartient à un agent principal »). */
function responsable(a: any): string {
  const t = `${a.prenom} ${a.metier} ${a.id} ${a.source}`.toLowerCase();
  if (/iris|autopsie|instagram-stats|statistiques/.test(t)) return "codex:iris";
  if (/oscar|reel|montage|atelier|studio|carrousel|publications-reseaux/.test(t)) return "claude:rose";
  if (/judiciaire|biograph|lobby|position|programme|registre|v[ée]racit/.test(t)) return "claude:mecanicien";
  if (a.service === "actu" || a.service === "presidentielle" || /controverse|veille|tendance|sondage/.test(t)) return "gemini:vigie";
  if (a.service === "reseaux") return "claude:redacteur";
  if (a.service === "coffre" || a.equipe === "direction") return "co-ceo";
  return "codex:leon";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const refus = await refusSiHorsEquipe(req, CORS);
  if (refus) return refus;
  const s = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const [{ data: etat }, { data: registre }] = await Promise.all([
    s.from("qg_etat").select("valeur, maj_le").eq("cle", "carte_agents").maybeSingle(),
    s.from("qg_agents").select("id, prenom, metier, role, outil, rythme, equipe, service, service_nom, source, actif, dernier_etat, dernier_message, dernier_passage, avatar").eq("actif", true),
  ]);
  const carte = (etat?.valeur ?? { seniors: [], taches_github: [] }) as any;
  const gh = new Map<string, any>((carte.taches_github ?? []).map((t: any) => [t.id, t]));
  const vus = new Set<string>();
  const parSenior: Record<string, any[]> = Object.fromEntries(SENIORS.map((x) => [x, []]));
  const fiches: Record<string, any> = {};
  for (const a of registre ?? []) {
    if (SENIORS.includes(a.id)) { fiches[a.id] = a; continue; }
    const t = gh.get(a.id); if (t) vus.add(a.id);
    parSenior[responsable(a)].push({
      prenom: a.prenom, metier: a.metier, role: a.role, rythme: a.rythme, service: a.service_nom, outil: a.outil,
      ia: t?.ia ?? (/(gemini|deepseek|claude|codex|groq)/i.test(a.outil ?? "") ? [a.outil] : []),
      etat: a.dernier_etat, message: a.dernier_message, dernier_passage: a.dernier_passage, avatar: a.avatar,
    });
  }
  // Les seniors absents du registre sous leur identifiant (ex. Rose et Iris y figurent par prénom) : on rapproche.
  for (const a of registre ?? []) for (const sn of carte.seniors ?? []) if (!fiches[sn.id] && a.prenom === sn.prenom && /claude|codex|gemini/i.test(a.outil ?? "")) fiches[sn.id] = a;
  const seniors = (carte.seniors ?? []).map((sn: any) => ({
    ...sn,
    etat: fiches[sn.id]?.dernier_etat ?? null, message: fiches[sn.id]?.dernier_message ?? null,
    dernier_passage: fiches[sn.id]?.dernier_passage ?? null, avatar: fiches[sn.id]?.avatar ?? null,
    role_registre: fiches[sn.id]?.role ?? null,
    petites_mains: (parSenior[sn.id] ?? []).sort((x, y) => String(x.service).localeCompare(String(y.service)) || String(x.prenom).localeCompare(String(y.prenom))),
  }));
  const nonRepertoriees = (carte.taches_github ?? []).filter((t: any) => !vus.has(t.id) && t.crons?.length);
  return new Response(JSON.stringify({
    maj_carte: etat?.maj_le ?? null, lu_le: new Date().toISOString(), organisation_maj: carte.organisation_maj ?? null,
    seniors, non_repertoriees: nonRepertoriees,
    totaux: { petites_mains: (registre ?? []).length - Object.keys(fiches).length, avec_ia: seniors.reduce((n: number, x: any) => n + x.petites_mains.filter((p: any) => p.ia?.length).length, 0) },
  }), { headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
});
