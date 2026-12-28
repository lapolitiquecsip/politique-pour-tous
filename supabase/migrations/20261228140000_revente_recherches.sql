-- Revente : ce que les gens cherchent le plus sur Leboncoin (chiffres publiés par Leboncoin), croisé avec les promos.
create table if not exists public.rev_recherches (cle text primary key, nom text not null, niche text not null, force int not null, dit text not null, source text not null, url text not null, le date not null, maj timestamptz not null);
alter table public.rev_recherches enable row level security;
revoke all on public.rev_recherches from anon, authenticated;
alter table public.rev_offres add column if not exists recherche text, add column if not exists force int not null default 0;
alter table public.rev_signaux add column if not exists recherche text, add column if not exists force int not null default 0, add column if not exists modele text;
