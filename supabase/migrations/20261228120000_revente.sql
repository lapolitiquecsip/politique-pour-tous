-- Outil de revente d'Hippolyte (28/12/2026). Fermé à tous sauf la clé service :
-- fonction Edge « revente » pour l'app, script ~/lpcs/revente sur le serveur.
create table if not exists public.rev_offres (
  id text primary key, dom text not null, boutique text not null, titre text not null, marque text not null, type text not null, niche text not null, genre text not null default '',
  prix numeric not null check (prix > 0), barre numeric not null, remise int not null, tailles jsonb not null default '[]', image text, url text not null, ref text, modele text,
  ailleurs numeric, ailleurs_ou text, couleurs int, plus_bas numeric, premier timestamptz, baisse timestamptz,
  revente numeric not null, base text not null check (base in ('releve','appris','estime')), explication text, demande int not null, note int not null,
  vu timestamptz not null, fini boolean not null default false, suivi boolean not null default false, masque boolean not null default false
);
create index if not exists rev_offres_modele on public.rev_offres (modele);
-- Prix de revente observés par Hippolyte : ils remplacent peu à peu les estimations.
create table if not exists public.rev_cotes (
  id bigint generated always as identity primary key, modele text, marque text not null, type text not null, titre text, neuf numeric, prix numeric not null check (prix > 0),
  vendu boolean not null default false, ou text, le timestamptz not null default now()
);
create index if not exists rev_cotes_modele on public.rev_cotes (modele);
create table if not exists public.rev_stock (
  id uuid primary key default gen_random_uuid(), offre text, titre text not null, marque text, type text, modele text, image text, url text, boutique text, taille text, neuf numeric,
  statut text not null default 'achete' check (statut in ('achete','en_vente','vendu','rendu')),
  prix_achat numeric not null check (prix_achat >= 0), port_achat numeric not null default 0 check (port_achat >= 0), achete_le date not null default current_date, retour_avant date,
  prix_vise numeric, canal text, annonce text, prix_vendu numeric check (prix_vendu >= 0), frais numeric not null default 0 check (frais >= 0), cotis numeric, vendu_le date, notes text,
  rappele boolean not null default false, cree_le timestamptz not null default now(), maj_le timestamptz not null default now(),
  check (statut <> 'vendu' or (prix_vendu is not null and vendu_le is not null))
);
create table if not exists public.rev_reglages (id int primary key default 1 check (id = 1), valeurs jsonb not null default '{}', maj_le timestamptz not null default now());
insert into public.rev_reglages (id) values (1) on conflict do nothing;
create table if not exists public.rev_sources (dom text primary key, nom text not null, vu timestamptz not null, ok boolean not null, offres int not null default 0, erreur text);
create table if not exists public.rev_signaux (url text primary key, titre text not null, chaleur int, prix numeric, boutique text, categorie text, image text, le timestamptz not null);
alter table public.rev_offres enable row level security; alter table public.rev_cotes enable row level security; alter table public.rev_stock enable row level security;
alter table public.rev_reglages enable row level security; alter table public.rev_sources enable row level security; alter table public.rev_signaux enable row level security;
revoke all on public.rev_offres, public.rev_cotes, public.rev_stock, public.rev_reglages, public.rev_sources, public.rev_signaux from anon, authenticated;
