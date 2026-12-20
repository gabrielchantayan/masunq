-- A null revision follows the artifact. Existing snapshots stay frozen.
alter table snapshots
  alter column title drop not null,
  alter column body drop not null,
  alter column revision drop not null,
  add constraint snapshot_content check (
    (revision is null and title is null and body is null) or
    (revision is not null and title is not null and body is not null)
  );
create index snapshots_by_artifact on snapshots(artifact_id);

create function publish_latest(actor uuid, artifact uuid)
returns uuid language sql as $$
  insert into snapshots (artifact_id)
    select id from artifacts where owner_id = actor and id = artifact
    returning token;
$$;

create or replace function read_snapshot(link uuid)
returns table (title text, body text, revision integer) language sql stable as $$
  select coalesce(s.title, a.title), coalesce(s.body, a.body), coalesce(s.revision, a.revision)
  from snapshots s join artifacts a on a.id = s.artifact_id
  where s.token = link;
$$;
