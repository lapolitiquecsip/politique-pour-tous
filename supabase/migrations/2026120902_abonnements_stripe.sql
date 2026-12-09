-- Abonnés précis (09/12/2026) : l'état Stripe de chaque compte (fonction Edge « abonnements ») et des totaux qui
-- distinguent les abonnés PAYANTS, les ESSAIS gratuits et les accès OFFERTS. Revenu = somme réelle des abonnements
-- payants (ramenés au mois), essais et accès offerts exclus.
alter table public.profiles add column if not exists abonnement jsonb;

create or replace function public.membres_admin()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if not est_administrateur() then raise exception 'Réservé aux administrateurs du site'; end if;
  return jsonb_build_object(
    'totaux', (select jsonb_build_object(
        'comptes', count(*),
        'confirmes', count(*) filter (where u.email_confirmed_at is not null),
        'premium', count(*) filter (where p.subscription_tier = 'elite'),
        'pro', count(*) filter (where p.subscription_tier = 'pro'),
        'offerts', count(*) filter (where p.niveau_offert and p.subscription_tier in ('elite', 'pro')),
        -- Stripe fait foi : payants (actif ou impayé en relance), essais (trialing), hors accès offerts.
        'payants_premium', count(*) filter (where not coalesce(p.niveau_offert, false) and p.abonnement->>'statut' in ('active', 'past_due') and p.abonnement->>'offre' = 'premium'),
        'payants_pro', count(*) filter (where not coalesce(p.niveau_offert, false) and p.abonnement->>'statut' in ('active', 'past_due') and p.abonnement->>'offre' = 'pro'),
        'essais', count(*) filter (where p.abonnement->>'statut' = 'trialing'),
        'essais_pro', count(*) filter (where p.abonnement->>'statut' = 'trialing' and p.abonnement->>'offre' = 'pro'),
        'sans_abonnement', count(*) filter (where p.subscription_tier in ('elite', 'pro') and not coalesce(p.niveau_offert, false) and coalesce(p.abonnement->>'statut', 'aucun') not in ('active', 'past_due', 'trialing')),
        'revenu_mensuel', round(coalesce(sum((p.abonnement->>'mensuel')::numeric) filter (where not coalesce(p.niveau_offert, false) and p.abonnement->>'statut' in ('active', 'past_due')), 0), 2),
        'revenu_mode_test', bool_or(p.abonnement->>'statut' in ('active', 'past_due', 'trialing') and (p.abonnement->>'livemode')::boolean is false),
        'synchro_stripe', max(p.abonnement->>'maj_le'),
        'nouveaux_7j', count(*) filter (where u.created_at > now() - interval '7 days'),
        'nouveaux_30j', count(*) filter (where u.created_at > now() - interval '30 days'),
        'actifs_7j', count(*) filter (where u.last_sign_in_at > now() - interval '7 days'),
        'parraines', count(*) filter (where p.parrain_id is not null),
        -- ancien calcul (prix catalogue × niveaux), gardé pour comparaison
        'revenu_mensuel_estime', round(3.99 * count(*) filter (where p.subscription_tier = 'elite' and not p.niveau_offert)
                                       + 24.99 * count(*) filter (where p.subscription_tier = 'pro' and not p.niveau_offert), 2))
      from auth.users u left join profiles p on p.id = u.id),
    'inscriptions_par_jour', (select coalesce(jsonb_agg(x order by x.jour), '[]'::jsonb) from (
        select (u.created_at at time zone 'Europe/Paris')::date as jour, count(*) as n
        from auth.users u where u.created_at > now() - interval '60 days' group by 1) x),
    'membres', (select coalesce(jsonb_agg(x order by x.cree_le desc), '[]'::jsonb) from (
        select u.id, u.email, u.created_at as cree_le, u.last_sign_in_at as derniere_connexion,
               u.email_confirmed_at is not null as confirme,
               coalesce(p.subscription_tier, 'free') as niveau,
               coalesce(p.niveau_offert, false) as offert,
               p.abonnement,
               p.stripe_customer_id,
               (select email from auth.users pu where pu.id = p.parrain_id) as parrain,
               (select count(*) from profiles f where f.parrain_id = u.id) as filleuls,
               exists (select 1 from administrateurs a where a.user_id = u.id) as administrateur
        from auth.users u left join profiles p on p.id = u.id
        order by u.created_at desc limit 5000) x)
  );
end $function$;
