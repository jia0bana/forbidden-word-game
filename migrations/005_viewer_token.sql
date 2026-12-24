alter table submissions add column if not exists viewer_token text;

create unique index if not exists submissions_viewer_token_uidx
  on submissions (viewer_token)
  where viewer_token is not null;
