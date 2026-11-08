import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { request } from "./lib/client.mjs";

export function keys(raw = localDate()) {
  const d = new Date(`${raw}T00:00:00`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(raw) ||
    !Number.isFinite(d.getTime()) ||
    localDate(d) !== raw
  )
    throw new Error("日期必须为有效的 YYYY-MM-DD。");
  const year = d.getFullYear();
  const month = raw.slice(5, 7);
  const thursday = new Date(d);
  thursday.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const first = new Date(thursday.getFullYear(), 0, 4);
  const week =
    1 +
    Math.round(
      ((thursday - first) / 86400000 - 3 + ((first.getDay() + 6) % 7)) / 7,
    );
  return {
    day: raw,
    week: `${thursday.getFullYear()}-W${week}`,
    month: `${year}-${month}_month`,
    year: `${year}_year`,
  };
}
function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function duration(sec) {
  const min = Math.floor(Math.max(0, Number(sec) || 0) / 60);
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;
}
export function summary(data) {
  const total = Number(data.total) || 0;
  return [
    `总记录时长 ${duration(total)}`,
    `专注时长 ${duration(data.focus_sec)}`,
    `离座时长 ${duration(data.offline_sec)}`,
    "前 5 个应用 / 网站",
    ...(data.stats || [])
      .slice(0, 5)
      .map(
        (app) =>
          `- ${app.process_name}: ${duration(app.total_duration ?? app.duration)}`,
      ),
    "分类占比",
    ...Object.entries(data.categories || {}).map(
      ([name, sec]) =>
        `- ${name}: ${total ? ((sec / total) * 100).toFixed(1) : "0.0"}% (${duration(sec)})`,
    ),
  ].join("\n");
}
export async function main(argv = process.argv.slice(2)) {
  const flags = {};
  const args = [];
  for (let i = 0; i < argv.length; i++) {
    if (["--pretty", "--summary"].includes(argv[i]))
      flags[argv[i].slice(2)] = true;
    else if (["--limit", "--source", "--file", "--weights"].includes(argv[i])) {
      if (!argv[i + 1] || argv[i + 1].startsWith("--"))
        throw new Error("命令参数缺少值。");
      flags[argv[i].slice(2)] = argv[++i];
    } else if (argv[i].startsWith("--")) throw new Error("未知命令参数。");
    else args.push(argv[i]);
  }
  const [command, a, b] = args;
  if (command === "keys") {
    if (args.length > 2) throw new Error("命令参数过多。");
    return { data: keys(a), flags };
  }
  let endpoint;
  let method = "GET";
  let query = {};
  let body;
  if (
    ["day", "activities", "digest", "offline", "agent-sessions"].includes(
      command,
    )
  ) {
    if (args.length > 2) throw new Error("命令参数过多。");
    if (a) keys(a);
    endpoint = {
      day: "stats/day",
      activities: "activities",
      digest: "digest",
      offline: "offline",
      "agent-sessions": "agent/sessions",
    }[command];
    query = {
      date: a || localDate(),
      ...(command === "activities"
        ? { limit: flags.limit, source: flags.source }
        : {}),
    };
  } else if (command === "range") {
    if (!["week", "month", "year"].includes(a) || args.length > 3)
      throw new Error("范围必须为 week、month 或 year。");
    if (b) keys(b);
    endpoint = "stats/range";
    query = { range: a, anchor: b };
  } else if (["status", "categories"].includes(command) && args.length === 1)
    endpoint = command;
  else if (command === "heatmap" && args.length <= 2) {
    endpoint = "heatmap";
    query = { year: a };
  } else if (command === "agent-summary" && a && b && args.length === 3) {
    keys(a);
    keys(b);
    endpoint = "agent/summary";
    query = { start: a, end: b };
  } else if (
    ["intent", "review"].includes(command) &&
    ["get", "set", "put"].includes(a) &&
    args.length <= 3
  ) {
    endpoint = command;
    if (a === "get") query = { key: b };
    else {
      if (
        !b ||
        !flags.file ||
        (command === "intent" && a !== "set") ||
        (command === "review" && a !== "put")
      )
        throw new Error("写入需要 KEY 和 --file。");
      method = "PUT";
      body = { key: b, content: await readFile(flags.file, "utf8") };
      if (flags.weights)
        body.weights = JSON.parse(await readFile(flags.weights, "utf8"));
    }
  } else
    throw new Error(
      "未知命令。可用 status、day、range、activities、digest、offline、categories、intent、review、heatmap、keys、agent-sessions、agent-summary。",
    );
  if (flags.summary && !["day", "range"].includes(command))
    throw new Error("--summary 仅用于 day / range。");
  return {
    data: await request(method, `/api/v1/${endpoint}`, { query, body }),
    flags,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main()
    .then(({ data, flags }) =>
      console.log(
        flags.summary
          ? summary(data)
          : JSON.stringify(data, null, flags.pretty ? 2 : 0),
      ),
    )
    .catch((error) => {
      console.error(String(error.message).replace(/[\r\n]+/g, " "));
      process.exitCode = 1;
    });
}
