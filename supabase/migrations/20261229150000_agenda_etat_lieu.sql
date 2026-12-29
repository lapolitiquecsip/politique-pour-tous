-- Agenda du Parlement : état officiel (Confirmé, Eventuel, Annulé), lieu, ouverture à la presse, captation vidéo.
alter table public.events
  add column if not exists etat text,
  add column if not exists lieu text,
  add column if not exists ouverte_presse boolean,
  add column if not exists filmee boolean;
notify pgrst, 'reload schema';
