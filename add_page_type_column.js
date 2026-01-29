const Database = require('better-sqlite3');
const db = new Database('seedo.db');

console.log('=== 手动添加 page_type 列 ===\n');

try {
    db.prepare("ALTER TABLE activities ADD COLUMN page_type TEXT DEFAULT 'unknown'").run();
    console.log('✅ 成功添加 page_type 列');
} catch (err) {
    if (err.message.includes('duplicate column')) {
        console.log('✅ page_type 列已存在');
    } else {
        console.error('❌ 错误:', err.message);
    }
}

// Verify
const tableInfo = db.prepare("PRAGMA table_info(activities)").all();
const hasPageType = tableInfo.some(col => col.name === 'page_type');
console.log(`\n验证: page_type 列存在 = ${hasPageType ? '是' : '否'}`);

db.close();
