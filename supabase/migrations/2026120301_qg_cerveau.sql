-- Le cerveau du co-CEO (03/12/2026, accord d'Hippolyte : « qu'il réfléchisse, me parle de façon
-- intelligente, donne les tâches et récupère les infos de tous les agents »).
--
-- La fonction qg (supabase/functions/qg/cerveau.ts) fait parler une IA (Gemini gratuit, DeepSeek en
-- secours plafonné à 2 $ par mois, poste « coceo » de ia_depenses) avec des outils : lire l'équipe,
-- l'activité, les demandes, les rapports ; confier une tâche ; relancer un agent. Rien ne sort sans ✅.

-- Les tâches confiées aux agents. L'agent les lit à son passage (backend lib/qg.ts : tachesAFaire),
-- puis écrit « faite » ou « echec » avec son résultat ; le co-CEO en rend compte.
create table if not exists public.qg_taches (
  id uuid primary key default gen_random_uuid(),
  societe text not null default 'lpcs',
  agent text not null,                                   -- qg_agents.id
  consigne text not null,                                -- en clair, pour l'agent et pour le QG
  parametres jsonb not null default '{}'::jsonb,         -- ce que l'agent sait lire (ex. { type, slug, cle, heure })
  pour_le timestamptz,
  statut text not null default 'a_faire' check (statut in ('a_faire', 'en_cours', 'faite', 'echec', 'annulee')),
  resultat text,
  demande uuid references public.qg_demandes(id) on delete set null,
  donnee_par text not null default 'co-ceo',             -- 'co-ceo' ou 'hippolyte'
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists qg_taches_agent_statut on public.qg_taches (agent, statut);

alter table public.qg_taches enable row level security;
drop policy if exists qg_taches_admin on public.qg_taches;
create policy qg_taches_admin on public.qg_taches for select to authenticated using (public.est_administrateur());

-- Le co-CEO relance un workflow du backend par gh_declencher (migration backend 2026120301).
grant execute on function public.gh_declencher(text, jsonb) to service_role;

-- Toutes les heures (à 7) : le tour de l'équipe. La fonction ne réveille l'IA que s'il s'est passé quelque
-- chose de notable (panne, tâche finie, demande oubliée…), et fait le point du matin à 8 h (heure de Paris).
-- La nuit (22 h-8 h), elle ne parle que pour une vraie urgence ; le reste attend le point du matin.
select cron.schedule('qg-cerveau', '7 * * * *', $$
  select net.http_post(
    url := 'https://rsudvwqgjesswmssqcvi.supabase.co/functions/v1/qg?action=reflechir',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-qg-token', (select decrypted_secret from vault.decrypted_secrets where name = 'qg_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  )
$$);
