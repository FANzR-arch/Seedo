import { readFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

export function locateDiscovery({
  home = os.homedir(),
  appdata = process.env.APPDATA,
} = {}) {
  return (
    process.env.SEEDO_DISCOVERY_FILE ||
    path.join(
      appdata || path.join(home, "AppData", "Roaming"),
      "com.seedo.desktop",
      "agent_api.json",
    )
  );
}
export async function readToken(discovery) {
  try {
    const token = (await readFile(discovery.token_file, "utf8")).trim();
    if (!/^[a-f0-9]{64}$/i.test(token)) throw new Error();
    return token;
  } catch {
    throw new Error(
      "无法读取 Seedo 令牌。请在 Seedo 设置 → 本地 Agent 生成令牌。",
    );
  }
}
export async function request(
  method,
  endpoint,
  {
    query = {},
    body,
    timeoutMs = 4000,
    discoveryFile = locateDiscovery(),
  } = {},
) {
  let discovery;
  try {
    discovery = JSON.parse(await readFile(discoveryFile, "utf8"));
  } catch {
    throw new Error(
      "没找到 Seedo 的本地接口配置。请确认已安装 Seedo 4.4+，并在 设置 → 本地 Agent 打开允许本地 Agent 读取。",
    );
  }
  let base;
  try {
    base = new URL(discovery.base_url);
  } catch {
    throw new Error("Seedo 本地接口地址无效。");
  }
  if (
    base.protocol !== "http:" ||
    !["127.0.0.1", "localhost"].includes(base.hostname) ||
    base.username ||
    base.password ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  )
    throw new Error("Seedo 接口仅允许本机 HTTP 地址。");
  if (
    !endpoint.startsWith("/api/v1/") ||
    endpoint.includes("..") ||
    endpoint.includes("?")
  )
    throw new Error("Seedo 接口路径无效。");
  const url = new URL(endpoint, base);
  for (const [key, value] of Object.entries(query))
    if (value !== undefined) url.searchParams.set(key, String(value));
  const token = await readToken(discovery);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "seedo-skill/1",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      redirect: "error",
    });
    if (response.status === 401)
      throw new Error(
        "令牌无效，可能刚刚重新生成过。请重试，或在 Seedo 设置里复制新令牌。",
      );
    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new Error("Seedo 返回了无法解析的数据。");
    }
    if (!response.ok || !payload.ok) {
      const message = payload.error?.message;
      // Never echo a credential, even if a malformed server response contains it.
      if (
        response.status === 403 &&
        payload.error?.code === "disabled" &&
        typeof message === "string"
      )
        throw new Error(message.split(token).join("[已隐藏]"));
      throw new Error(`Seedo 请求失败（HTTP ${response.status}）。`);
    }
    return payload.data;
  } catch (error) {
    if (controller.signal.aborted)
      throw new Error("Seedo 请求超时，请稍后重试。");
    if (error instanceof TypeError)
      throw new Error("Seedo 没有在运行，或本地接口暂不可用。");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
