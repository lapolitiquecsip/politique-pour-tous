-- Analyses offertes, v2 (17/12/2026, retour d'Hippolyte) : pour ouvrir le cadeau, la personne CRÉE UN COMPTE (gratuit) ;
-- une fois connectée, même en compte classique, elle lit l'analyse offerte, et la garde : sur la page de la loi aussi.
-- Sans compte, le lien ne montre que le cadeau (titre de la loi, sommaire des mesures), jamais le contenu.

create table if not exists public.analyses_offertes_recues (
  user_id uuid not null references auth.users(id) on delete cascade,
  dossier_id uuid not null references public.legislative_dossiers(id) on delete cascade,
  code text not null references public.analyses_offertes(code) on delete cascade,
  recu_le timestamptz not null default now(),
  primary key (user_id, dossier_id)
);
alter table public.analyses_offertes_recues enable row level security;
-- Aucune politique : tout passe par les fonctions ci-dessous.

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
  update public.analyses_offertes set vues = vues + 1, derniere_vue = now() where code = p_code;

  if auth.uid() is null then
    -- Sans compte : le paquet cadeau, pas son contenu.
    select jsonb_build_object(
      'verrouille', true,
      'dossier_id', a.dossier_id,
      'titre', coalesce(t.display_title, d.title),
      'offre', o.offre,
      'mesures', coalesce(jsonb_array_length(a.analyse_loi->'mesures'), 0),
      'chiffres', coalesce(jsonb_array_length(a.analyse_loi->'chiffres_cles'), 0),
      'titres', coalesce((select jsonb_agg(m->>'titre') from (select m from jsonb_array_elements(coalesce(a.analyse_loi->'mesures', '[]'::jsonb)) m limit 6) x), '[]'::jsonb)
    ) into r
    from public.dossier_analyses_approfondies a
    join public.legislative_dossiers d on d.id = a.dossier_id
    left join public.dossier_display_title t on t.dossier_id = a.dossier_id::text
    where a.dossier_id = o.dossier_id;
    return r;
  end if;

  -- Connecté (quel que soit son niveau) : le cadeau est ouvert et rangé dans son compte.
  insert into public.analyses_offertes_recues (user_id, dossier_id, code) values (auth.uid(), o.dossier_id, o.code)
    on conflict (user_id, dossier_id) do nothing;
  select jsonb_build_object(
    'verrouille', false,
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
  return r;
end;
$$;
revoke all on function public.public_analyse_offerte(text) from public;
grant execute on function public.public_analyse_offerte(text) to anon, authenticated;

-- Une analyse REÇUE en cadeau par le membre connecté, pour la page de la loi (null sinon).
create or replace function public.analyse_recue(p_dossier_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('analyse_loi', a.analyse_loi, 'cadre', a.cadre, 'sources', a.sources, 'generated_at', a.generated_at, 'offre', o.offre)
  from public.analyses_offertes_recues r
  join public.analyses_offertes o on o.code = r.code
  join public.dossier_analyses_approfondies a on a.dossier_id = r.dossier_id
  where r.user_id = auth.uid() and r.dossier_id = p_dossier_id;
$$;
revoke all on function public.analyse_recue(uuid) from public, anon;
grant execute on function public.analyse_recue(uuid) to authenticated;
