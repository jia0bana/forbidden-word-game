alter table submissions add column if not exists google_sub text;

create unique index if not exists submissions_google_sub_uidx
  on submissions (google_sub)
  where google_sub is not null;

alter table game_state add column if not exists submission_limit integer not null default 20;

create table if not exists viewer_sessions (
  token_hash text primary key,
  google_sub text not null,
  display_name text not null default '',
  expires_at timestamptz not null
);
