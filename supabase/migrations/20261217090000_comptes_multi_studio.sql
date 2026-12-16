-- 17/12/2026 : (1) concurrents par compte (l'analyste les inscrit seul), (2) demandes du Studio dans une vraie table
-- (plus de liste JSON réécrite par deux programmes à la fois), (3) LPCS n'est plus « en pause » : la chaîne vidéo tourne.

alter table public.comptes add column if not exists concurrents jsonb not null default '[]'::jsonb;

create table if not exists public.studio_demandes (
  id          uuid primary key default gen_random_uuid(),
  projet      text not null,
  source      text not null,
  jour        date,
  titre       text,
  demande     text not null check (char_length(demande) between 3 and 600),
  par         text,
  essai       boolean not null default false,
  statut      text not null default 'a_faire' check (statut in ('a_faire','en_cours','fait','echec','annule')),
  version     integer,
  resultat    text,
  debut       timestamptz,
  cree_le     timestamptz not null default now(),
  maj_le      timestamptz not null default now()
);
create index if not exists studio_demandes_statut on public.studio_demandes (statut, cree_le);
alter table public.studio_demandes enable row level security;  -- aucune règle : seules la fonction Edge et le serveur (clé service) y touchent

-- Reprise de l'ancienne liste (qg_etat.studio_demandes)
insert into public.studio_demandes (projet, source, jour, titre, demande, par, essai, statut, version, resultat, debut, cree_le, maj_le)
select x->>'projet', x->>'source', nullif(x->>'jour','')::date, x->>'titre', x->>'demande', x->>'par', coalesce((x->>'essai')::boolean,false),
       x->>'statut', nullif(x->>'version','')::int, x->>'resultat', nullif(x->>'debut','')::timestamptz, (x->>'cree_le')::timestamptz, coalesce((x->>'maj_le')::timestamptz, now())
from public.qg_etat q, jsonb_array_elements(q.valeur->'liste') x
where q.cle = 'studio_demandes' and not exists (select 1 from public.studio_demandes);

-- Prend la plus ancienne demande à faire, de façon atomique (le serveur l'appelle ; jamais deux fois la même)
create or replace function public.studio_prendre() returns public.studio_demandes
language plpgsql security definer set search_path = public as $$
declare d public.studio_demandes;
begin
  -- Une demande restée « en cours » plus de 2 h = le serveur a planté pendant le travail : on la déclare en échec.
  update studio_demandes set statut='echec', resultat='Interrompue (le serveur s''est arrêté pendant la fabrication) : relance-la.', maj_le=now()
   where statut='en_cours' and coalesce(debut, maj_le) < now() - interval '2 hours';
  select * into d from studio_demandes where statut='a_faire' order by cree_le limit 1 for update skip locked;
  if not found then return null; end if;
  update studio_demandes set statut='en_cours', debut=now(), maj_le=now() where id=d.id returning * into d;
  return d;
end $$;
revoke all on function public.studio_prendre() from public, anon, authenticated;
grant execute on function public.studio_prendre() to service_role;

update public.comptes set statut='actif',
  formats = '{"video": "motion design quotidien : « Et s''il était élu ? », duel, vote (choisi par l''agenda d''Iris)", "reel": "EN PAUSE (anciens reels Oscar)", "carrousel": "EN PAUSE"}'::jsonb,
  fabrication = '{"ou": "VPS", "chaine": "lpcs-studio/lpcs-lancer.sh (sujet → découpage → vérificateur → voix → critique → rendu)", "redacteur": "claude-opus-5-5 (relais comptes Claude 2 → 3 → 1)", "minuteur": "lpcs-video 03:30, livraison WhatsApp 09:10", "voix": "ElevenLabs officielle, voix Edge gratuite en secours", "formats_agenda": ["video", "reel", "carrousel"], "note": "reels Oscar et carrousels toujours EN PAUSE depuis le 14/12 ; la vidéo motion design tourne chaque jour depuis le 17/12"}'::jsonb,
  maj_le = now()
where slug='lpcs';

update public.comptes set
  fabrication = '{"ou": "VPS", "chaine": "chinois-studio/fabriquer-v2.sh (moteur v2 : rédaction → vérificateur → voix → critique → rendu)", "redacteur": "claude-sonnet-5-5 (relais comptes Claude 2 → 3 → 1)", "consigne": "chinois-studio/REDACTEUR-V2.md", "secours": "ancien moteur monter.sh puis claude-opus-5-5", "minuteur": "chinois-fabrication 05:30, chinois-livraison 09:00", "formats_agenda": ["video"]}'::jsonb,
  maj_le = now()
where slug='chinois';

-- Le Studio écrit « annulee » ; une seule correction ouverte par vidéo, garantie par la base.
alter table public.studio_demandes drop constraint if exists studio_demandes_statut_check;
alter table public.studio_demandes add constraint studio_demandes_statut_check check (statut in ('a_faire','en_cours','fait','echec','annulee'));
create unique index if not exists studio_demandes_une_ouverte on public.studio_demandes (source) where statut in ('a_faire','en_cours');
