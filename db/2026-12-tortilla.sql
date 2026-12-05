-- Tortilla challenge (duels par tirage au sort) + retrait du quiz du total des points
alter table public.official_results add column if not exists tortilla jsonb;
alter table public.scores add column if not exists tortilla_points integer not null default 0;
alter table public.users add column if not exists tortilla_out boolean not null default false;

create table if not exists public.tortilla_duels (
  id bigint generated always as identity primary key,
  a_id bigint not null references public.users(id) on delete cascade,
  b_id bigint not null references public.users(id) on delete cascade,
  winner_id bigint references public.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'won', 'draw')),
  points integer not null default 0,
  drawn_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (a_id <> b_id)
);
-- Un seul duel en attente à la fois
create unique index if not exists tortilla_duels_one_pending on public.tortilla_duels ((true)) where status = 'pending';
create index if not exists tortilla_duels_a on public.tortilla_duels (a_id);
create index if not exists tortilla_duels_b on public.tortilla_duels (b_id);
create index if not exists tortilla_duels_winner on public.tortilla_duels (winner_id);

alter table public.tortilla_duels enable row level security;
grant select, insert, update, delete on public.tortilla_duels to miss_app;

-- Le quiz ne compte plus : le total est recalculé sans lui (les anciennes réponses restent en base, inutilisées).
-- Les tirages du Tortilla challenge passent par le même cron que Ça pique (/api/pique/tick).
update public.scores set total_score = culture_g_score + pronostics_score + defis_score + blind_points + karaoke_points + pique_points + tortilla_points;
