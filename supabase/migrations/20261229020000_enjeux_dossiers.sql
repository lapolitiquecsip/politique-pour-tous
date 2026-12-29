-- Dossiers « tout comprendre » des sujets de la présidentielle, écrits et vérifiés par lpcs-serveur/enjeux/dossiers.py.
create table if not exists public.enjeux_dossiers (
  slug text primary key,
  contenu jsonb not null,
  maj_le timestamptz not null default now()
);
alter table public.enjeux_dossiers enable row level security;
drop policy if exists "lecture publique" on public.enjeux_dossiers;
create policy "lecture publique" on public.enjeux_dossiers for select using (true);
revoke insert, update, delete, truncate on public.enjeux_dossiers from anon, authenticated;
grant select on public.enjeux_dossiers to anon, authenticated;
