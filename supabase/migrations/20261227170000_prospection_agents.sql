-- Prospection multi-agents (27/12/2026) : registre officiel, priorité, appels, rappels, suivi des rendez-vous.
alter table public.prosp_contacts add column if not exists fiche jsonb, add column if not exists directeur text, add column if not exists priorite int,
  add column if not exists appels jsonb not null default '[]', add column if not exists rappeler_le timestamptz, add column if not exists suivi jsonb not null default '{}';
alter table public.prosp_campagnes add column if not exists dispos text;
create index if not exists prosp_contacts_priorite on public.prosp_contacts (campagne, statut, priorite desc);
create index if not exists prosp_contacts_rdv on public.prosp_contacts (rdv_le) where rdv_le is not null;
