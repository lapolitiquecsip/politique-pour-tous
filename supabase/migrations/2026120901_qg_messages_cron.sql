-- 09/12/2026 : le passage du co-CEO (chaque minute) se réveille aussi pour les messages d'information des agents
-- (table qg_messages : chasse d'Iris, bilan du compte, post qui décolle), pas seulement pour les demandes.
select cron.schedule('qg-co-ceo', '* * * * *', $$
  select net.http_post(
    url := 'https://rsudvwqgjesswmssqcvi.supabase.co/functions/v1/qg?action=passage',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-qg-token', (select decrypted_secret from vault.decrypted_secrets where name = 'qg_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  )
  -- Rien à faire s'il n'y a ni demande ni message à envoyer, ni récap dû : on n'appelle même pas la fonction.
  where exists (select 1 from public.qg_demandes where statut = 'a_valider' and whatsapp_envoye_le is null)
     or exists (select 1 from public.qg_messages where envoye_le is null)
     or extract(minute from now() at time zone 'Europe/Paris') = 0;
$$);
