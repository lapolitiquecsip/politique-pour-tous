-- Revue de sécurité du 15/12/2026.
-- 1. Trois règles « ALL … using (true) » laissaient n'importe quel visiteur (clé
--    publique anon) modifier ou effacer les votes des députés, les scrutins et les
--    pétitions. Les scripts serveur écrivent avec la clé service_role, qui ignore
--    les règles : on supprime ces règles sans rien casser. La lecture publique reste.
drop policy if exists "Admin full access deputy_votes" on public.deputy_votes;
drop policy if exists "Admin full access scrutins" on public.scrutins;
drop policy if exists "Service role access for petitions" on public.petitions;
create policy "Admin full access deputy_votes" on public.deputy_votes for all using (public.is_admin()) with check (public.is_admin());
create policy "Admin full access scrutins" on public.scrutins for all using (public.is_admin()) with check (public.is_admin());

-- 2. Fonctions à droits élevés sans chemin de recherche figé (détournables).
alter function public.is_admin() set search_path = public;
alter function public.handle_new_user() set search_path = public;

-- 3. Fonctions de déclencheur : jamais appelables comme RPC depuis le navigateur.
revoke execute on function public.contenus_depuis_agenda() from anon, authenticated, public;
revoke execute on function public.contenus_depuis_iris() from anon, authenticated, public;
revoke execute on function public.limite_suivi_gratuit() from anon, authenticated, public;
revoke execute on function public.handle_new_user() from anon, authenticated, public;
