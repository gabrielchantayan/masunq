import EmbeddedPostgres from "embedded-postgres";
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
const dir = `${process.env.HOME}/.local/share/masunq-dev`;
await mkdir(dir, { recursive: true, mode: 0o700 });
try {
  await writeFile(`${dir}/password`, randomUUID(), { flag: "wx", mode: 0o600 });
} catch (e) {
  if (e.code !== "EEXIST") throw e;
}
const password = await readFile(`${dir}/password`, "utf8");
const db = new EmbeddedPostgres({
  databaseDir: `${dir}/data`,
  password,
  user: "postgres",
  persistent: true,
  postgresFlags: ["-c", "listen_addresses=", "-k", dir],
});
try {
  await access(`${dir}/data/PG_VERSION`);
} catch (e) {
  if (e.code !== "ENOENT") throw e;
  await db.initialise();
}
await db.start();
try {
  const child = spawn("target/debug/masunq", [], {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: `postgres://postgres:${password}@localhost/postgres?host=${encodeURIComponent(dir)}`,
      REGISTRATION_MODE: "open",
      BIND: "127.0.0.1:18181",
    },
  });
  for (const sig of ["SIGTERM", "SIGINT"])
    process.once(sig, () => child.kill());
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 0;
} finally {
  await db.stop();
}
