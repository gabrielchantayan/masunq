set local lock_timeout = '5s';
create table accounts (
 actor uuid primary key references users,
 username text not null check (username ~ '^[a-z0-9_.-]{3,40}$') unique,
 password_hash text not null,
 email text,
 display_name text not null,
 avatar text not null default '',
 failures int not null default 0,
 retry_after timestamptz
);
create table sessions (
 id uuid primary key default gen_random_uuid(),
 digest bytea unique not null,
 actor uuid not null references accounts,
 device text not null,
 created timestamptz not null default now(),
 expires timestamptz not null
);
create index sessions_by_actor on sessions(actor,expires);
