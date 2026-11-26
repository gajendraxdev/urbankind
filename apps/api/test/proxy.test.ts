import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { rm } from "node:fs/promises";
import path from "node:path";

test("only loopback proxies can supply the client address", async () => {
  const directory = path.resolve(`.test-uploads/proxy_${randomBytes(8).toString("hex")}`);
  process.env.UPLOAD_ROOT = directory;
  const { buildApp } = await import("../src/app.ts");
  const { app, ready } = buildApp({ logger: false });
  app.get("/__test/client-address", (request) => ({ ip: request.ip }));
  try {
    await ready;
    for (const [peer, forwarded, expected] of [
      ["127.0.0.1", "203.0.113.10", "203.0.113.10"],
      ["::1", "198.51.100.20", "198.51.100.20"],
      ["203.0.113.70", "198.51.100.20", "203.0.113.70"],
      ["127.0.0.1", "192.0.2.99, 203.0.113.10", "203.0.113.10"],
    ]) {
      const response = await app.inject({
        method: "GET",
        url: "/__test/client-address",
        remoteAddress: peer,
        headers: { "x-forwarded-for": forwarded },
      });
      assert.equal(response.statusCode, 200);
      assert.equal(response.json().ip, expected);
    }
  } finally {
    await app.close();
    await app.db.$client.end();
    await rm(directory, { recursive: true, force: true });
  }
});
