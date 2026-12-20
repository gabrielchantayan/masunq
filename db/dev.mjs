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
try {
  await writeFile(`${dir}/setup-token`, randomUUID(), {
    flag: "wx",
    mode: 0o600,
  });
} catch (e) {
  if (e.code !== "EEXIST") throw e;
}
const admin = await readFile(`${dir}/setup-token`, "utf8");
const password = await readFile(`${dir}/password`, "utf8");
const db = new EmbeddedPostgres({
  databaseDir: `${dir}/data`,
  password,
  user: "postgres",
  persistent: true,
  postgresFlags: ["-c", "listen_addresses=", "-k", dir],
});
let fresh = false;
try {
  await access(`${dir}/data/PG_VERSION`);
} catch (e) {
  if (e.code !== "ENOENT") throw e;
  await db.initialise();
  fresh = true;
}
await db.start();
try {
  const child = spawn("target/debug/masunq", [], {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: `postgres://postgres:${password}@localhost/postgres?host=${encodeURIComponent(dir)}`,
      MASUNQ_SETUP_TOKEN: admin,
      REGISTRATION_MODE:
        process.env.REGISTRATION_MODE ?? (fresh ? "open" : undefined),
      BIND: `127.0.0.1:${process.env.MASUNQ_DEV_PORT || 18181}`,
    },
  });
  for (const sig of ["SIGTERM", "SIGINT"])
    process.once(sig, () => child.kill());
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 0;
} finally {
  await db.stop();
}
