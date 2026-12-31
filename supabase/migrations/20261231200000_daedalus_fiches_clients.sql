-- DAEDALUS (31/12/2026) : copie des fiches clients pour les IA d'Hippolyte. L'original reste dans l'app (Firestore), que le serveur ne lit pas.
-- Rien n'est lisible avec la clé publique : tout passe par la fonction « clients-contexte ».
create table if not exists public.daedalus_fiches (
  id text primary key,
  nom text not null,
  donnees jsonb not null,
  evolution jsonb not null default '[]'::jsonb,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
-- Clés du connecteur en lecture seule : seule l'empreinte SHA-256 est gardée.
create table if not exists public.daedalus_cles (
  empreinte text primary key,
  nom text not null,
  cree_le timestamptz not null default now(),
  utilisee_le timestamptz,
  revoquee_le timestamptz
);
alter table public.daedalus_fiches enable row level security;
alter table public.daedalus_cles enable row level security;
revoke all on public.daedalus_fiches, public.daedalus_cles from anon, authenticated;
