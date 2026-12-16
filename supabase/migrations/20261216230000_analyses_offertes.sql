-- Analyses approfondies OFFERTES (16/12/2026, demande d'Hippolyte) : un membre Premium ou Pro « offre » l'analyse
-- approfondie d'une loi ; quiconque a le lien la lit en entier, sans compte, avec un bandeau « cadeau » et l'invitation
-- à s'abonner. Sert aussi aux stories Instagram d'Hippolyte (montrer à quoi ressemble une analyse).
-- Le lien porte un code aléatoire (jamais l'identifiant du membre) ; la table n'est lisible par personne :
-- tout passe par les deux fonctions ci-dessous.

create table if not exists public.analyses_offertes (
  code text primary key,
  dossier_id uuid not null references public.legislative_dossiers(id) on delete cascade,
  offert_par uuid not null references auth.users(id) on delete cascade,
  offre text not null default 'premium',          -- 'premium' ou 'pro' : le niveau du membre qui l'offre
  cree_le timestamptz not null default now(),
  vues integer not null default 0,
  derniere_vue timestamptz,
  unique (offert_par, dossier_id)
);
alter table public.analyses_offertes enable row level security;
-- Aucune politique : ni lecture ni écriture directes, même pour le membre (les fonctions security definer s'en chargent).

-- Crée (ou retrouve) le lien d'un membre Premium/Pro pour une loi. 40 nouvelles lois offertes par jour au plus.
create or replace function public.offrir_analyse(p_dossier_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_niveau text;
  v_code text;
begin
  if auth.uid() is null then raise exception 'connexion requise'; end if;
  select case when coalesce(p.subscription_tier, 'free') = 'pro' then 'pro'
              when p.is_premium = true or p.subscription_tier = 'elite' then 'premium' end
    into v_niveau
    from public.profiles p where p.id = auth.uid();
  if v_niveau is null then raise exception 'réservé aux membres Premium et Pro'; end if;
  if not exists (select 1 from public.dossier_analyses_approfondies where dossier_id = p_dossier_id) then
    raise exception 'pas encore d''analyse approfondie pour ce texte';
  end if;
  select code into v_code from public.analyses_offertes where offert_par = auth.uid() and dossier_id = p_dossier_id;
  if v_code is not null then return v_code; end if;
  if (select count(*) from public.analyses_offertes where offert_par = auth.uid() and cree_le > now() - interval '1 day') >= 40 then
    raise exception 'limite de 40 analyses offertes par jour atteinte';
  end if;
  v_code := translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/=', '-_');
  insert into public.analyses_offertes (code, dossier_id, offert_par, offre) values (v_code, p_dossier_id, auth.uid(), v_niveau);
  return v_code;
end;
$$;
revoke all on function public.offrir_analyse(uuid) from public, anon;
grant execute on function public.offrir_analyse(uuid) to authenticated;

-- Lecture d'une analyse offerte par son code, pour n'importe qui (compte ou non). Compte la vue.
create or replace function public.public_analyse_offerte(p_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  o public.analyses_offertes;
  r jsonb;
begin
  if p_code is null or length(p_code) < 8 or length(p_code) > 40 then return null; end if;
  select * into o from public.analyses_offertes where code = p_code;
  if not found then return null; end if;
  select jsonb_build_object(
    'dossier_id', a.dossier_id,
    'titre', coalesce(t.display_title, d.title),
    'titre_officiel', d.title,
    'offre', o.offre,
    'analyse_loi', a.analyse_loi,
    'cadre', a.cadre,
    'sources', a.sources,
    'generated_at', a.generated_at
  ) into r
  from public.dossier_analyses_approfondies a
  join public.legislative_dossiers d on d.id = a.dossier_id
  left join public.dossier_display_title t on t.dossier_id = a.dossier_id::text
  where a.dossier_id = o.dossier_id;
  if r is null then return null; end if;
  update public.analyses_offertes set vues = vues + 1, derniere_vue = now() where code = p_code;
  return r;
end;
$$;
revoke all on function public.public_analyse_offerte(text) from public;
grant execute on function public.public_analyse_offerte(text) to anon, authenticated;
