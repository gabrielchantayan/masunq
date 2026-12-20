create table instance_owner (
 singleton boolean primary key default true check(singleton),
 actor uuid not null unique references users
);
create table agents (
 id uuid primary key default gen_random_uuid(),
 actor uuid not null references users,
 name text not null check(length(btrim(name)) between 1 and 80),
 digest bytea not null unique,
 last_used timestamptz,
 unique(actor,name)
);
alter table invitations add column expires timestamptz not null default now()+interval '7 days';
