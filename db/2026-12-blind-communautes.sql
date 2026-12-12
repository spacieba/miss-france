-- Blind test joué à part par une communauté à distance : état du blind test de chaque salle (clé = communauté).
alter table public.official_results add column if not exists blind_rooms jsonb not null default '{}'::jsonb;
