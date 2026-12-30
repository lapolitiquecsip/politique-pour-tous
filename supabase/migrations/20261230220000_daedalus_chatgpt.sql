-- DAEDALUS (30/12/2026) : ChatGPT dans l'application. Les réponses sont écrites par le serveur (~/lpcs/chatgpt) avec l'abonnement d'Hippolyte.
-- Rien n'est lisible avec la clé publique : tout passe par la fonction « chatgpt ».
create table if not exists public.daedalus_chat_fils (
  id uuid primary key default gen_random_uuid(),
  titre text not null default 'Nouvelle discussion',
  client text,
  contexte text not null default '',
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create table if not exists public.daedalus_chat_messages (
  id bigint generated always as identity primary key,
  fil uuid not null references public.daedalus_chat_fils (id) on delete cascade,
  role text not null check (role in ('moi', 'chatgpt')),
  texte text not null default '',
  etat text not null default 'ok' check (etat in ('attente', 'en_cours', 'ok', 'erreur')),
  le timestamptz not null default now()
);
create index if not exists daedalus_chat_messages_fil on public.daedalus_chat_messages (fil, id);
create index if not exists daedalus_chat_messages_attente on public.daedalus_chat_messages (id) where etat in ('attente', 'en_cours');
alter table public.daedalus_chat_fils enable row level security;
alter table public.daedalus_chat_messages enable row level security;
revoke all on public.daedalus_chat_fils, public.daedalus_chat_messages from anon, authenticated;
