-- 17/12/2026 : le déclencheur qui crée une ligne « mesure » pour chaque post relevé ne visait que lpcs et chinois
-- (WHEN écrit en dur) : un nouveau compte créé dans DAEDALUS n'aurait jamais vu ses posts dans sa carte Projets.
-- Désormais : tout compte présent dans la table comptes.
drop trigger if exists contenus_depuis_iris on public.iris_nos_posts;

create or replace function public.contenus_depuis_iris() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from comptes where slug = coalesce(new.projet, 'lpcs')) then return new; end if;
  insert into contenus (compte, source, jour, format, legende, etape, plateformes, duree_s, publications, publie_le, mesures)
  values (coalesce(new.projet, 'lpcs'), 'iris:' || new.id, (new.publie_le at time zone 'Europe/Paris')::date, new.format, new.legende,
          'mesure', array[new.plateforme], new.duree_s,
          jsonb_build_object(new.plateforme, jsonb_build_object('url', new.url, 'post_id', new.post_id, 'le', new.publie_le)),
          new.publie_le, jsonb_build_object('dernier', new.dernier))
  on conflict (source) do update set legende = excluded.legende, duree_s = excluded.duree_s, publications = excluded.publications,
    publie_le = excluded.publie_le, mesures = contenus.mesures || excluded.mesures;
  return new;
end $$;
revoke execute on function public.contenus_depuis_iris() from anon, authenticated, public;

create trigger contenus_depuis_iris after insert or update on public.iris_nos_posts
  for each row execute function public.contenus_depuis_iris();
