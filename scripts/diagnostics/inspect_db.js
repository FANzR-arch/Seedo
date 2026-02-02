/*
[INPUT]  ：seedo.db (SQLite)
[OUTPUT] ：Console Output (Full Inspection)
[POS]    ：scripts/diagnostics
[DECISION]：Comprehensive database inspection tool.
*/
const Database = require("better-sqlite3");
const dbPath =
  "C:\\\\Users\\\\Van Phoil\\\\AppData\\\\Roaming\\\\com.seedo.desktop\\\\seedo.db";
const db = new Database(dbPath, { readonly: true });

console.log("=== 数据库完整诊断 ===\\n");
console.log(`📂 ${dbPath}\\n`);

// 1. Get all columns
const schema = db.prepare("PRAGMA table_info(events)").all();
console.log("✅ events 表完整结构:");
console.log("---");
schema.forEach((col) => {
  console.log(
    `${col.cid}. ${col.name.padEnd(15)} ${col.type.padEnd(10)} ${col.notnull ? "NOT NULL" : ""} ${col.dflt_value ? `DEFAULT ${col.dflt_value}` : ""}`,
  );
});
console.log("---\\n");

const hasPageType = schema.some((col) => col.name === "page_type");
const hasUrl = schema.some((col) => col.name === "url");
const hasPath = schema.some((col) => col.name === "path");

console.log(
  `${hasPageType ? "✅" : "❌"} page_type 列 ${hasPageType ? "已添加" : "缺失"}`,
);
console.log(`${hasUrl ? "✅" : "❌"} url 列 ${hasUrl ? "已添加" : "缺失"}`);
console.log(`${hasPath ? "✅" : "❌"} path 列 ${hasPath ? "已添加" : "缺失"}`);
console.log();

// 2. Row count
const total = db.prepare("SELECT COUNT(*) as c FROM events").get();
console.log(`📊 总记录数: ${total.c}\\n`);

// 3. Recent count (simpler)
const now = Date.now();
const fiveMinsAgo = now - 5 * 60 * 1000;
const recentCount = db
  .prepare("SELECT COUNT(*) as c FROM events WHERE start_ts >= ?")
  .get(fiveMinsAgo);
console.log(`🕐 最近 5 分钟: ${recentCount.c} 条\\n`);

// 4. If recent exists, get sample
if (recentCount.c > 0) {
  const sample = db
    .prepare(
      "SELECT app_or_domain, title FROM events WHERE start_ts >= ? LIMIT 3",
    )
    .all(fiveMinsAgo);
  console.log("📋 示例:");
  sample.forEach((s, i) => {
    console.log(`  ${i + 1}. ${s.app_or_domain} - ${s.title.substring(0, 40)}`);
  });
}

db.close();
