/*
[INPUT]  ：seedo.db (SQLite)
[OUTPUT] ：Console Output (Recent Browser Activities)
[POS]    ：scripts/diagnostics
[DECISION]：Quick check for recent browser events in DB.
*/
const Database = require("better-sqlite3");
const db = new Database("seedo.db");

console.log("=== 最近 10 条浏览器活动记录 ===\n");

const rows = db
  .prepare(
    `
  SELECT 
    process_name, 
    window_title, 
    url, 
    page_type, 
    duration,
    datetime(start_time, 'unixepoch', 'localtime') as start_time_str
  FROM activities 
  WHERE process_name IN ('chrome.exe', 'msedge.exe')
  ORDER BY start_time DESC 
  LIMIT 10
`,
  )
  .all();

if (rows.length === 0) {
  console.log("没有找到浏览器活动记录。");
} else {
  rows.forEach((row, idx) => {
    console.log(`\n[${idx + 1}] ${row.process_name}`);
    console.log(`    标题: ${row.window_title || "(无)"}`);
    console.log(`    URL: ${row.url || "(无)"}`);
    console.log(`    页面类型: ${row.page_type || "unknown"}`);
    console.log(
      `    时长: ${Math.floor(row.duration / 60)}分${row.duration % 60}秒`,
    );
    console.log(`    开始时间: ${row.start_time_str}`);
  });
}

db.close();
