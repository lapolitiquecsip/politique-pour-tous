-- Liens de suivi des réseaux sociaux (02/12/2026, demande d'Hippolyte) : « ?via=<code> » dans l'adresse
-- (src/lib/liens-suivi.ts du site) dit par quel lien d'Instagram, de LinkedIn ou de TikTok la visite
-- arrive. Une colonne de plus dans site_events, un paramètre de plus (facultatif) pour l'écriture,
-- une clé « liens » de plus dans les statistiques de l'administration. Même mesure d'audience qu'avant
-- (anonyme, 13 mois, droit d'opposition).

alter table public.site_events add column if not exists via text;
create index if not exists site_events_via on public.site_events (via, at) where via is not null;

-- Nouvelle signature (p_via facultatif) : l'ancienne est retirée pour qu'un appel sans p_via ne soit
-- pas ambigu ; le site appelle avec ou sans p_via.
drop function if exists public.enregistrer_evenement(text, text, text, text, text, text, text, text, text);
create function public.enregistrer_evenement(p_kind text, p_name text, p_path text, p_referrer text, p_visiteur text,
  p_session text, p_device text, p_ref text, p_niveau text, p_via text default '')
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if p_kind not in ('vue', 'action') or coalesce(p_path, '') = ''
     or coalesce(p_session, '') = '' or coalesce(p_visiteur, '') = '' then
    return;
  end if;
  -- Une session qui envoie plus de 300 événements en une heure est un robot ou
  -- une boucle : on cesse d'enregistrer, sans erreur.
  if (select count(*) from site_events
      where session = left(p_session, 64) and at > now() - interval '1 hour') >= 300 then
    return;
  end if;
  insert into site_events (kind, name, path, referrer, visiteur, session, device, ref_code, niveau, via)
  values (p_kind, left(p_name, 60), left(p_path, 300), left(p_referrer, 120), left(p_visiteur, 64),
          left(p_session, 64), left(p_device, 20), nullif(left(upper(trim(p_ref)), 40), ''), left(p_niveau, 10),
          nullif(left(lower(regexp_replace(coalesce(p_via, ''), '[^a-zA-Z0-9-]', '', 'g')), 40), ''));
  -- Ménage occasionnel : 13 mois au plus (recommandation CNIL).
  if random() < 0.002 then
    delete from site_events where at < now() - interval '13 months';
  end if;
end $function$;
grant execute on function public.enregistrer_evenement(text, text, text, text, text, text, text, text, text, text) to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.statistiques_site(p_jours integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  debut timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_jours, 30), 400)));
  minuit timestamptz := (date_trunc('day', now() at time zone 'Europe/Paris')) at time zone 'Europe/Paris';
