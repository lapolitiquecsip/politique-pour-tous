-- DAEDALUS (01/01/2027) : chaque client dépose ses photos et vidéos par un lien à lui ; les agents de contenu les reprennent.
-- Rien n'est lisible avec la clé publique : tout passe par les fonctions « depot-client » (le client, avec sa clé) et « clients-fichiers » (l'équipe).
create table if not exists public.daedalus_depots (
  client text primary key,
  nom text not null,
  cle text not null unique,
  actif boolean not null default true,
  cree_le timestamptz not null default now(),
  vu_le timestamptz
);
create table if not exists public.daedalus_medias (
  id uuid primary key default gen_random_uuid(),
  client text not null references public.daedalus_depots (client) on delete restrict,
  chemin text not null unique,
  mini text,
  nom text not null,
  type text not null,
  taille bigint not null default 0,
  ratio real,
  note text not null default '',
  -- envoi : pas encore arrivé ; recu : disponible ; pris : un agent prépare un contenu ; utilise : contenu fait
  etat text not null default 'envoi' check (etat in ('envoi', 'recu', 'pris', 'utilise')),
  cree_le timestamptz not null default now(),
  pris_le timestamptz,
  pris_par text,
  utilise_le timestamptz,
  utilise_pour text
);
create index if not exists daedalus_medias_client on public.daedalus_medias (client, etat, cree_le desc);
alter table public.daedalus_depots enable row level security;
alter table public.daedalus_medias enable row level security;
revoke all on public.daedalus_depots, public.daedalus_medias from anon, authenticated;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('daedalus-depots', 'daedalus-depots', false, 524288000, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
