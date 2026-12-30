-- DAEDALUS (30/12/2026) : notifications sur téléphone et pièces jointes des clients.
-- Rien n'est lisible avec la clé publique : tout passe par les fonctions « notifs » et « clients-fichiers » (équipe seulement).
create table if not exists public.daedalus_push (
  endpoint text primary key,
  qui text not null check (qui in ('Hippolyte', 'Gabriel')),
  p256dh text not null,
  auth text not null,
  appareil text,
  cree_le timestamptz not null default now(),
  vu_le timestamptz not null default now()
);
-- Les rappels datés (deadlines, rendez-vous, prochaines actions), recopiés par l'app car le serveur ne lit pas Firestore.
create table if not exists public.daedalus_rappels (
  id text primary key,
  qui text not null check (qui in ('Hippolyte', 'Gabriel', 'Nous 2')),
  le timestamptz not null,
  titre text not null,
  corps text not null default '',
  url text not null default '/',
  source text not null default 'app',
  envoye_le timestamptz
);
create index if not exists daedalus_rappels_a_envoyer on public.daedalus_rappels (le) where envoye_le is null;
alter table public.daedalus_push enable row level security;
alter table public.daedalus_rappels enable row level security;
revoke all on public.daedalus_push, public.daedalus_rappels from anon, authenticated;
insert into storage.buckets (id, name, public, file_size_limit) values ('daedalus-clients', 'daedalus-clients', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;
