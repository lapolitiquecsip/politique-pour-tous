-- Quiz présidentielle 2027 (22/12/2026) : 100 affirmations, positions sourcées des candidats, validation par Hippolyte
-- dans DAEDALUS (candidat par candidat) avant toute mise en ligne. Tables propres au quiz : la table `issues`
-- (partagée avec le comparateur) n'est pas touchée.
-- Le calcul du résultat se fait dans le navigateur : AUCUNE réponse d'internaute n'est envoyée ni stockée ici
-- (opinions politiques = données sensibles au sens du RGPD).

create table if not exists public.quiz_questions (
  num         int primary key check (num between 1 and 200),
  theme       text not null,
  affirmation text not null,
  explication text,                       -- le « ? » : 1 à 2 phrases neutres
  dans_30     boolean not null default false,  -- fait partie du quiz court
  actif       boolean not null default true,
  maj_le      timestamptz not null default now()
);

create table if not exists public.quiz_positions (
  candidate_id uuid not null references public.presidential_candidates(id) on delete cascade,
  question     int  not null references public.quiz_questions(num) on delete cascade,
  position     smallint check (position between -2 and 2),   -- null = position inconnue
  source_type  text check (source_type in ('programme', 'vote', 'declaration')),
  source_url   text,
  extrait      text,                      -- citation exacte de la source
  explication  text,                      -- pourquoi cette position, en une phrase
  statut       text not null default 'propose' check (statut in ('propose', 'valide', 'rejete')),
  propose_par  text,
  propose_le   timestamptz not null default now(),
  valide_par   text,
  valide_le    timestamptz,
  primary key (candidate_id, question),
  -- une position connue a toujours sa source et sa citation
  constraint quiz_position_sourcee check (position is null or (source_url is not null and extrait is not null and source_type is not null))
);
create index if not exists quiz_positions_question on public.quiz_positions (question);

create table if not exists public.quiz_candidats (
  candidate_id uuid primary key references public.presidential_candidates(id) on delete cascade,
  statut       text not null default 'a_valider' check (statut in ('a_valider', 'valide', 'retire')),
  note         text,
  valide_par   text,
  valide_le    timestamptz,
  maj_le       timestamptz not null default now()
);

alter table public.quiz_questions enable row level security;
alter table public.quiz_positions enable row level security;
alter table public.quiz_candidats enable row level security;
-- Lecture publique des questions actives seulement ; positions et candidats ne sont lus que par quiz_public()
-- (et écrits par la clé service : fonction Edge `quiz` de DAEDALUS, script des propositions).
drop policy if exists quiz_questions_lecture on public.quiz_questions;
create policy quiz_questions_lecture on public.quiz_questions for select to anon, authenticated using (actif);

-- Tout ce qu'il faut au quiz du site, en un appel : questions actives, candidats validés par Hippolyte et leurs
-- positions validées (les positions proposées par l'IA et pas encore relues ne sortent jamais).
create or replace function public.quiz_public()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'questions', coalesce((select jsonb_agg(jsonb_build_object('num', q.num, 'theme', q.theme, 'affirmation', q.affirmation,
                     'explication', q.explication, 'dans_30', q.dans_30) order by q.num)
                   from quiz_questions q where q.actif), '[]'::jsonb),
    'candidats', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'nom', c.full_name, 'parti', c.party,
                     'photo', c.photo_url, 'photo_credit', c.photo_credit,
                     'positions', coalesce((select jsonb_agg(jsonb_build_object('q', p.question, 'p', p.position, 't', p.source_type,
                                     'url', p.source_url, 'x', p.extrait, 'e', p.explication) order by p.question)
                                   from quiz_positions p join quiz_questions q2 on q2.num = p.question and q2.actif
                                   where p.candidate_id = c.id and p.statut = 'valide' and p.position is not null), '[]'::jsonb))
                   order by c.full_name)
                 from presidential_candidates c join quiz_candidats k on k.candidate_id = c.id
                 where k.statut = 'valide' and c.status = 'declared'), '[]'::jsonb),
    'maj_le', (select max(valide_le) from quiz_candidats where statut = 'valide')
  );
$$;
revoke all on function public.quiz_public() from public;
grant execute on function public.quiz_public() to anon, authenticated;

-- Contrôles automatiques avant la relecture d'Hippolyte : la citation retrouvée mot pour mot dans la page source
-- (script, pas l'IA), puis une seconde lecture par une autre IA qui vérifie que la citation dit bien ce que dit la position.
alter table public.quiz_positions add column if not exists verifie boolean not null default false;
alter table public.quiz_positions add column if not exists relecture text;   -- 'ok' | 'douteux : …'
