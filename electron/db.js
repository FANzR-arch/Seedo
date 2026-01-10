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
    // Use local data directory (Portable/Project-local)
    // Use local data directory (Portable/Project-local)
    this.dataDir = path.join(__dirname, '../data');
    if (!fs.existsSync(this.dataDir)) fs.mkdirSync(this.dataDir, { recursive: true });

    const dataDir = this.dataDir; // Alias for local usage in constructor

    this.categoriesPath = path.join(dataDir, 'categories.json');
    this.offlineTagsPath = path.join(dataDir, 'offline_tags.json');
    this.dbPath = path.join(dataDir, 'db.json');
    this.dataCache = null;
    this.lastReadTime = 0;
    this.CACHE_TTL = 5000;
    this.statsCache = {};
    this.statsCacheTime = {};
    this.STATS_CACHE_TTL = 3000;

    // Buffer & Flush
    this.writeBuffer = null; // Stores data waiting to be written
    this.lastBackupDate = '';
    this.init();
    this.initCustomData();

    // Auto-flush every 60s
    setInterval(() => this.flushData(), 60000);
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
      // For initial creation, write immediately
      fs.writeFileSync(this.dbPath, JSON.stringify(initialData, null, 2));
      this.dataCache = initialData;
    }
  }

  getData() {
    const now = Date.now();
    if (this.dataCache && (now - this.lastReadTime < this.CACHE_TTL)) {
      return this.dataCache;
    }

    try {
      if (!fs.existsSync(this.dbPath)) return { activities: [], categories: {}, settings: {} };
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

  clearCache() {
    this.dataCache = null;
    this.lastReadTime = 0;
    this.statsCache = {};
    this.statsCacheTime = {};
  }

  // Modified: Write to memory buffer only
  saveData(data) {
    this.dataCache = data;
    this.writeBuffer = data; // Mark as dirty
    this.lastReadTime = Date.now();
  }

  // New: Flush to disk
  flushData() {
    if (!this.writeBuffer) return;

    // Daily Backup Logic
    const today = new Date().toISOString().split('T')[0];
    if (today !== this.lastBackupDate) {
      this.createBackup();
      this.lastBackupDate = today;
    }

    try {
      const jsonStr = JSON.stringify(this.writeBuffer);
      fs.writeFileSync(this.dbPath, jsonStr);
      // console.log('[DB] Data flushed to disk');

      // Explicit memory release
      this.writeBuffer = null;
      this.dataCache = null; // Force reload on next read

      // Hint garbage collector if available
      if (global.gc) {
        global.gc();
      }
    } catch (e) {
      console.error('[DB] Flush failed:', e);
    }
  }

  addActivity(activity) {
    const db = this.getData();
    activity.category = db.categories[activity.processName] || 'Unclassified';
    db.activities.push(activity);

    if (db.activities.length > 10000) {
      db.activities = db.activities.slice(-10000);
    }

    this.saveData(db);

    // Clear stats cache
    this.statsCache = {};
    this.statsCacheTime = {};

    // Prevent statsCache unbounded growth
    if (Object.keys(this.statsCache).length > 100) {
      this.statsCache = {};
      this.statsCacheTime = {};
      console.log('[DB] Stats cache cleared (exceeded 100 entries)');
    }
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

  // Custom Categories & Offline Tags
  initCustomData() {
    // Categories
    if (!fs.existsSync(this.categoriesPath)) {
      const defaultCategories = [
        { id: 'dev', name: 'Dev', color: '#a7f3d0', icon: 'code' },
        { id: 'work', name: 'Work', color: '#fde68a', icon: 'briefcase' },
        { id: 'entertainment', name: 'Entertainment', color: '#fbcfe8', icon: 'tv' }
      ];
      fs.writeFileSync(this.categoriesPath, JSON.stringify(defaultCategories, null, 2));
    }

    // Offline Tags
    if (!fs.existsSync(this.offlineTagsPath)) {
      const defaultTags = ['健身', '手机', '社交', '灵感'];
      fs.writeFileSync(this.offlineTagsPath, JSON.stringify(defaultTags, null, 2));
    }
  }

  getCategories() {
    try {
      const content = fs.readFileSync(this.categoriesPath, 'utf8');
      return JSON.parse(content);
    } catch (e) {
      return [];
    }
  }

  saveCategories(categories) {
    fs.writeFileSync(this.categoriesPath, JSON.stringify(categories, null, 2));
  }

  getOfflineTags() {
    try {
      const content = fs.readFileSync(this.offlineTagsPath, 'utf8');
      return JSON.parse(content);
    } catch (e) {
      return [];
    }
  }

  saveOfflineTags(tags) {
    fs.writeFileSync(this.offlineTagsPath, JSON.stringify(tags, null, 2));
  }

  setOfflineTag(processName, tag) {
    const tags = this.getOfflineTags();
    tags[processName] = tag;
    this.saveOfflineTags(tags);
  }

  // Settings Management
  getSettings() {
    const dir = this.dataDir || path.join(__dirname, '../data');
    const settingsPath = path.join(dir, 'settings.json');
    if (!fs.existsSync(settingsPath)) {
      const defaultSettings = {
        general: {
          language: 'zh',
          theme: 'light',
          autoStart: false
        },
        behavior: {
          idleThreshold: 300,
          minimizeToTray: true
        }
      };
      fs.writeFileSync(settingsPath, JSON.stringify(defaultSettings, null, 2));
      return defaultSettings;
    }
    return JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
  }

  saveSettings(settings) {
    const settingsPath = path.join(this.dataDir, 'settings.json');
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
  }

  getTodayStats() {
    // 使用统计结果缓存，避免频繁遍历大数组
    const cacheKey = 'today';
    const cacheTime = Date.now();
    if (this.statsCache[cacheKey] && this.statsCacheTime[cacheKey] &&
      (cacheTime - this.statsCacheTime[cacheKey] < this.STATS_CACHE_TTL)) {
      return this.statsCache[cacheKey];
    }

    const db = this.getData();
    const today = new Date().toISOString().split('T')[0];

    const statsMap = {};
    const categoryMap = {};
    const hourlyStats = Array.from({ length: 24 }, (_, i) => ({
      hour: i, Dev: 0, Work: 0, Entertainment: 0, Unclassified: 0
    }));

    // 优化：只遍历今天的记录（如果数据按时间排序，可以提前终止）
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

    const result = {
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

    // 缓存结果
    this.statsCache[cacheKey] = result;
    this.statsCacheTime[cacheKey] = cacheTime;
    return result;
  }

  getTodayTotalDuration() {
    const db = this.getData();
    const today = new Date().toISOString().split('T')[0];
    return db.activities
      .filter(act => act.startTime.startsWith(today))
      .reduce((sum, act) => sum + act.duration, 0);
  }

  getStatsByDate(dateStr) {
    // 使用统计结果缓存
    const cacheKey = `date_${dateStr}`;
    const cacheTime = Date.now();
    if (this.statsCache[cacheKey] && this.statsCacheTime[cacheKey] &&
      (cacheTime - this.statsCacheTime[cacheKey] < this.STATS_CACHE_TTL)) {
      return this.statsCache[cacheKey];
    }

    const db = this.getData();
    const statsMap = {};
    const categoryMap = {};
    const hourlyStats = Array.from({ length: 24 }, (_, i) => ({
      hour: i, Dev: 0, Work: 0, Entertainment: 0, Unclassified: 0
    }));

    // 遍历指定日期的记录
    db.activities.forEach(act => {
      if (act.startTime.startsWith(dateStr)) {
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

    const result = {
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

    // 缓存结果
    this.statsCache[cacheKey] = result;
    this.statsCacheTime[cacheKey] = cacheTime;
    return result;
  }

  getStatsByRange(rangeType) {
    // 使用统计结果缓存
    const cacheKey = `range_${rangeType}`;
    const cacheTime = Date.now();
    if (this.statsCache[cacheKey] && this.statsCacheTime[cacheKey] &&
      (cacheTime - this.statsCacheTime[cacheKey] < this.STATS_CACHE_TTL)) {
      return this.statsCache[cacheKey];
    }

    const db = this.getData();
    const now = new Date();
    let startDate = new Date();

    if (rangeType === 'week') {
      startDate.setDate(now.getDate() - 7);
    } else if (rangeType === 'month') {
      startDate.setDate(now.getDate() - 30);
    } else if (rangeType === 'year') {
      // 对于年度视图，查询当前年份的所有数据
      startDate = new Date(now.getFullYear(), 0, 1); // 当前年份的1月1日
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
        if (rangeType === 'year') {
          // 只统计当前年份的数据
          if (dateObj.getFullYear() === now.getFullYear()) {
            key = dateObj.getMonth();
          } else {
            return; // 跳过非当前年份的数据
          }
        } else {
          key = act.startTime.split('T')[0];
        }

        if (!trendMap[key]) {
          trendMap[key] = { key };
          // 动态初始化：用已知的所有分类初始化
          Object.keys(categoryMap).forEach(catKey => {
            trendMap[key][catKey] = 0;
          });
        }

        // 确保该分类存在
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

        const dayData = trendMap[k] || { key: k };
        // 补全所有分类的 key（即使为0）
        Object.keys(categoryMap).forEach(catKey => {
          if (dayData[catKey] === undefined) dayData[catKey] = 0;
        });

        trend.push({ label, ...dayData });
        curr.setDate(curr.getDate() + 1);
      }
    } else if (rangeType === 'year') {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      for (let i = 0; i < 12; i++) {
        const monthData = trendMap[i] || { key: i };
        // 补全所有分类
        Object.keys(categoryMap).forEach(catKey => {
          if (monthData[catKey] === undefined) monthData[catKey] = 0;
        });
        trend.push({ label: months[i], ...monthData });
      }
    }

    const result = {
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

    this.statsCache[cacheKey] = result;
    this.statsCacheTime[cacheKey] = cacheTime;
    return result;
  }

  getHeatmapStats() {
    // 缓存处理
    const cacheKey = 'heatmap';
    const cacheTime = Date.now();
    if (this.statsCache[cacheKey] && this.statsCacheTime[cacheKey] &&
      (cacheTime - this.statsCacheTime[cacheKey] < this.STATS_CACHE_TTL)) {
      return this.statsCache[cacheKey];
    }

    const db = this.getData();
    // 默认为当年数据
    const now = new Date();
    const startOfYear = new Date(now.getFullYear(), 0, 1).toISOString();

    const heatmap = {}; // { '2025-01-01': 3600 }

    db.activities.forEach(act => {
      // 简单起见，只用 startTime 的日期
      if (act.startTime && typeof act.startTime === 'string' && act.startTime >= startOfYear) {
        const dateStr = act.startTime.split('T')[0];
        if (!heatmap[dateStr]) heatmap[dateStr] = 0;
        heatmap[dateStr] += act.duration;
      }
    });

    this.statsCache[cacheKey] = heatmap;
    this.statsCacheTime[cacheKey] = cacheTime;
    return heatmap;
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

  // 导出数据为 CSV/XLSX 格式（Tai 兼容）
  async exportData(format = 'xlsx', filePath) {
    const db = this.getData();
    const ExcelJS = require('exceljs');

    // 准备导出数据（Tai 格式：程序名称 | 开始时间 | 结束时间 | 持续时长 | 分类）
    const exportData = db.activities.map(act => {
      const startTime = new Date(act.startTime);
      const endTime = act.endTime ? new Date(act.endTime) : new Date(startTime.getTime() + act.duration * 1000);

      // 分类映射（中文显示）
      const categoryMap = {
        'Dev': '开发',
        'Work': '工作',
        'Entertainment': '娱乐',
        'Unclassified': '未分类'
      };

      return {
        程序名称: act.processName || act.title || '',
        开始时间: startTime.toLocaleString('zh-CN', {
          year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit'
        }).replace(/\//g, '-'),
        结束时间: endTime.toLocaleString('zh-CN', {
          year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit'
        }).replace(/\//g, '-'),
        持续时长: `${act.duration}秒`,
        分类: categoryMap[act.category] || act.category || '未分类'
      };
    });

    if (format === 'csv') {
      // CSV 导出
      const csvHeader = '程序名称,开始时间,结束时间,持续时长,分类\n';
      const csvRows = exportData.map(row =>
        `"${row.程序名称}","${row.开始时间}","${row.结束时间}","${row.持续时长}","${row.分类}"`
      ).join('\n');
      fs.writeFileSync(filePath, '\ufeff' + csvHeader + csvRows, 'utf8'); // BOM for Excel
      return { success: true, count: exportData.length };
    } else {
      // XLSX 导出
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('活动记录');

      // 设置表头
      worksheet.columns = [
        { header: '程序名称', key: '程序名称', width: 20 },
        { header: '开始时间', key: '开始时间', width: 20 },
        { header: '结束时间', key: '结束时间', width: 20 },
        { header: '持续时长', key: '持续时长', width: 15 },
        { header: '分类', key: '分类', width: 12 }
      ];

      // 添加数据
      exportData.forEach(row => worksheet.addRow(row));

      // 设置表头样式
      worksheet.getRow(1).font = { bold: true };
      worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' }
      };

      await workbook.xlsx.writeFile(filePath);
      return { success: true, count: exportData.length };
    }
  }

  // 导入数据（支持增量合并）
  async importData(filePath) {
    const ExcelJS = require('exceljs');
    const db = this.getData();

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);
    const sheet = workbook.getWorksheet(1);

    const newActivities = [];
    const newCategories = {};
    const existingKeys = new Set(
      db.activities.map(a => `${a.processName}_${a.startTime}_${a.duration}`)
    );

    // 分类映射（中文 -> 英文）
    const categoryMap = {
      '开发': 'Dev',
      '工作': 'Work',
      '娱乐': 'Entertainment',
      '未分类': 'Unclassified',
      'Dev': 'Dev',
      'Work': 'Work',
      'Entertainment': 'Entertainment',
      'Unclassified': 'Unclassified'
    };

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return; // 跳过表头

      const values = row.values;
      const processName = values[1] || values[2] || '';
      const startTimeStr = values[2] || values[3] || '';
      const endTimeStr = values[3] || values[4] || '';
      const durationStr = values[4] || values[5] || '';
      const categoryStr = values[5] || values[6] || '';

      if (!processName || !startTimeStr) return;

      try {
        const startTime = new Date(startTimeStr);
        const endTime = endTimeStr ? new Date(endTimeStr) : null;
        const duration = durationStr ? parseInt(durationStr.replace(/[^0-9]/g, '')) :
          (endTime ? Math.round((endTime - startTime) / 1000) : 0);

        if (isNaN(duration) || duration <= 0) return;

        const category = categoryMap[categoryStr] || 'Unclassified';
        const key = `${processName}_${startTime.toISOString()}_${duration}`;

        // 避免重复
        if (!existingKeys.has(key)) {
          newActivities.push({
            processName,
            title: processName,
            startTime: startTime.toISOString(),
            endTime: endTime ? endTime.toISOString() : new Date(startTime.getTime() + duration * 1000).toISOString(),
            duration,
            category,
            path: ''
          });

          if (category !== 'Unclassified') {
            newCategories[processName] = category;
          }
        }
      } catch (e) {
        console.warn(`Skipping row ${rowNumber}: ${e.message}`);
      }
    });

    // 合并数据
    db.activities = [...db.activities, ...newActivities];
    Object.assign(db.categories, newCategories);

    // 限制数据量
    if (db.activities.length > 50000) {
      db.activities = db.activities.slice(-50000);
    }

    this.saveData(db);
    return { success: true, imported: newActivities.length, total: db.activities.length };
  }

  // 自动备份
  createBackup() {
    try {
      const backupDir = path.join(app.getPath('userData'), 'backups');
      if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const backupPath = path.join(backupDir, `db_backup_${timestamp}.json`);

      if (fs.existsSync(this.dbPath)) {
        fs.copyFileSync(this.dbPath, backupPath);

        // 只保留最近 10 个备份
        const backups = fs.readdirSync(backupDir)
          .filter(f => f.startsWith('db_backup_') && f.endsWith('.json'))
          .map(f => ({
            name: f,
            path: path.join(backupDir, f),
            time: fs.statSync(path.join(backupDir, f)).mtime
          }))
          .sort((a, b) => b.time - a.time);

        if (backups.length > 10) {
          backups.slice(10).forEach(b => fs.unlinkSync(b.path));
        }

        return { success: true, path: backupPath };
      }
    } catch (e) {
      console.error('Backup failed:', e);
      return { success: false, error: e.message };
    }
  }
  // --- Bulk Data Ops ---
  async mergeActivities(newActivities) {
    if (!newActivities || !Array.isArray(newActivities) || newActivities.length === 0) {
      return { success: false, message: 'No data provided' };
    }

    const db = this.getData();
    let importedCount = 0;
    let skippedCount = 0;

    // Use a Set for O(1) lookups of existing entries to handle deduplication
    // Key format: processName_startTime_duration
    const existingKeys = new Set(
      db.activities.map(a => `${a.processName}_${a.startTime}_${a.duration}`)
    );

    newActivities.forEach(act => {
      // Basic validation
      if (!act.processName || !act.startTime || !act.duration) return;

      const key = `${act.processName}_${act.startTime}_${act.duration}`;
      if (existingKeys.has(key)) {
        skippedCount++;
      } else {
        db.activities.push(act);
        existingKeys.add(key); // Add to set to prevent double insert within same batch
        importedCount++;
      }
    });

    if (importedCount > 0) {
      // Re-sort activities by time
      db.activities.sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
      this.saveData(db);
      this.statsCache = {}; // Invalidate cache
    }

    return {
      success: true,
      imported: importedCount,
      skipped: skippedCount,
      total: importedCount + skippedCount
    };
  }

}

module.exports = new JSONDb();
