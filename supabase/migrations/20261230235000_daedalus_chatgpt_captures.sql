-- DAEDALUS : captures jointes à une question (chemins dans l'espace privé « daedalus-clients »).
alter table public.daedalus_chat_messages add column if not exists images text[] not null default '{}';
