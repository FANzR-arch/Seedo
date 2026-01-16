/*
[INPUT]  : Tai时段CSV (UXdesign/time/Tai数据-时段.csv)
[OUTPUT] : SQLite database (seedo.db) with reimported events
[POS]    : Historical data reimport script with proper time distribution
[DECISION]: Use time-segment CSV which has 12-hour blocks. Distribute events within each block sequentially.
*/
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

// Config
const CSV_PATH = path.join(__dirname, '..', 'UXdesign', 'time', 'Tai数据(2025年01月-2026年01月)-时段.csv');
const DB_PATH = path.join(process.env.APPDATA, 'com.seedo.desktop', 'seedo.db');

// Category mapping
const categoryMap = {
    '办公': 'work',
    '开发': 'dev',
    '娱乐': 'entertainment',
    '设计': 'work',
    '影音': 'entertainment',
    'Leisure': 'entertainment',
    'Coding': 'dev',
    'Work': 'work',
    '工作': 'work',
    '未分类': 'Unclassified',
    '未知': 'Unclassified'
};

function parseCSV(content) {
    const lines = content.split('\n');
    const header = lines[0].split(',');
    const records = [];

    for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        // Handle CSV with potential commas in values
        const values = [];
        let current = '';
        let inQuotes = false;

        for (const char of line) {
            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                values.push(current.trim());
                current = '';
            } else {
                current += char;
            }
        }
        values.push(current.trim());

        if (values.length >= 4) {
            records.push({
                timeSegment: values[0],  // e.g., "01/01/2025 00:00:00"
                app: values[1],
                description: values[2],
                duration: parseInt(values[3]) || 0,
                category: values[4] || '未知'
            });
        }
    }

    return records;
}

function parseDate(str) {
    // Format: "01/01/2025 00:00:00" or "01/01/2025 12:00:00"
    const match = str.match(/(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})/);
    if (!match) return null;

    const [_, month, day, year, hour, min, sec] = match;
    return new Date(parseInt(year), parseInt(month) - 1, parseInt(day), parseInt(hour), parseInt(min), parseInt(sec));
}

async function reimport() {
    console.log('=== Seedo 历史数据重导入工具 ===\n');

    // Check CSV exists
    if (!fs.existsSync(CSV_PATH)) {
        console.error('错误: CSV 文件不存在:', CSV_PATH);
        process.exit(1);
    }

    // Read CSV
    console.log('读取 CSV 文件...');
    const content = fs.readFileSync(CSV_PATH, 'utf-8');
    const records = parseCSV(content);
    console.log(`解析到 ${records.length} 条记录`);

    // Group by day+segment for time distribution
    const segments = {};
    for (const r of records) {
        if (!r.timeSegment || r.duration <= 0) continue;
        const key = r.timeSegment;
        if (!segments[key]) segments[key] = [];
        segments[key].push(r);
    }
    console.log(`分组到 ${Object.keys(segments).length} 个时段`);

    // Open database
    console.log('\n连接数据库...');
    const db = new Database(DB_PATH);

    // Disable foreign key checks for import
    db.pragma('foreign_keys = OFF');

    // Clear ALL old data to ensure clean import
    console.log('清除所有旧数据...');

    const deleteResult = db.prepare('DELETE FROM events').run();
    console.log(`已删除 ${deleteResult.changes} 条旧记录`);

    // Prepare insert statement
    const insertStmt = db.prepare(
        `INSERT INTO events (source, start_ts, end_ts, app_or_domain, title, url, is_redacted)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    // Prepare category rule insert
    const catRuleStmt = db.prepare(
        `INSERT OR REPLACE INTO category_rules (app_or_domain, category_id) VALUES (?, ?)`
    );

    // Process each segment
    let inserted = 0;
    let skipped = 0;

    const insertMany = db.transaction((events) => {
        for (const e of events) {
            insertStmt.run(e.source, e.start_ts, e.end_ts, e.app_or_domain, e.title, e.url, e.is_redacted);
        }
    });

    const allEvents = [];
    const categoryRules = {};

    for (const [segmentKey, segmentRecords] of Object.entries(segments)) {
        const baseDate = parseDate(segmentKey);
        if (!baseDate) {
            skipped += segmentRecords.length;
            continue;
        }

        // Distribute records within adjusted time ranges
        // 00:00 block → 8:00-12:00 (4 hours of work morning)
        // 12:00 block → 12:00-22:00 (10 hours afternoon+evening)
        segmentRecords.sort((a, b) => b.duration - a.duration);

        const hour = baseDate.getHours();
        let offsetHours, segmentDuration;

        if (hour === 0) {
            // Morning block: distribute to 8:00-12:00
            offsetHours = 8;
            segmentDuration = 4 * 60 * 60; // 4 hours
        } else {
            // Afternoon block: distribute to 12:00-22:00
            offsetHours = 0; // Already at 12:00
            segmentDuration = 10 * 60 * 60; // 10 hours
        }

        let offsetSeconds = 0;

        for (const r of segmentRecords) {
            if (offsetSeconds >= segmentDuration) {
                // Overflow - wrap around or skip
                skipped++;
                continue;
            }

            const startTs = baseDate.getTime() + (offsetHours * 3600 + offsetSeconds) * 1000;
            const endTs = startTs + r.duration * 1000;

            allEvents.push({
                source: 'desktop',
                start_ts: startTs,
                end_ts: endTs,
                app_or_domain: r.app,
                title: r.description || r.app,
                url: null,
                is_redacted: 0
            });

            // Track category rule
            const mappedCat = categoryMap[r.category] || 'Unclassified';
            if (mappedCat !== 'Unclassified') {
                categoryRules[r.app] = mappedCat;
            }

            offsetSeconds += r.duration;
            inserted++;
        }
    }

    console.log(`\n准备插入 ${allEvents.length} 条事件...`);

    // Batch insert
    const BATCH_SIZE = 1000;
    for (let i = 0; i < allEvents.length; i += BATCH_SIZE) {
        const batch = allEvents.slice(i, i + BATCH_SIZE);
        insertMany(batch);
        process.stdout.write(`\r进度: ${Math.min(i + BATCH_SIZE, allEvents.length)} / ${allEvents.length}`);
    }
    console.log('\n');

    // Insert category rules
    console.log('写入分类规则...');
    for (const [app, cat] of Object.entries(categoryRules)) {
        catRuleStmt.run(app, cat);
    }
    console.log(`已写入 ${Object.keys(categoryRules).length} 条分类规则`);

    db.close();

    console.log('\n' + '═'.repeat(50));
    console.log('导入统计:');
    console.log(`  成功导入: ${inserted} 条`);
    console.log(`  跳过: ${skipped} 条`);
    console.log('\n✓ 导入完成！请重启应用查看效果。');
}

reimport().catch(err => {
    console.error('\n✗ 导入失败:', err);
    process.exit(1);
});
