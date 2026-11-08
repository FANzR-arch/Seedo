import http from "node:http";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
export async function fakeServer(t, handler) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "seedo-client-"));
  const token = "a".repeat(64);
  const tokenFile = path.join(dir, "token");
  await fs.writeFile(tokenFile, token);
  const server = http.createServer(
    handler ||
      ((req, res) => {
        res.end(JSON.stringify({ ok: true, data: { connected: true } }));
      }),
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const discoveryFile = path.join(dir, "agent_api.json");
  await fs.writeFile(
    discoveryFile,
    JSON.stringify({
      base_url: `http://127.0.0.1:${server.address().port}`,
      token_file: tokenFile,
    }),
  );
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  });
  return { dir, token, tokenFile, discoveryFile, server };
}
