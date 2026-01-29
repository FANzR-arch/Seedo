/*
[INPUT]  ：seedo.db (SQLite)
[OUTPUT] ：Console Output (Schema Info)
[POS]    ：scripts/diagnostics
[DECISION]：Validate database schema and column existence.
*/
const Database = require('better-sqlite3');
const db = new Database('seedo.db');

console.log('=== 数据库结构检查 ===\n');

// Check if page_type column exists
try {
    const schema = db.prepare("PRAGMA table_info(events)").all();
    console.log('✅ events 表结构:');
    schema.forEach(col => {
        console.log(`  - ${col.name} (${col.type})`);
    });

    const hasPageType = schema.some(col => col.name === 'page_type');
    if (hasPageType) {
        console.log('\n✅ page_type 列存在');
    } else {
        console.log('\n❌ page_type 列不存在!');
    }
} catch (e) {
    console.error('错误:', e.message);
}

// Check total events
const total = db.prepare('SELECT COUNT(*) as count FROM events').get();
console.log(`\n📊 总活动记录: ${total.count} 条`);

// Check most recent event
const recent = db.prepare('SELECT datetime(start_ts/1000, "unixepoch", "localtime") as time, app_or_domain, title FROM events ORDER BY start_ts DESC LIMIT 1').get();
if (recent) {
    console.log(`\n🕐 最新记录: ${recent.time}`);
    console.log(`   应用: ${recent.app_or_domain}`);
    console.log(`   标题: ${recent.title}`);
} else {
    console.log('\n❌ 没有任何活动记录');
}

db.close();
