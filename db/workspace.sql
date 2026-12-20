create table credentials (
  digest bytea primary key,
  actor uuid not null references users
);
create table history (
  artifact_id uuid not null references artifacts,
  revision integer not null,
  title text not null,
  body text not null,
  primary key (artifact_id,revision)
);
alter table artifacts add column modified timestamptz not null default now();
create index recent_artifacts on artifacts(owner_id,modified desc);
create function archive_revision() returns trigger language plpgsql as $$
begin
 insert into history values(old.id,old.revision,old.title,old.body);
 new.modified=now();
 return new;
end $$;
create trigger archive before update on artifacts for each row execute function archive_revision();
create view versions as
 select owner_id,id,revision,title,body from artifacts
 union all
 select a.owner_id,a.id,h.revision,h.title,h.body from artifacts a join history h on a.id=h.artifact_id;
