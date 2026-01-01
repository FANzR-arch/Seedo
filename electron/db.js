/*
[INPUT]  ：fs, path
[OUTPUT] ：JSON 持久化方法
[POS]    ：数据持久化层（纯 JS 实现，无需编译）
*/
const fs = require('fs');
const path = require('path');

class JSONDb {
  constructor() {
    this.dbPath = path.join(__dirname, '../data/db.json');
    this.init();
  }

  init() {
    if (!fs.existsSync(path.dirname(this.dbPath))) {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }
    if (!fs.existsSync(this.dbPath)) {
      fs.writeFileSync(this.dbPath, JSON.stringify({ activities: [], config: {} }, null, 2));
    }
  }

  getData() {
    const content = fs.readFileSync(this.dbPath, 'utf-8');
    return JSON.parse(content);
  }

  saveData(data) {
    fs.writeFileSync(this.dbPath, JSON.stringify(data, null, 2));
  }

  // 记录一次新的活动
  logActivity(data) {
    const db = this.getData();
    db.activities.push({
      id: Date.now(),
      ...data
    });
    // 自动清理：只保留最近 1000 条记录（保护性能）
    if (db.activities.length > 1000) {
      db.activities.shift();
    }
    this.saveData(db);
  }

  // 获取今日统计
  getTodayStats() {
    const db = this.getData();
    const today = new Date().toISOString().split('T')[0];

    const statsMap = {};
    db.activities.forEach(act => {
      if (act.startTime.startsWith(today)) {
        if (!statsMap[act.processName]) {
          statsMap[act.processName] = 0;
        }
        statsMap[act.processName] += act.duration;
      }
    });

    return Object.keys(statsMap)
      .map(name => ({ process_name: name, total_duration: statsMap[name] }))
      .sort((a, b) => b.total_duration - a.total_duration)
      .slice(0, 10);
  }

  // 获取今天的总时长
  getTodayTotalDuration() {
    const db = this.getData();
    const today = new Date().toISOString().split('T')[0];
    return db.activities
      .filter(act => act.startTime.startsWith(today))
      .reduce((sum, act) => sum + act.duration, 0);
  }
}

module.exports = new JSONDb();
