-- Pages « Enjeux » : ce que mesure chaque chiffre, et la comparaison européenne complète (moyenne, rang, pays).
alter table public.indicators add column if not exists quoi text, add column if not exists ue jsonb;
