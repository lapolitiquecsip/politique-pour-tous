-- Prospection « perso » (25/12/2026) : un audit et un mail différent par entreprise ; les entreprises sans e-mail public vont dans « à appeler ».
alter table public.prosp_campagnes add column if not exists perso boolean not null default false;
alter table public.prosp_contacts alter column email drop not null;
alter table public.prosp_contacts add column if not exists pays text not null default 'fr', add column if not exists audit jsonb,
  add column if not exists score int, add column if not exists services jsonb, add column if not exists audite_le timestamptz, add column if not exists perso jsonb;
alter table public.prosp_contacts drop constraint if exists prosp_contacts_statut_check;
alter table public.prosp_contacts add constraint prosp_contacts_statut_check check (statut in ('a_envoyer','a_appeler','ecarte','envoye','repondu','interesse','question','rdv','client','pas_interesse','desinscrit','absent','echec','sans_reponse'));
create index if not exists prosp_contacts_score on public.prosp_contacts (campagne, statut, score desc);
