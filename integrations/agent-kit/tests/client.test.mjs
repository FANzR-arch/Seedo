import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { fakeServer } from "./fake-server.mjs";
import { request } from "../skills/seedo/scripts/lib/client.mjs";
test("missing discovery and offline errors are readable", async (t) => {
  await assert.rejects(
    request("GET", "/api/v1/status", { discoveryFile: "missing-file" }),
    /没找到 Seedo/,
  );
  const f = await fakeServer(t);
  await new Promise((resolve) => f.server.close(resolve));
  await assert.rejects(request("GET", "/api/v1/status", f), /没有在运行/);
});
test("headers, rotation, status errors, timeout and loopback-only transport", async (t) => {
  let status = 200;
  let delayed = false;
  let received;
  const f = await fakeServer(t, (req, res) => {
    received = req.headers;
    if (delayed) return;
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify(
        status === 200
          ? { ok: true, data: 42 }
          : {
              ok: false,
              error: { code: "disabled", message: "请开启读取接口" },
            },
      ),
    );
  });
  assert.equal(await request("GET", "/api/v1/status", f), 42);
  assert.equal(received.authorization, `Bearer ${f.token}`);
  assert.equal(received.origin, undefined);
  await fs.writeFile(f.tokenFile, "b".repeat(64));
  await request("GET", "/api/v1/status", f);
  assert.equal(received.authorization, `Bearer ${"b".repeat(64)}`);
  status = 401;
  await assert.rejects(request("GET", "/api/v1/status", f), /令牌无效/);
  status = 403;
  await assert.rejects(request("GET", "/api/v1/status", f), /请开启读取接口/);
  status = 500;
  await assert.rejects(request("GET", "/api/v1/status", f), /HTTP 500/);
  delayed = true;
  await assert.rejects(
    request("GET", "/api/v1/status", { ...f, timeoutMs: 30 }),
    /超时/,
  );
  await fs.writeFile(
    f.discoveryFile,
    JSON.stringify({
      base_url: "https://evil.example",
      token_file: f.tokenFile,
    }),
  );
  await assert.rejects(request("GET", "/api/v1/status", f), /仅允许本机/);
});
