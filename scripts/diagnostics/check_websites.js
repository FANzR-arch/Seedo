/*
[INPUT]  ：seedo.db (SQLite)
[OUTPUT] ：Console Output (Website Visits)
[POS]    ：scripts/diagnostics
[DECISION]：Verify URL tracking and domain recognition.
*/
const Database = require('better-sqlite3');
const dbPath = 'C:\\\\Users\\\\Van Phoil\\\\AppData\\\\Roaming\\\\com.seedo.desktop\\\\seedo.db';
const db = new Database(dbPath, { readonly: true });

console.log('=== 浏览器活动真相检查 ===\\n');

const fiveMinsAgo = Date.now() - (5 * 60 * 1000);

// Check activities with URLs (these are website visits!)
console.log('📊 最近 5 分钟包含 URL 的活动 (网站访问):\\n');

const webActivities = db.prepare(`
    SELECT 
        datetime(start_ts/1000, 'unixepoch', 'localtime') as time,
        app_or_domain,
        title,
        url,
        page_type,
        (end_ts - start_ts) / 1000 as duration_sec
    FROM events 
    WHERE url IS NOT NULL 
      AND url != '' 
      AND start_ts >= ?
    ORDER BY start_ts DESC 
    LIMIT 10
`).all(fiveMinsAgo);

if (webActivities.length > 0) {
    console.log(`✅ 找到 ${webActivities.length} 条网站访问记录:\\n`);
    webActivities.forEach((r, i) => {
        console.log(`[${i + 1}] ${r.time}`);
        console.log(`    🌐 域名: ${r.app_or_domain}`);
        console.log(`    📄 标题: ${r.title.substring(0, 60)}`);
        console.log(`    🔗 URL: ${r.url.substring(0, 70)}`);
        console.log(`    📝 类型: ${r.page_type || 'unknown'}`);
        console.log(`    ⏱️  时长: ${r.duration_sec}秒\\n`);
    });

    console.log('\\n💡 说明:');
    console.log('  - app_or_domain 显示的是域名 (如 youtube.com),不是进程名 (msedge.exe)');
    console.log('  - 这是正确的设计!方便按网站分类统计');
} else {
    console.log('❌ 没有找到包含 URL 的活动\\n');
    console.log('可能原因:');
    console.log('  1. 浏览器扩展未安装或未加载');
    console.log('  2. 扩展无法连接到 HTTP 服务器');
    console.log('  3. 浏览器处于隐私/隐身模式');
}

db.close();
