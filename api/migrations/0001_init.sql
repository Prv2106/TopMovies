-- TopMovies schema. Plain Postgres: runs on embedded PGlite locally and on Supabase/any Postgres.
-- TMDB terms forbid caching their data for more than 6 months, so we store only movie IDs.

create table users (
  id            bigint generated always as identity primary key,
  username      text not null,
  display_name  text not null,
  email         text not null,
  password_hash text not null,
  created_at    timestamptz not null default now()
);
create unique index users_username_key on users (lower(username));
create unique index users_email_key on users (lower(email));

create table sessions (
  token_hash text primary key,
  user_id    bigint not null references users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user_idx on sessions (user_id);

create table library_items (
  user_id    bigint not null references users (id) on delete cascade,
  list       text not null check (list in ('favorites', 'watchlist')),
  movie_id   integer not null check (movie_id > 0),
  created_at timestamptz not null default now(),
  primary key (user_id, list, movie_id)
);

create table posts (
  id         bigint generated always as identity primary key,
  user_id    bigint not null references users (id) on delete cascade,
  movie_id   integer not null check (movie_id > 0),
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);
create index posts_user_idx on posts (user_id);

-- On Supabase every public table is reachable through its REST API with the anon key.
-- RLS with no policies blocks that path; the API server connects as the table owner and is unaffected.
alter table users enable row level security;
alter table sessions enable row level security;
alter table library_items enable row level security;
alter table posts enable row level security;
