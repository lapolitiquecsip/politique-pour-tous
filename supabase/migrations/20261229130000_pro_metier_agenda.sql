-- Accueil Pro par métier et rubrique « agenda » des e-mails à la carte (29/12/2026).
alter table public.user_preferences add column if not exists metier text;
alter table public.user_preferences drop constraint if exists user_preferences_metier_ok;
alter table public.user_preferences add constraint user_preferences_metier_ok check (metier is null or metier in ('collaborateur','affaires_publiques','journaliste','elu','association','autre'));
comment on column public.user_preferences.metier is 'Métier déclaré par l''abonné Pro à l''accueil : prépare ses e-mails et ses rubriques (facultatif).';
create or replace function public.desabonner_digest(p_jeton uuid, p_categorie text) returns text language plpgsql security definer set search_path = public as $$
begin
  if p_categorie = 'tout' then
    update user_preferences set abonnements_pro = '{}'::jsonb, updated_at = now() where jeton_desabo = p_jeton;
  elsif p_categorie in ('agenda', 'commissions', 'textes', 'jo', 'elus', 'amendements_elus', 'votes_amendements', 'europe', 'territoire') then
    update user_preferences set abonnements_pro = abonnements_pro || jsonb_build_object(p_categorie, 'aucun'), updated_at = now()
     where jeton_desabo = p_jeton;
  else
    return 'inconnu';
  end if;
  if not found then return 'inconnu'; end if;
  return 'ok';
end $$;
notify pgrst, 'reload schema';
