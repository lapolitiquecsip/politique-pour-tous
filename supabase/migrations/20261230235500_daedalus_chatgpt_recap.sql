-- DAEDALUS : récap du client, écrit avec chaque réponse de ChatGPT puis copié dans sa fiche.
alter table public.daedalus_chat_messages add column if not exists recap jsonb;
