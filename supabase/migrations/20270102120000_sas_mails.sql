-- Le SAS des e-mails (02/01/2027, Hippolyte : « de vrais garde-fous pour éviter que des fausses infos soient envoyées »).
-- Les e-mails de contenu attendent ici leur contrôle, fait sur le serveur (backend, src/lib/sas.ts) ; la fonction sas-mails
-- retire ce qui n'est pas confirmé puis envoie. Réservé au service : des adresses de membres y passent.
create table if not exists public.mails_sas (
  id uuid primary key default gen_random_uuid(),
  destinataire text not null,
  expediteur text not null,
  sujet text not null,
  html text,                                             -- vidé après l'envoi
  unites jsonb not null default '[]'::jsonb,
  desabo text,
  statut text not null default 'a_verifier' check (statut in ('a_verifier', 'envoi', 'envoye', 'vide', 'echec')),
  essais int not null default 0,
  bilan jsonb,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists mails_sas_attente on public.mails_sas (cree_le) where statut in ('a_verifier', 'envoi');

create table if not exists public.mails_verdicts (
  h text primary key,
  unite jsonb not null,
  titre text not null,
  segments jsonb not null default '[]'::jsonb,
  raison text,
  source text,
  cree_le timestamptz not null default now()
);
alter table public.mails_sas enable row level security;
alter table public.mails_verdicts enable row level security;
revoke all on public.mails_sas, public.mails_verdicts from anon, authenticated;
grant all on public.mails_sas, public.mails_verdicts to service_role;

-- Filet : le serveur appelle lui-même la fonction ; ceci relance les envois ratés et fait partir, sans texte d'IA,
-- ce que personne n'a contrôlé en 90 minutes. Lignes effacées au bout de 7 jours.
select cron.schedule('sas-mails', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://rsudvwqgjesswmssqcvi.supabase.co/functions/v1/sas-mails',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-qg-token', (select decrypted_secret from vault.decrypted_secrets where name = 'qg_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  where exists (select 1 from public.mails_sas where statut in ('a_verifier', 'envoi'));
$$);
select cron.schedule('sas-mails-menage', '40 3 * * *', $$
  delete from public.mails_sas where cree_le < now() - interval '7 days';
  delete from public.mails_verdicts where cree_le < now() - interval '30 days';
$$);
