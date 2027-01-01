-- DAEDALUS (01/01/2027) : ce qu'on fait pour chaque client (Instagram, site, référencement), où on en est, et les posts préparés par l'équipe d'agents.
-- Rien n'est lisible avec la clé publique : fonctions « clients-projet » (équipe et serveur) et « depot-client » (le client, ses posts à valider seulement).
create table if not exists public.daedalus_projets (
  client text primary key,
  nom text not null,
  services jsonb not null default '{}'::jsonb,
  agents boolean not null default false,
  validation_client boolean not null default true,
  consignes text not null default '',
  style jsonb not null default '{}'::jsonb,
  strategie jsonb not null default '{}'::jsonb,
  strategie_etat text not null default 'vide' check (strategie_etat in ('vide', 'a_faire', 'a_valider', 'valide')),
  strategie_retour text not null default '',
  site jsonb not null default '{}'::jsonb,
  agent_note text not null default '',
  agent_le timestamptz,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create table if not exists public.daedalus_posts (
  id uuid primary key default gen_random_uuid(),
  client text not null references public.daedalus_projets (client) on delete cascade,
  -- a_valider : Hippolyte ; client : le client ; a_corriger : l'équipe le refait ; valide : prêt à publier
  etat text not null default 'a_valider' check (etat in ('a_valider', 'client', 'a_corriger', 'valide', 'publie', 'refuse')),
  format text not null check (format in ('image', 'carrousel', 'reel')),
  prevu_le timestamptz not null,
  titre text not null default '',
  legende text not null default '',
  pourquoi text not null default '',
  images jsonb not null default '[]'::jsonb,
  video text,
  medias uuid[] not null default '{}',
  plan jsonb not null default '{}'::jsonb,
  retour text not null default '',
  retour_par text not null default '',
  version int not null default 1,
  lien text,
  publie_le timestamptz,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists daedalus_posts_client on public.daedalus_posts (client, etat, prevu_le);
create table if not exists public.daedalus_taches (
  id uuid primary key default gen_random_uuid(),
  client text not null references public.daedalus_projets (client) on delete cascade,
  service text not null check (service in ('instagram', 'site', 'seo')),
  titre text not null,
  detail text not null default '',
  etat text not null default 'a_faire' check (etat in ('a_faire', 'en_cours', 'client', 'fait')),
  ordre int not null default 100,
  maj_le timestamptz not null default now(),
  unique (client, service, titre)
);
create table if not exists public.daedalus_journal (
  id bigint generated always as identity primary key,
  client text not null references public.daedalus_projets (client) on delete cascade,
  service text not null check (service in ('instagram', 'site', 'seo')),
  qui text not null,
  quoi text not null,
  lien text,
  le timestamptz not null default now()
);
create index if not exists daedalus_journal_client on public.daedalus_journal (client, le desc);
alter table public.daedalus_projets enable row level security;
alter table public.daedalus_posts enable row level security;
alter table public.daedalus_taches enable row level security;
alter table public.daedalus_journal enable row level security;
revoke all on public.daedalus_projets, public.daedalus_posts, public.daedalus_taches, public.daedalus_journal from anon, authenticated;
