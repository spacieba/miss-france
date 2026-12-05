-- Mini-jeux en duel (Puissance 4, Géo express) + Géo express en solo
alter table public.scores add column if not exists mini_points integer not null default 0;

create table if not exists public.mini_games (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('p4', 'geo')),
  a_id bigint not null references public.users(id) on delete cascade,   -- celui qui défie
  b_id bigint not null references public.users(id) on delete cascade,   -- celui qui est défié
  status text not null default 'invited' check (status in ('invited', 'playing', 'done')),
  first integer not null default 1,            -- Puissance 4 : qui commence (1 = a, 2 = b)
  moves jsonb not null default '[]'::jsonb,    -- Puissance 4 : colonnes jouées, dans l'ordre
  level text,                                  -- Géo express : facile / moyen / difficile
  mode text,                                   -- Géo express : dept / carte
  questions jsonb,                             -- Géo express : les dix villes, les mêmes pour les deux
  a_state jsonb,
  b_state jsonb,
  winner_id bigint references public.users(id) on delete cascade,
  result text,                                 -- win / draw / forfeit / timeout
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (a_id <> b_id)
);
create index if not exists mini_games_a on public.mini_games (a_id);
create index if not exists mini_games_b on public.mini_games (b_id);
create index if not exists mini_games_winner on public.mini_games (winner_id);

create table if not exists public.geo_runs (
  id bigint generated always as identity primary key,
  user_id bigint not null references public.users(id) on delete cascade,
  mode text not null default 'dept',
  level text not null,
  questions jsonb not null,
  state jsonb not null,
  score integer not null default 0,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists geo_runs_user on public.geo_runs (user_id);

alter table public.mini_games enable row level security;
alter table public.geo_runs enable row level security;
grant select, insert, update, delete on public.mini_games, public.geo_runs to miss_app;
