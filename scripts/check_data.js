/*
[INPUT]  ：data/db.json
[OUTPUT] ：Console log with data range statistics
[POS]    ：数据验证工具，快速检查 db.json 的记录范围
[DECISION]：采用纯 Node.js 脚本读取 JSON 文件，这是最快速验证数据完整性的方式，无需启动完整应用。
*/
const fs = require('fs');

const db = JSON.parse(fs.readFileSync('data/db.json', 'utf8'));
const activities = db.activities;

if (activities.length === 0) {
    console.log("No activities found.");
} else {
    // Sort by time
    activities.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
    const first = activities[0];
    const last = activities[activities.length - 1];

    console.log(`Total Records: ${activities.length}`);
    console.log(`First Record: ${first.startTime}`);
    console.log(`Last Record: ${last.startTime}`);

    // Check today
    const today = new Date().toISOString().split('T')[0];
    const todayActs = activities.filter(a => a.startTime.startsWith(today));
    console.log(`Records for Today (${today}): ${todayActs.length}`);
}
