-- Prospection (27/12/2026) : dossier d'enquête sans IA et maquette de site au nom de chaque entreprise.
alter table public.prosp_contacts add column if not exists dossier jsonb, add column if not exists maquette text unique,
  add column if not exists maquette_vue_le timestamptz, add column if not exists maquette_vues int not null default 0;
