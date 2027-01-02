-- DAEDALUS (02/01/2027) : appels enregistrés depuis la fiche client. Seul le TEXTE est gardé, jamais le son.
-- Lu et écrit par la fonction « appels » et par ~/lpcs/chatgpt/parler.py (compte rendu) seulement.
create table if not exists public.daedalus_appels (
  id uuid primary key default gen_random_uuid(),
  client text not null,
  par text not null default '',
  etat text not null default 'en_cours' check (etat in ('en_cours', 'termine', 'resume', 'pret', 'erreur')),
  duree int not null default 0,
  compte_rendu text not null default '',
  debut timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists daedalus_appels_client on public.daedalus_appels (client, debut desc);
-- Un passage d'environ 30 secondes ; renvoyé deux fois, il n'est rangé qu'une fois.
create table if not exists public.daedalus_appels_passages (
  appel uuid not null references public.daedalus_appels (id) on delete cascade,
  n int not null,
  debut int not null default 0,
  texte text not null default '',
  primary key (appel, n)
);
alter table public.daedalus_appels enable row level security;
alter table public.daedalus_appels_passages enable row level security;
revoke all on public.daedalus_appels, public.daedalus_appels_passages from anon, authenticated;
-- Le message qui demande le compte rendu : le serveur y joint la transcription.
alter table public.daedalus_chat_messages add column if not exists appel uuid references public.daedalus_appels (id) on delete set null;
