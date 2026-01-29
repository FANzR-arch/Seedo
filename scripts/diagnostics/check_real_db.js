/*
[INPUT]  ：seedo.db (SQLite, Hardcoded Path)
[OUTPUT] ：Console Output (Production Data Check)
[POS]    ：scripts/diagnostics
[DECISION]：Check the actual user data file in AppData.
*/
const Database = require('better-sqlite3');
const db = new Database('C:\\\\Users\\\\Van Phoil\\\\AppData\\\\Roaming\\\\com.seedo.desktop\\\\seedo.db');

console.log('=== 真实数据库检查 ===\n');

// 1. Check schema
const schema = db.prepare("PRAGMA table_info(events)").all();
console.log('✅ events 表列:');
schema.forEach(col => {
    const star = col.name === 'page_type' ? ' ⭐' : '';
    console.log(`  - ${col.name} (${col.type})${star}`);
});

const hasPageType = schema.some(col => col.name === 'page_type');
console.log(`\n${hasPageType ? '✅' : '❌'} page_type 列${hasPageType ? '存在' : '不存在'}!\n`);

// 2. Total
const total = db.prepare('SELECT COUNT(*) as count FROM events').get();
console.log(`📊 总活动记录: ${total.count} 条\n`);

// 3. Recent (simple query)
const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;

let query;
if (hasPageType) {
    query = `SELECT 
        datetime(start_ts/1000, "unixepoch", "localtime") as time,
        app_or_domain, title, url, page_type
    FROM events WHERE start_ts > ? ORDER BY start_ts DESC LIMIT 10`;
} else {
    query = `SELECT 
        datetime(start_ts/1000, "unixepoch", "localtime") as time,
        app_or_domain, title, url
    FROM events WHERE start_ts > ? ORDER BY start_ts DESC LIMIT 10`;
}

const recent = db.prepare(query).all(fiveMinutesAgo);

if (recent.length > 0) {
    console.log(`✅ 最近 5 分钟有 ${recent.length} 条活动:\n`);
    recent.forEach((r, i) => {
        console.log(`[${i + 1}] ${r.time}`);
        console.log(`    ${r.app_or_domain}: ${r.title.substring(0, 50)}`);
        if (r.url) console.log(`    URL: ${r.url.substring(0, 60)}`);
        if (r.page_type !== undefined) console.log(`    类型: ${r.page_type || 'unknown'}`);
        console.log();
    });
} else {
    console.log('❌ 最近 5 分钟没有任何活动记录!\n');
}

db.close();
