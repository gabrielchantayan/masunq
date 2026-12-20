import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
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
        MASUNQ_SETUP_TOKEN: undefined,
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
      assert.equal(
        (await state.json()).mode,
        expected === 201 ? "open" : "closed",
      );
      if (expected === 201) {
        const setup_token = (
          await readFile(home + "/.local/share/masunq-dev/setup-token", "utf8")
        ).trim();
        const owner = await post("/api/setup", {
          setup_token,
          username: "owner",
          password: randomUUID(),
        });
        assert.equal(owner.status, 201);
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
      await exit;
    }
  }
  console.log("Fresh loopback demo opens once; owner policy survives restart");
} finally {
  await rm(home, { recursive: true, force: true });
}
