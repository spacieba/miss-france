-- Communautés : chaque joueur appartient à une communauté (jarrie, pivois, bouillac_leroyer).
-- Colonne nullable : les anciens comptes à distance seront invités à choisir à leur prochaine connexion.
alter table users add column if not exists community text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'users_community_check') then
    alter table users add constraint users_community_check check (community in ('jarrie', 'pivois', 'bouillac_leroyer'));
  end if;
end $$;
update users set community = 'jarrie' where location = 'home' and community is null;
