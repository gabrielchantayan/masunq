create table live_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users,
  agent_id uuid not null,
  external_id text not null,
  name text,
  unique(owner_id, agent_id, external_id)
);

-- Keep the author label after a key is revoked. Never store a key here.
create table activity (
  seq bigint generated always as identity primary key,
  owner_id uuid not null references users,
  artifact_id uuid not null references artifacts,
  revision integer not null,
  agent_id uuid,
  agent_name text,
  session_id uuid references live_sessions,
  unique(artifact_id, revision)
);
create index activity_feed on activity(owner_id,seq desc);
create index activity_agent on activity(owner_id,agent_id,seq desc);
create index activity_session on activity(owner_id,session_id,seq desc);
insert into activity(owner_id,artifact_id,revision)
  select owner_id,id,revision from artifacts order by modified,id;
