import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import assert from "node:assert/strict";
const home = await mkdtemp(process.cwd() + "/.pg-");
try {
  for (const expected of [201, 403]) {
    const child = spawn(process.execPath, ["db/dev.mjs"], {
      cwd: "..",
      env: {
        ...process.env,
        HOME: home,
        MASUNQ_DEV_PORT: "0",
        REGISTRATION_MODE: undefined,
      },
    });
    const exit = once(child, "exit");
    try {
      let url;
      for await (const chunk of child.stdout) {
        url = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
        if (url) break;
      }
      assert(url);
      const post = (path, data, key = "") =>
        fetch(url + path, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify(data),
        });
      assert.equal((await post("/api/users", {})).status, expected);
      const admin = await readFile(
        home + "/.local/share/masunq-dev/admin-key",
        "utf8",
      );
      assert.equal(
        (await post("/api/admin", { mode: "closed" }, admin)).status,
        204,
      );
    } finally {
      child.kill();
      await exit;
    }
  }
  console.log("Fresh loopback demo opens once; owner policy survives restart");
} finally {
  await rm(home, { recursive: true, force: true });
}
