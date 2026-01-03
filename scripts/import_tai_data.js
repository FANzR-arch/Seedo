/**
 * Tai Data Import Script
 * 将 Tai 格式的 Excel 数据转换为 Seedo 格式
 * 
 * 使用方法:
 * node scripts/import_tai_data.js "path/to/Tai数据.xlsx"
 */

const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

async function importTaiData(excelPath, dbPath) {
    console.log(`[导入] 读取 Excel: ${excelPath}`);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(excelPath);
    const sheet = workbook.getWorksheet(1);

    // 读取现有数据库
    const db = fs.existsSync(dbPath) ? JSON.parse(fs.readFileSync(dbPath, 'utf8')) : { activities: [], categories: {}, settings: {} };

    // 分类映射（中文 -> 英文）
    const categoryMap = {
        '开发': 'dev',
        '工作': 'work',
        '娱乐': 'entertainment',
        '未分类': 'Unclassified',
    };

    const newActivities = [];
    const existingKeys = new Set(
        db.activities.map(a => `${a.processName}_${a.startTime}_${a.duration}`)
    );

    let rowCount = 0;
    let importedCount = 0;

    sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // 跳过表头
        rowCount++;

        const values = row.values;
        // Tai Excel 格式: 程序名称 | 开始时间 | 结束时间 | 持续时长 | 分类
        const processName = values[1] || '';
        const startTimeStr = values[2] || '';
        const endTimeStr = values[3] || '';
        const durationStr = values[4] || '';
        const categoryStr = values[5] || '';

        if (!processName || !startTimeStr) return;

        try {
            const startTime = new Date(startTimeStr);
            const endTime = endTimeStr ? new Date(endTimeStr) : null;

            // Handle both string and numeric duration
            let duration = 0;
            if (typeof durationStr === 'number') {
                duration = Math.round(durationStr);
            } else if (typeof durationStr === 'string') {
                duration = parseInt(durationStr.replace(/[^0-9]/g, ''));
            } else if (endTime) {
                duration = Math.round((endTime - startTime) / 1000);
            }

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

                // 更新分类映射
                if (category !== 'Unclassified' && !db.categories[processName]) {
                    db.categories[processName] = category;
                }

                importedCount++;
            }
        } catch (e) {
            console.warn(`[警告] 跳过行 ${rowNumber}: ${e.message}`);
        }
    });

    // 合并数据
    db.activities = [...db.activities, ...newActivities];

    // 按时间排序
    db.activities.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

    // 限制数据量（保留最近 50000 条）
    if (db.activities.length > 50000) {
        db.activities = db.activities.slice(-50000);
    }

    // 保存
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));

    console.log(`[完成] 总行数: ${rowCount}, 已导入: ${importedCount}, 总活动数: ${db.activities.length}`);
    return { rowCount, importedCount, total: db.activities.length };
}

// 命令行模式
if (require.main === module) {
    const excelPath = process.argv[2] || path.join(__dirname, '../UXdesign/Tai数据(2025年01月-2026年01月).xlsx');
    const dbPath = path.join(__dirname, '../data/db.json');

    importTaiData(excelPath, dbPath)
        .then(result => {
            console.log('[成功] 数据导入完成', result);
            process.exit(0);
        })
        .catch(err => {
            console.error('[错误]', err);
            process.exit(1);
        });
}

module.exports = importTaiData;
