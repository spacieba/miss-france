-- Vote des costumes : jusqu'à 3 coups de cœur par joueur (une ligne par couple votant / look), au lieu d'un seul vote.
alter table public.costume_votes drop constraint costume_votes_pkey;
alter table public.costume_votes add primary key (voter_id, voted_for);
