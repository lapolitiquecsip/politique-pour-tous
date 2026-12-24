-- Prospection DAEDALUS (24/12/2026) : une campagne = une idée de business. Fermé à tous sauf la clé service
-- (fonction Edge « prospection » pour l'app, script ~/lpcs/prospection sur le serveur).
create table if not exists public.prosp_campagnes (
  slug text primary key, nom text not null, emoji text default '🚀', couleur text default '#2557D6',
  statut text not null default 'a_preparer' check (statut in ('a_preparer','a_valider','en_cours','pause','terminee')),
  idee text not null default '', cibles jsonb not null default '[]', zones jsonb not null default '[]',
  modele jsonb not null default '{}', par_jour int not null default 15 check (par_jour between 1 and 60),
  relances jsonb not null default '[4,10]', lien_rdv text, note_agent text, bilan jsonb not null default '{}',
  lancee_le timestamptz, cree_le timestamptz not null default now(), maj_le timestamptz not null default now(), maj_par text
);
create table if not exists public.prosp_contacts (
  id uuid primary key default gen_random_uuid(), campagne text not null references public.prosp_campagnes(slug) on delete cascade,
  entreprise text not null, activite text, ville text, adresse text, site text, telephone text, email text not null,
  concurrents jsonb not null default '[]', source text, source_url text,
  statut text not null default 'a_envoyer' check (statut in ('a_envoyer','envoye','repondu','interesse','question','rdv','client','pas_interesse','desinscrit','absent','echec','sans_reponse')),
  nb_envois int not null default 0, envoye_le timestamptz, prochain_le timestamptz, repondu_le timestamptz,
  resume text, brouillon text, a_traiter boolean not null default false, rdv_le timestamptz, rdv_propose text, notes text,
  cree_le timestamptz not null default now(), maj_le timestamptz not null default now(), maj_par text, unique (campagne, email)
);
create index if not exists prosp_contacts_suivi on public.prosp_contacts (campagne, statut, prochain_le);
create index if not exists prosp_contacts_email on public.prosp_contacts (lower(email));
create table if not exists public.prosp_messages (
  id uuid primary key default gen_random_uuid(), contact uuid not null references public.prosp_contacts(id) on delete cascade,
  sens text not null check (sens in ('envoye','recu','a_envoyer')), objet text, corps text, message_id text unique, reponse_a text,
  le timestamptz not null default now(), erreur text, par text
);
create index if not exists prosp_messages_contact on public.prosp_messages (contact, le);
-- Ne plus JAMAIS écrire à ces adresses, quelle que soit la campagne.
create table if not exists public.prosp_refus (email text primary key, motif text, le timestamptz not null default now());
-- Extraits vidéo des vidéos LPCS : demandes du serveur, téléchargées par le PC d'Hippolyte.
create table if not exists public.videotheque (
  id text primary key, personne text not null, quoi text not null, recherches jsonb not null default '[]', mots jsonb not null default '[]',
  statut text not null default 'a_chercher' check (statut in ('a_chercher','trouve','choisi','echec')),
  candidats jsonb not null default '[]', choisi jsonb, erreur text, cree_le timestamptz not null default now(), maj_le timestamptz not null default now()
);
alter table public.prosp_campagnes enable row level security; alter table public.prosp_contacts enable row level security;
alter table public.prosp_messages enable row level security; alter table public.prosp_refus enable row level security;
alter table public.videotheque enable row level security;
revoke all on public.prosp_campagnes, public.prosp_contacts, public.prosp_messages, public.prosp_refus, public.videotheque from anon, authenticated;
grant all on public.prosp_campagnes, public.prosp_contacts, public.prosp_messages, public.prosp_refus, public.videotheque to service_role;
