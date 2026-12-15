-- 15/12/2026 : classement des candidats par popularité (onglet Candidats de /presidentielles-2027).
-- 1) moyenne au 1er tour dans les sondages des 60 derniers jours (toutes hypothèses où il figure) ;
-- 2) à défaut, nombre d'articles de la veille presse sur 30 jours.
-- Données publiques déjà affichées dans l'onglet Dynamiques ; aucun calcul inventé.
create or replace function public.popularite_candidats()
returns table(slug text, sondage numeric, nb_sondages int, presse int)
language sql stable security definer set search_path to 'public' as $$
  with s as (
    select r->>'slug' as slug, (r->>'pct')::numeric as pct
    from sondages, jsonb_array_elements(resultats) r
    where tour = 1 and date_fin > current_date - 60 and r->>'slug' is not null
  ), ps as (
    select slug, round(avg(pct), 1) sondage, count(*)::int nb from s group by slug
  ), pr as (
    select c as slug, count(*)::int n from media_articles, unnest(candidats) c
    where publie_le > now() - interval '30 days' group by c
  )
  select coalesce(ps.slug, pr.slug), ps.sondage, coalesce(ps.nb, 0), coalesce(pr.n, 0)
  from ps full join pr on pr.slug = ps.slug;
$$;
grant execute on function public.popularite_candidats() to anon, authenticated;
