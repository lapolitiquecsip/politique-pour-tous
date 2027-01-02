-- DAEDALUS (02/01/2027) : ce qu'Hippolyte crée avec ses IA pour un client (direction artistique, posts, captures du site), en images dans sa fiche.
-- Une ligne par création ; une nouvelle version remplace les images. Lu et écrit par la fonction « clients-projet » seulement.
create table if not exists public.daedalus_creations (
  client text not null references public.daedalus_projets (client) on delete cascade,
  -- chemin dans le dossier du client, ex. « instagram/posts/pose-gel »
  cle text not null,
  service text not null check (service in ('instagram', 'site')),
  genre text not null check (genre in ('da', 'post', 'site')),
  titre text not null,
  legende text not null default '',
  images jsonb not null default '[]'::jsonb,
  video text,
  version int not null default 1,
  -- le post programmé à partir d'elle, et la version qui y est partie
  post uuid references public.daedalus_posts (id) on delete set null,
  post_version int,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  primary key (client, cle)
);
alter table public.daedalus_creations enable row level security;
revoke all on public.daedalus_creations from anon, authenticated;
