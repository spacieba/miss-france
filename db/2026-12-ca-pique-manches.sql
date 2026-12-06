-- Ça pique sans tirage au sort : chaque alerte ouvre une manche où tout le monde peut jouer.
-- Une ligne de pique_draws par joueur et par manche (round_id = numéro de la manche).
-- Les anciennes lignes (tirages au sort) gardent round_id à NULL et ne gênent pas l'index.
alter table public.pique_draws add column if not exists round_id integer;
create unique index if not exists pique_draws_round_user on public.pique_draws (round_id, user_id);
