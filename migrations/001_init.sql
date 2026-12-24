create table if not exists submissions (
  id text primary key,
  nickname text not null,
  zhuyin text not null,
  correct_answer text not null,
  done boolean not null default false,
  excluded_from_draw boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists game_state (
  id integer primary key,
  submissions_open boolean not null default true,
  selected_id text,
  final_guess text not null default '',
  answer_revealed boolean not null default false,
  winner_id text,
  draw_nonce integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into game_state (id)
values (1)
on conflict (id) do nothing;

create table if not exists host_sessions (
  token_hash text primary key,
  expires_at timestamptz not null
);

create table if not exists app_kv (
  key text primary key,
  value text not null
);

create table if not exists rate_limits (
  bucket text primary key,
  window_start timestamptz not null,
  hits integer not null
);

create index if not exists submissions_created_at_idx on submissions (created_at);
