/*
[INPUT]  ：seedo.db (SQLite)
[OUTPUT] ：Console Output (Activity Report)
[POS]    ：scripts/diagnostics
[DECISION]：Diagnostic script to inspect all recorded activities.
*/
const Database = require('better-sqlite3');
const db = new Database('seedo.db');

console.log('=== 全面数据库诊断 ===\n');

// 1. Check all recent activities (not just browsers)
console.log('📊 最近 5 分钟所有活动:\n');
const allActivities = db.prepare(`
  SELECT 
    process_name,
    window_title,
    url,
    page_type,
    duration,
    datetime(start_time, 'unixepoch', 'localtime') as time,
    datetime(end_time, 'unixepoch', 'localtime') as end_time_str
  FROM activities 
  WHERE start_time > (strftime('%s', 'now') - 300)
  ORDER BY start_time DESC 
  LIMIT 10
`).all();

if (allActivities.length === 0) {
    console.log('❌ 最近 5 分钟没有任何活动记录!\n');
    console.log('⚠️  这说明 Sidecar 可能没有运行或者监控线程崩溃了\n');
    console.log('解决方案:');
    console.log('  1. 检查终端是否显示 "HTTP Server listening on 127.0.0.1:16123"');
    console.log('  2. 尝试关闭并重新运行 npm run dev');
    console.log('  3. 查看 sidecar.log 文件是否有错误');
} else {
    console.log(`✅ 找到 ${allActivities.length} 条活动\n`);
    allActivities.forEach((row, idx) => {
        console.log(`[${idx + 1}] ${row.time} → ${row.end_time_str}`);
        console.log(`    ${row.process_name}: ${row.window_title}`);
        if (row.url) console.log(`    URL: ${row.url}`);
        console.log(`    类型: ${row.page_type || 'unknown'}`);
        console.log(`    时长: ${row.duration}秒\n`);
    });

    const browserCount = allActivities.filter(a =>
        a.process_name === 'chrome.exe' || a.process_name === 'msedge.exe'
    ).length;

    if (browserCount === 0) {
        console.log('⚠️  发现活动,但都不是浏览器!\n');
        console.log('这说明:');
        console.log('  - Sidecar 在工作');
        console.log('  - 但浏览器窗口可能没有被识别为前台窗口');
        console.log('  - 或者您没有将浏览器切换到前台\n');
        console.log('请尝试:');
        console.log('  1. 切换到浏览器窗口 (让它成为前台窗口)');
        console.log('  2. 等待 2-3 秒');
        console.log('  3. 再次运行此脚本');
    } else {
        console.log(`✅ 找到 ${browserCount} 条浏览器活动`);
        const hasUrl = allActivities.some(a => a.url);
        if (!hasUrl) {
            console.log('❌ 但所有浏览器活动都没有 URL!\n');
            console.log('问题定位: 浏览器扩展未工作');
        }
    }
}

db.close();
