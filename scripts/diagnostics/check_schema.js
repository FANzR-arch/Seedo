/*
[INPUT]  ：seedo.db (SQLite)
[OUTPUT] ：Console Output (Simple Schema Check)
[POS]    ：scripts/diagnostics
[DECISION]：Minimal schema validator.
*/
const Database = require("better-sqlite3");
const db = new Database("seedo.db");

console.log("=== 检查数据库 Schema ===\n");

// Check if page_type column exists
const tableInfo = db.prepare("PRAGMA table_info(activities)").all();
console.log("Activities 表结构:");
tableInfo.forEach((col) => {
  console.log(`  - ${col.name} (${col.type})`);
});

const hasPageType = tableInfo.some((col) => col.name === "page_type");
console.log(`\n✅ page_type 列存在: ${hasPageType ? "是" : "否"}`);

db.close();
