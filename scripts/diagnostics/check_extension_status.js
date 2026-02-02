/*
[INPUT]  ：seedo.db (SQLite)
[OUTPUT] ：Console Output (Extension Status)
[POS]    ：scripts/diagnostics
[DECISION]：Diagnose if browser extension is sending data correctly.
*/
const Database = require("better-sqlite3");
const db = new Database("seedo.db");

console.log("=== 浏览器扩展状态检查 ===\n");

// 1. Check recent browser activities
const recentActivities = db
  .prepare(
    `
  SELECT 
    process_name,
    window_title,
    url,
    page_type,
    duration,
    datetime(start_time, 'unixepoch', 'localtime') as time
  FROM activities 
  WHERE process_name IN ('chrome.exe', 'msedge.exe')
  AND start_time > (strftime('%s', 'now') - 3600)  -- Last hour
  ORDER BY start_time DESC 
  LIMIT 5
`,
  )
  .all();

console.log("📊 最近 1 小时的浏览器活动:\n");

if (recentActivities.length === 0) {
  console.log("❌ 没有找到最近的浏览器活动");
  console.log(
    "\n💡 建议: 打开浏览器访问任意网页,等待 2-3 秒后再次运行此脚本\n",
  );
} else {
  let hasUrl = false;
  let hasPageType = false;

  recentActivities.forEach((row, idx) => {
    console.log(`[${idx + 1}] ${row.time}`);
    console.log(`    进程: ${row.process_name}`);
    console.log(`    标题: ${row.window_title}`);
    console.log(`    URL: ${row.url || "(无)"}`);
    console.log(`    类型: ${row.page_type || "unknown"}`);
    console.log(
      `    时长: ${Math.floor(row.duration / 60)}分${row.duration % 60}秒\n`,
    );

    if (row.url) hasUrl = true;
    if (row.page_type && row.page_type !== "unknown") hasPageType = true;
  });

  console.log("\n=== 诊断结果 ===\n");

  if (hasUrl && hasPageType) {
    console.log("✅ 浏览器扩展工作正常!");
    console.log("   - URL 正在被记录");
    console.log("   - 页面类型识别正常");
  } else if (hasUrl && !hasPageType) {
    console.log("⚠️  扩展部分工作:");
    console.log("   ✅ URL 正在被记录");
    console.log("   ❌ 页面类型都是 unknown (可能扩展版本过旧)");
    console.log("\n💡 建议: 重新加载浏览器扩展");
  } else {
    console.log("❌ 浏览器扩展未工作!");
    console.log("   - URL 未被记录");
    console.log("   - 页面类型未被识别");
    console.log("\n🔧 排查步骤:");
    console.log(
      "   1. 确认已安装 Seedo 扩展 (edge://extensions 或 chrome://extensions)",
    );
    console.log('   2. 点击扩展的"重新加载" ⟳ 按钮');
    console.log('   3. 点击扩展图标,检查状态是否显示 "Connected"');
    console.log("   4. 打开任意网页,等待 2-3 秒");
    console.log("   5. 再次运行此脚本验证");
  }
}

// 2. Check total statistics
const stats = db
  .prepare(
    `
  SELECT 
    COUNT(*) as total_count,
    COUNT(CASE WHEN url IS NOT NULL THEN 1 END) as with_url,
    COUNT(CASE WHEN page_type != 'unknown' THEN 1 END) as with_type
  FROM activities 
  WHERE process_name IN ('chrome.exe', 'msedge.exe')
`,
  )
  .get();

console.log("\n📈 历史统计:");
console.log(`   总浏览器活动: ${stats.total_count} 条`);
console.log(
  `   包含 URL: ${stats.with_url} 条 (${Math.round((stats.with_url / stats.total_count) * 100)}%)`,
);
console.log(
  `   已识别类型: ${stats.with_type} 条 (${Math.round((stats.with_type / stats.total_count) * 100)}%)`,
);

db.close();