begin
  if not est_administrateur() then raise exception 'Réservé aux administrateurs du site'; end if;
  return jsonb_build_object(
    -- Début de l'historique : une période plus longue que lui affiche les mêmes chiffres.
    'debut_mesure', (select min(at) from site_events),
    -- Ce qui intéresse : vues, visiteurs et temps passé par rubrique. Le temps d'une
    -- page est l'écart jusqu'à la page suivante de la même visite (plafonné à 30 min) ;
    -- la dernière page d'une visite n'a pas de durée connue et n'entre pas dans la moyenne.
    'rubriques', (select coalesce(jsonb_agg(x order by x.vues desc), '[]'::jsonb) from (
        select rubrique, count(*) as vues, count(distinct visiteur) as visiteurs, round(avg(duree))::int as temps_moyen
        from (
          select visiteur,
            -- Temps d'une page : écart jusqu'à la page suivante de la même visite. Au-delà de 30 min, le
            -- visiteur était parti (onglet resté ouvert) : durée inconnue, hors moyenne (avant le
            -- 02/12, l'écart était plafonné à 30 min et comptait, d'où des moyennes de 20 min par page).
            case when lead(at) over (partition by session order by at) - at <= interval '30 minutes'
                 then extract(epoch from (lead(at) over (partition by session order by at) - at)) end as duree,
            case
              when path = '/' then 'Accueil'
              when path like '/lois%' then 'Lois'
              when path like '/deputes%' then 'Députés'
              when path like '/senateurs%' then 'Sénateurs'
              when path like '/eurodeputes%' or path like '/europe%' or path like '/groupes-europeens%' then 'Europe'
              when path like '/presidentielles-2027%' then 'Présidentielles 2027'
              when path like '/local%' or path like '/departements%' or path like '/maires%' then 'Local'
              when path like '/executif%' or path like '/presidents%' then 'Exécutif'
              when path like '/partis%' then 'Partis'
              when path like '/institutions%' or path like '/vocabulaire%' or path like '/faq%' then 'Comprendre'
              when path like '/comparateur%' then 'Comparateur'
              when path like '/promesses%' then 'Promesses'
              when path like '/calendrier%' then 'Agenda'
              when path like '/premium%' or path like '/success%' then 'Offres'
              when path like '/dashboard%' or path like '/parrainage%' then 'Espace personnel'
              when path like '/login%' or path like '/auth%' then 'Connexion'
              else 'Autres pages'
            end as rubrique
          from site_events where at >= debut and kind = 'vue' and path not like '/admin%'
        ) v group by rubrique) x),
    'entrees', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (
        select path, count(*) as n from (
          select distinct on (session) session, path from site_events
          where at >= debut and kind = 'vue' and path not like '/admin%' order by session, at) s
        group by path order by n desc limit 10) x),
    -- Une visite = une suite d'événements du même onglet sans pause de plus de 30 min (avant le 02/12 :
    -- tout l'onglet, d'où « 422 min » quand des onglets restaient ouverts des jours).
    'duree_moyenne_visite', (select round(avg(d))::int from (
        select extract(epoch from (max(at) - min(at))) as d from (
          select session, at, sum(nouvelle) over (partition by session order by at) as visite from (
            select session, at,
              case when lag(at) over w is null or at - lag(at) over w > interval '30 minutes' then 1 else 0 end as nouvelle
            from site_events where at >= debut and path not like '/admin%'
            window w as (partition by session order by at)) e) v
        group by session, visite having count(*) > 1) s),
    'en_ligne', (select count(distinct visiteur) from site_events where at > now() - interval '5 minutes'),
    'en_ligne_pages', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select path, count(distinct visiteur) as n from site_events
        where at > now() - interval '5 minutes' and kind = 'vue' group by path order by n desc limit 8) x),
    'aujourdhui', (select jsonb_build_object('vues', count(*) filter (where kind = 'vue'), 'visiteurs', count(distinct visiteur))
        from site_events where at >= minuit),
    'periode', (select jsonb_build_object('vues', count(*) filter (where kind = 'vue'), 'visiteurs', count(distinct visiteur),
        'sessions', count(distinct session)) from site_events where at >= debut),
    'par_jour', (select coalesce(jsonb_agg(x order by x.jour), '[]'::jsonb) from (
        select (at at time zone 'Europe/Paris')::date as jour, count(*) filter (where kind = 'vue') as vues,
               count(distinct visiteur) as visiteurs
        from site_events where at >= debut group by 1) x),
    'par_heure', (select coalesce(jsonb_agg(x order by x.heure), '[]'::jsonb) from (
        select extract(hour from at at time zone 'Europe/Paris')::int as heure, count(*) filter (where kind = 'vue') as vues
        from site_events where at >= minuit group by 1) x),
    'pages', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select path, count(*) as vues, count(distinct visiteur) as visiteurs from site_events
        where at >= debut and kind = 'vue' and path not like '/admin%' group by path order by vues desc limit 20) x),
    'sources', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select coalesce(nullif(referrer, ''), '(accès direct)') as source, count(distinct session) as sessions
        from site_events where at >= debut and kind = 'vue' group by 1 order by 2 desc limit 15) x),
    -- Liens de suivi des réseaux sociaux (02/12/2026) : par code « via », les visites arrivées par ce
    -- lien et ce qu'elles donnent ; une action porte le lien de sa visite, ou le dernier lien suivi
    -- dans les 30 jours (inscription ou paiement faits plus tard).
    'liens', (select coalesce(jsonb_agg(x order by x.sessions desc), '[]'::jsonb) from (
        select v.via, v.sessions, v.visiteurs, v.vues, v.inscriptions, v.clics_offres, v.clics_paiement, v.paiements,
          (select round(avg(extract(epoch from (s.t1 - s.t0))))::int from (
             select min(at) as t0, max(at) as t1 from (
               select session, at, sum(nouvelle) over (partition by session order by at) as visite from (
                 select session, at,
                   case when lag(at) over w is null or at - lag(at) over w > interval '30 minutes' then 1 else 0 end as nouvelle
                 from site_events where at >= debut and via = v.via and kind = 'vue'
                 window w as (partition by session order by at)) e) x
             group by session, visite having count(*) > 1) s) as duree_moyenne
        from (
          select via,
            count(distinct session) filter (where kind = 'vue') as sessions,
            count(distinct visiteur) filter (where kind = 'vue') as visiteurs,
            count(*) filter (where kind = 'vue') as vues,
            count(*) filter (where kind = 'action' and name = 'inscription') as inscriptions,
            count(*) filter (where kind = 'action' and name = 'clic_offres') as clics_offres,
            count(*) filter (where kind = 'action' and name = 'clic_paiement') as clics_paiement,
            count(*) filter (where kind = 'action' and name = 'paiement_reussi') as paiements
          from site_events where at >= debut and via is not null and path not like '/admin%' group by via) v) x),
    'appareils', (select coalesce(jsonb_object_agg(coalesce(device, 'inconnu'), n), '{}'::jsonb) from (
        select device, count(distinct visiteur) as n from site_events where at >= debut group by device) x),
    'actions', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select name, count(*) as n, count(distinct visiteur) as visiteurs from site_events
        where at >= debut and kind = 'action' group by name order by n desc) x),
    'flux', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select at, kind, name, path, device, niveau from site_events order by at desc limit 40) x),
    'comptes', (select jsonb_build_object(
        'total', count(*),
        'premium', count(*) filter (where subscription_tier = 'elite'),
        'pro', count(*) filter (where subscription_tier = 'pro'),
        'nouveaux', (select count(*) from auth.users where created_at >= debut)) from profiles)
  );
end $function$;
