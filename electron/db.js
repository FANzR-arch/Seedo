/*
[INPUT]  ：Electron App Path, fs module
[OUTPUT] ：JSON Database CRUD Operations & Statistical Aggregation
[POS]    ：数据持久化层，提供活动记录、分类管理与统计查询
*/
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class JSONDb {
  constructor() {
    this.dbPath = path.join(app.getPath('userData'), 'db.json');
    this.dataCache = null;
    this.lastReadTime = 0;
    this.CACHE_TTL = 1000; // 1秒缓存，减少频繁读盘
    this.init();
  }

  init() {
    if (!fs.existsSync(this.dbPath)) {
      const initialData = {
        activities: [],
        categories: {
          'Code.exe': 'Dev',
          'chrome.exe': 'Work',
          'cursor.exe': 'Dev',
          'Spotify.exe': 'Entertainment'
        },
        settings: {
          theme: 'light',
          lang: 'zh'
        }
      };
      this.saveData(initialData);
    }
  }

  getData() {
    const now = Date.now();
    if (this.dataCache && (now - this.lastReadTime < this.CACHE_TTL)) {
      return this.dataCache;
    }

    try {
      const content = fs.readFileSync(this.dbPath, 'utf8');
      this.dataCache = JSON.parse(content);
      this.lastReadTime = now;
      return this.dataCache;
    } catch (e) {
      const fallback = { activities: [], categories: {}, settings: {} };
      this.dataCache = fallback;
      return fallback;
    }
  }

  saveData(data) {
    fs.writeFileSync(this.dbPath, JSON.stringify(data, null, 2));
    this.dataCache = data;
    this.lastReadTime = Date.now();
  }

  addActivity(activity) {
    const db = this.getData();
    activity.category = db.categories[activity.processName] || 'Unclassified';
    db.activities.push(activity);

    if (db.activities.length > 50000) {
      db.activities = db.activities.slice(-50000);
    }

    this.saveData(db);
  }

  setCategory(processName, category) {
    const db = this.getData();
    db.categories[processName] = category;

    db.activities.forEach(act => {
      if (act.processName === processName) {
        act.category = category;
      }
    });

    this.saveData(db);
  }

  getTodayStats() {
    const db = this.getData();
    const today = new Date().toISOString().split('T')[0];

    const statsMap = {};
    const categoryMap = {};
    const hourlyStats = Array.from({ length: 24 }, (_, i) => ({
      hour: i, Dev: 0, Work: 0, Entertainment: 0, Unclassified: 0
    }));

    db.activities.forEach(act => {
      if (act.startTime.startsWith(today)) {
        if (!statsMap[act.processName]) {
          statsMap[act.processName] = {
            duration: 0,
            category: db.categories[act.processName] || 'Unclassified',
            path: act.path
          };
        }
        statsMap[act.processName].duration += act.duration;

        const cat = db.categories[act.processName] || 'Unclassified';
        if (!categoryMap[cat]) categoryMap[cat] = 0;
        categoryMap[cat] += act.duration;

        const hour = new Date(act.startTime).getHours();
        if (hourlyStats[hour][cat] !== undefined) {
          hourlyStats[hour][cat] += act.duration;
        } else {
          if (!hourlyStats[hour][cat]) hourlyStats[hour][cat] = 0;
          hourlyStats[hour][cat] += act.duration;
        }
      }
    });

    return {
      stats: Object.keys(statsMap)
        .map(name => ({
          process_name: name,
          total_duration: statsMap[name].duration,
          category: statsMap[name].category,
          path: statsMap[name].path
        }))
        .sort((a, b) => b.total_duration - a.total_duration)
        .slice(0, 15),
      categories: categoryMap,
      hourly: hourlyStats,
      total: Object.values(categoryMap).reduce((a, b) => a + b, 0)
    };
  }

  getTodayTotalDuration() {
    const db = this.getData();
    const today = new Date().toISOString().split('T')[0];
    return db.activities
      .filter(act => act.startTime.startsWith(today))
      .reduce((sum, act) => sum + act.duration, 0);
  }

  getStatsByRange(rangeType) {
    const db = this.getData();
    const now = new Date();
    let startDate = new Date();

    if (rangeType === 'week') {
      startDate.setDate(now.getDate() - 7);
    } else if (rangeType === 'month') {
      startDate.setDate(now.getDate() - 30);
    } else if (rangeType === 'year') {
      startDate.setFullYear(now.getFullYear() - 1);
    }
    startDate.setHours(0, 0, 0, 0);

    const startStr = startDate.toISOString();
    const statsMap = {};
    const categoryMap = {};
    const trendMap = {};

    db.activities.forEach(act => {
      if (act.startTime >= startStr) {
        const cat = db.categories[act.processName] || act.category || 'Unclassified';

        if (!statsMap[act.processName]) {
          statsMap[act.processName] = {
            duration: 0,
            category: cat,
            path: act.path
          };
        }
        statsMap[act.processName].duration += act.duration;

        if (!categoryMap[cat]) categoryMap[cat] = 0;
        categoryMap[cat] += act.duration;

        const dateObj = new Date(act.startTime);
        let key;
        if (rangeType === 'year') key = dateObj.getMonth();
        else key = act.startTime.split('T')[0];

        if (!trendMap[key]) trendMap[key] = { key, Dev: 0, Work: 0, Entertainment: 0, Unclassified: 0 };
        if (!trendMap[key][cat]) trendMap[key][cat] = 0;
        trendMap[key][cat] += act.duration;
      }
    });

    let trend = [];
    if (rangeType === 'week' || rangeType === 'month') {
      let curr = new Date(startDate);
      const end = new Date();
      while (curr <= end) {
        const k = curr.toISOString().split('T')[0];
        const label = rangeType === 'week'
          ? curr.toLocaleDateString('zh-CN', { weekday: 'short' })
          : curr.getDate().toString();
        trend.push({ label, ...(trendMap[k] || { Dev: 0, Work: 0, Entertainment: 0, Unclassified: 0 }) });
        curr.setDate(curr.getDate() + 1);
      }
    } else if (rangeType === 'year') {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      for (let i = 0; i < 12; i++) {
        trend.push({ label: months[i], ...(trendMap[i] || { Dev: 0, Work: 0, Entertainment: 0, Unclassified: 0 }) });
      }
    }

    return {
      stats: Object.keys(statsMap)
        .map(name => ({
          process_name: name,
          total_duration: statsMap[name].duration,
          category: statsMap[name].category,
          path: statsMap[name].path
        }))
        .sort((a, b) => b.total_duration - a.total_duration)
        .slice(0, 15),
      categories: categoryMap,
      trend,
      total: Object.values(categoryMap).reduce((a, b) => a + b, 0)
    };
  }

  injectMockData(mockActivities) {
    const db = this.getData();
    db.activities = [...db.activities, ...mockActivities];

    mockActivities.forEach(act => {
      if (!db.categories[act.processName]) {
        db.categories[act.processName] = act.category;
      }
    });

    this.saveData(db);
  }
}

module.exports = new JSONDb();
