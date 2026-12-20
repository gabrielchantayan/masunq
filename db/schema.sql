-- Only trusted callers supply authenticated actor UUIDs. Registration policy
-- and invitation issuance are administrative writes, not user operations.
create table registration (
  singleton boolean primary key default true check (singleton),
  mode text not null check (mode in ('closed', 'open', 'invite-only'))
);
insert into registration (mode) values ('closed');

create table invitations (token uuid primary key default gen_random_uuid(), expires timestamptz not null default now()+interval '7 days');
create table users (id uuid primary key);

create function register_user(actor uuid, invite uuid default null)
returns boolean language plpgsql as $$
declare policy text;
begin
  select mode into policy from registration for share;
  if policy = 'invite-only' then
    delete from invitations where token = invite and expires > clock_timestamp();
    if not found then return false; end if;
  elsif policy is distinct from 'open' then
    return false;
  end if;
  insert into users values (actor);
  return true;
end $$;

create table artifacts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users,
  title text not null,
  body text not null,
  revision integer not null default 1 check (revision > 0)
);

create function create_artifact(actor uuid, new_title text, new_body text)
returns uuid language sql as $$
  insert into artifacts (owner_id, title, body) values (actor, new_title, new_body) returning id;
$$;

create function read_artifact(actor uuid, artifact uuid)
returns table (title text, body text, revision integer) language sql stable as $$
  select title, body, revision from artifacts where owner_id = actor and id = artifact;
$$;

-- Positive revision on success, zero on conflict, NULL if missing or not owned.
create function update_artifact(actor uuid, artifact uuid, expected integer, new_title text, new_body text)
returns integer language plpgsql as $$
declare saved integer;
begin
  update artifacts set title = new_title, body = new_body, revision = revision + 1
    where owner_id = actor and id = artifact and revision = expected
    returning revision into saved;
  if found then return saved; end if;
  return (select 0 from artifacts where owner_id = actor and id = artifact);
end $$;

create table styles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users,
  name text not null check (btrim(name) <> ''),
  markdown text not null,
  unique (owner_id, name)
);

create table style_shares (
  recipient_id uuid references users,
  style_id uuid references styles,
  primary key (recipient_id, style_id)
);

create function save_style(actor uuid, style_name text, content text)
returns uuid language sql as $$
  insert into styles (owner_id, name, markdown) values (actor, style_name, content)
  on conflict (owner_id, name) do update set markdown = excluded.markdown returning id;
$$;

create function list_styles(actor uuid) returns setof styles language sql stable as $$
  select * from styles where owner_id = actor
    or id in (select style_id from style_shares where recipient_id = actor);
$$;

create function share_style(actor uuid, style uuid, recipient uuid, enabled boolean)
returns boolean language plpgsql strict as $$
begin
  if not exists (select from styles where owner_id = actor and id = style) then
    return false;
  end if;
  if enabled then
    insert into style_shares values (recipient, style) on conflict do nothing;
  else
    delete from style_shares where recipient_id = recipient and style_id = style;
  end if;
  return true;
end $$;

create table snapshots (
  token uuid primary key default gen_random_uuid(),
  artifact_id uuid not null references artifacts,
  title text not null,
  body text not null,
  revision integer not null check (revision > 0)
);

create function publish_snapshot(actor uuid, artifact uuid, expected integer)
returns uuid language sql as $$
  insert into snapshots (artifact_id, title, body, revision)
    select id, title, body, revision from artifacts
    where owner_id = actor and id = artifact and revision = expected
    returning token;
$$;

create function read_snapshot(link uuid)
returns table (title text, body text, revision integer) language sql stable as $$
  select title, body, revision from snapshots where token = link;
$$;

create function revoke_snapshot(actor uuid, link uuid)
returns boolean language plpgsql as $$
begin
  delete from snapshots using artifacts
    where token = link and artifact_id = artifacts.id and owner_id = actor;
  return found;
end $$;
