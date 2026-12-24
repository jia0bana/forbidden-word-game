alter table game_state add column if not exists final_guess_mime text;
alter table game_state add column if not exists final_guess_image bytea;
alter table game_state add column if not exists guess_rev integer not null default 0;
