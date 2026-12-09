-- Coups de cœur sur photo : premier pronostic, avant l'émission (liste de noms de candidates)
alter table public.pronostics add column if not exists photo_picks jsonb;
