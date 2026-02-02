/*
[INPUT]  ：seedo.db (SQLite)
[OUTPUT] ：Console Output (Browser Report)
[POS]    ：scripts/diagnostics
[DECISION]：Diagnostic script to specific browser tracking status.
*/
const Database = require("better-sqlite3");
const dbPath =
  "C:\\\\Users\\\\Van Phoil\\\\AppData\\\\Roaming\\\\com.seedo.desktop\\\\seedo.db";
const db = new Database(dbPath, { readonly: true });

console.log("===浏览器活动检查 ===\\n");

// Check for any browser activities
const browsers = [
  "chrome.exe",
  "msedge.exe",
  "brave.exe",
  "firefox.exe",
  "Chrome.exe",
  "Edge.exe",
  "msedge.EXE",
];
const browserPattern = browsers.map((b) => `'${b}'`).join(",");

const totalBrowser = db
  .prepare(
    `SELECT COUNT(*) as c FROM events WHERE app_or_domain IN (${browserPattern})`,
  )
  .get();
console.log(`📊 历史浏览器活动: ${totalBrowser.c} 条\\n`);

const fiveMinsAgo = Date.now() - 5 * 60 * 1000;
const recentBrowser = db
  .prepare(
    `SELECT COUNT(*) as c FROM events WHERE app_or_domain IN (${browserPattern}) AND start_ts >= ?`,
  )
  .get(fiveMinsAgo);
console.log(`🕐 最近 5 分钟浏览器活动: ${recentBrowser.c} 条\\n`);

// Check for any activities with URLs (browser extension data)
const withUrl = db
  .prepare(
    "SELECT COUNT(*) as c FROM events WHERE url IS NOT NULL AND url != ''",
  )
  .get();
console.log(`🌐 包含 URL 的活动: ${withUrl.c} 条\\n`);

const recentWithUrl = db
  .prepare(
    "SELECT COUNT(*) as c FROM events WHERE url IS NOT NULL AND url != '' AND start_ts >= ?",
  )
  .get(fiveMinsAgo);
console.log(`🕐 最近 5 分钟包含 URL: ${recentWithUrl.c} 条\\n`);

// Check for page_type
const withPageType = db
  .prepare(
    "SELECT COUNT(*) as c FROM events WHERE page_type IS NOT NULL AND page_type != 'unknown'",
  )
  .get();
console.log(`📝 包含 page_type 的活动: ${withPageType.c} 条\\n`);

// Sample recent browser activities
if (recentBrowser.c > 0) {
  console.log("📋 最近浏览器活动示例:");
  const samples = db
    .prepare(
      `SELECT app_or_domain, title, url, page_type FROM events WHERE app_or_domain IN (${browserPattern}) AND start_ts >= ? LIMIT 5`,
    )
    .all(fiveMinsAgo);
  samples.forEach((s, i) => {
    console.log(`\\n[${i + 1}] ${s.app_or_domain}`);
    console.log(`    标题: ${s.title.substring(0, 50)}`);
    console.log(`    URL: ${s.url || "N/A"}`);
    console.log(`    类型: ${s.page_type || "unknown"}`);
  });
} else {
  console.log("❌ 没有浏览器活动!\\n");
  console.log("问题诊断:");
  console.log("  1. 浏览器可能没有打开");
  console.log("  2. 浏览器窗口可能不在前台");
  console.log("  3. Collector 只追踪前台窗口\\n");
  console.log("请尝试:");
  console.log("  - 打开浏览器");
  console.log("  - 点击浏览器窗口使其成为前台");
  console.log("  - 等待 5-10 秒");
  console.log("  - 再次运行此脚本");
}

db.close();
