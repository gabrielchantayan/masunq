import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import assert from "node:assert/strict";
const home = await mkdtemp(process.cwd() + "/.pg-");
try {
  const guest = { username: "guest", password: randomUUID() };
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
    const exit = once(child, "close");
    try {
      let url;
      for await (const chunk of child.stdout.iterator({
        destroyOnReturn: false,
      })) {
        url = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
        if (url) break;
      }
      child.stdout.resume();
      assert(url);
      const post = (path, data, auth) =>
        fetch(url + path, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Masunq": "1",
            ...auth,
          },
          body: JSON.stringify(data),
        });
      const state = await fetch(url + "/api/auth");
      assert.equal(state.status, 200);
      assert.deepEqual(await state.json(), {
        setup: expected === 201,
        mode: expected === 201 ? "open" : "closed",
      });
      if (expected === 201) {
        assert.equal((await post("/api/users", guest)).status, 403);
        const attempts = await Promise.all(
          ["owner", "other"].map((username) =>
            post("/api/setup", { username, password: randomUUID() }),
          ),
        );
        assert.deepEqual(attempts.map((r) => r.status).sort(), [201, 409]);
        const owner = attempts.find((r) => r.status === 201);
        const auth = { Cookie: owner.headers.get("set-cookie").split(";")[0] };
        assert.equal((await post("/api/users", guest)).status, 201);
        assert.equal(
          (await post("/api/admin", { mode: "closed" }, auth)).status,
          204,
        );
      } else {
        assert.equal(
          (await post("/api/users", { ...guest, username: "another" })).status,
          403,
        );
      }
    } finally {
      child.kill();
      const [code] = await exit;
      assert([0, 143].includes(code), `Unexpected launcher exit: ${code}`);
    }
  }
  console.log("Fresh loopback demo opens once; owner policy survives restart");
} finally {
  await rm(home, { recursive: true, force: true, maxRetries: 3 });
}
