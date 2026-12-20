import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';

const dir = await mkdtemp(`${process.cwd()}/.pg-`);
const password = randomUUID();
const server = new EmbeddedPostgres({
  databaseDir: `${dir}/data`, password, user: 'postgres',
  postgresFlags: ['-c', 'listen_addresses=', '-k', dir],
  onLog() {},
});
const pool = new pg.Pool({ host: dir, port: 5432, database: 'postgres', user: 'postgres', password });
const rows = async (sql, ...args) => (await pool.query(sql, args)).rows;
const value = async (sql, ...args) => (await rows(sql, ...args))[0].result;

before(async () => {
  await server.initialise();
  await server.start();
  await pool.query(await readFile('schema.sql', 'utf8'));
});
after(async () => {
  await pool.end();
  await server.stop();
  await rm(dir, { recursive: true });
});

const register = (actor, token = null) => value('select register_user($1,$2) as result', actor, token);

test('registration defaults closed, opens explicitly, and consumes each invitation once', async () => {
  const token = await value('insert into invitations default values returning token as result');
  assert.equal(await register(randomUUID(), token), false);
  await rows("update registration set mode = 'invite-only'");
  assert.equal(await register(randomUUID()), false);
  assert.equal(await register(randomUUID(), randomUUID()), false);
  const attempts = await Promise.all([register(randomUUID(), token), register(randomUUID(), token)]);
  assert.deepEqual(attempts.sort(), [false, true]);
  await rows("update registration set mode = 'open'");
  assert.equal(await register(randomUUID()), true);
  await assert.rejects(rows("update registration set mode = 'other'"), { code: '23514' });
});

async function user() {
  return value('insert into users values ($1) returning id as result', randomUUID());
}
const create = actor => value("select create_artifact($1, 'Draft', '<p>One</p>') as result", actor);
const read = (actor, id) => rows('select * from read_artifact($1,$2)', actor, id);
const edit = (actor, id, body) => value(
  "select update_artifact($1,$2,1,'Edited',$3) as result", actor, id, body);

test('only the owner can read and edit a draft; concurrent edits cannot overwrite each other', async () => {
  const owner = await user(), other = await user();
  const id = await create(owner);
  assert.deepEqual(await read(other, id), []);
  assert.equal(await edit(other, id, 'bad'), null);
  assert.equal(await edit(owner, randomUUID(), 'missing'), null);
  assert.deepEqual(await read(owner, id), [{ title: 'Draft', body: '<p>One</p>', revision: 1 }]);
  const results = await Promise.all(['a', 'b'].map(body => edit(owner, id, body)));
  assert.deepEqual([...results].sort(), [0, 2]);
  const winner = ['a', 'b'][results.indexOf(2)];
  assert.deepEqual(await read(owner, id), [{ title: 'Edited', body: winner, revision: 2 }]);
  await assert.rejects(create(randomUUID()), { code: '23503' });
});

test('sharing grants revocable read-only access to one user, preserving Markdown', async () => {
  const owner = await user(), reader = await user(), other = await user();
  const markdown = "# Type\n\n- **Don't** indent.\n";
  const save = (actor, content) => value("select save_style($1,'Type',$2) as result", actor, content);
  const id = await save(owner, markdown);
  const styles = actor => rows('select * from list_styles($1)', actor);
  const share = (actor, recipient, enabled) => value(
    'select share_style($1,$2,$3,$4) as result', actor, id, recipient, enabled);
  assert.deepEqual(await styles(reader), []);
  assert.equal(await share(owner, reader, true), true);
  assert.deepEqual(await styles(reader), [{ id, owner_id: owner, name: 'Type', markdown }]);
  assert.equal(await share(reader, other, true), false);
  assert.deepEqual(await styles(other), []);
  assert.notEqual(await save(reader, 'copy'), id);
  assert.equal(await save(owner, 'new'), id);
  assert.equal((await styles(owner))[0].markdown, 'new');
  assert.equal(await share(owner, reader, false), true);
  assert.deepEqual((await styles(reader)).map(s => s.markdown), ['copy']);
});

test('only the owner can publish a chosen revision or revoke its frozen public link', async () => {
  const owner = await user(), other = await user();
  const id = await create(owner);
  const publish = actor => value('select publish_snapshot($1,$2,1) as result', actor, id);
  assert.equal(await publish(other), null);
  const token = await publish(owner);
  await pool.query(await readFile('sharing.sql', 'utf8'));
  const snapshot = () => rows('select * from read_snapshot($1)', token);
  const revoke = actor => value('select revoke_snapshot($1,$2) as result', actor, token);
  assert.equal(await edit(owner, id, 'private'), 2);
  assert.equal(await publish(owner), null);
  assert.equal(await revoke(other), false);
  assert.deepEqual(await snapshot(), [{ title: 'Draft', body: '<p>One</p>', revision: 1 }]);
  assert.equal(await revoke(owner), true);
  assert.deepEqual(await snapshot(), []);
  assert.equal((await read(owner, id))[0].body, 'private');
});
