/*
[INPUT]  ：Tai Excel files (应用数据 + 网页统计数据)
[OUTPUT] ：Merged db.json with imported activities
[POS]    ：批量数据迁移脚本，将多个 Tai 历史记录文件导入 Seedo
[DECISION]：使用 ExcelJS 直接读取，支持多文件批量导入，自动去重
*/
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

// 文件路径配置
const basePath = path.join(__dirname, '..');
const filesToImport = [
    path.join(basePath, 'UXdesign', 'Tai数据(2025年01月-2026年01月).xlsx'),
    path.join(basePath, 'UXdesign', 'Tai网页统计数据(2026年01月).xlsx')
];
const dbPath = path.join(basePath, 'data', 'db.json');

// 分类映射（中文 -> 英文）
const categoryMap = {
    '办公': 'Work',
    '开发': 'Dev',
    '娱乐': 'Entertainment',
    '设计': 'Work',
    '影音': 'Entertainment',
    'Leisure': 'Entertainment',
    'Coding': 'Dev',
    'Work': 'Work',
    '工作': 'Work',
    '未分类': 'Unclassified',
    '未知': 'Unclassified'
};

async function parseSheet(sheet, fileName) {
    const activities = [];
    const newCategories = {};
    let rowCount = 0;
    let skippedCount = 0;

    sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // Skip Headers

        const values = row.values;
        
        // 尝试多种列格式（适应不同的 Excel 文件格式）
        // 格式1: 日期 | 程序名称 | 标题 | 持续时长 | 分类
        // 格式2: 程序名称 | 开始时间 | 结束时间 | 持续时长 | 分类
        let dateVal, processName, title, duration, rawCategory;
        
        if (values[1] instanceof Date || (typeof values[1] === 'string' && values[1].match(/\d{4}[-/]\d{2}[-/]\d{2}/))) {
            // 格式1: 第一列是日期
            dateVal = values[1];
            processName = values[2];
            title = values[3] || processName;
            duration = parseInt(values[4]) || 0;
            rawCategory = values[5];
        } else {
            // 格式2: 第一列是程序名称，第二列是开始时间
            processName = values[1];
            dateVal = values[2];
            title = values[3] || processName;
            duration = parseInt(values[4]) || 0;
            rawCategory = values[5];
        }

        if (!dateVal || !processName) {
            skippedCount++;
            return;
        }

        let startTime;
        try {
            if (dateVal instanceof Date) {
                startTime = dateVal.toISOString();
            } else if (typeof dateVal === 'string') {
                // 尝试解析日期字符串
                const parsed = new Date(dateVal);
                if (isNaN(parsed.getTime())) {
                    console.warn(`[${fileName}] Row ${rowNumber}: Invalid date format: ${dateVal}`);
                    skippedCount++;
                    return;
                }
                startTime = parsed.toISOString();
            } else {
                console.warn(`[${fileName}] Row ${rowNumber}: Invalid date value`);
                skippedCount++;
                return;
            }
        } catch (e) {
            console.warn(`[${fileName}] Row ${rowNumber}: Date parse error: ${e.message}`);
            skippedCount++;
            return;
        }

        if (duration <= 0) {
            skippedCount++;
            return;
        }

        // 处理分类
        let category = 'Unclassified';
        if (rawCategory && rawCategory !== '未知' && rawCategory !== '未分类') {
            category = categoryMap[rawCategory] || 'Unclassified';
            if (category !== 'Unclassified') {
                newCategories[processName] = category;
            }
        }

        // 计算结束时间
        const start = new Date(startTime);
        const endTime = new Date(start.getTime() + duration * 1000);

        activities.push({
            processName: processName,
            title: title || processName,
            startTime: startTime,
            endTime: endTime.toISOString(),
            duration: duration,
            category: category,
            path: ''
        });

        rowCount++;
    });

    return {
        activities,
        categories: newCategories,
        stats: {
            total: rowCount,
            skipped: skippedCount
        }
    };
}

async function importData() {
    console.log('=== Seedo 批量数据导入工具 ===\n');

    // 检查文件是否存在
    const existingFiles = [];
    for (const filePath of filesToImport) {
        if (fs.existsSync(filePath)) {
            existingFiles.push(filePath);
            console.log(`✓ 找到文件: ${path.basename(filePath)}`);
        } else {
            console.warn(`✗ 文件不存在: ${path.basename(filePath)}`);
        }
    }

    if (existingFiles.length === 0) {
        console.error('错误: 没有找到任何可导入的文件！');
        return;
    }

    console.log(`\n准备导入 ${existingFiles.length} 个文件...\n`);

    // 读取现有数据库
    let db = { activities: [], categories: {}, settings: {} };
    if (fs.existsSync(dbPath)) {
        db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
        console.log(`当前数据库已有 ${db.activities.length} 条记录`);
    }

    // 创建去重集合（基于 processName + startTime + duration）
    const existingKeys = new Set(
        db.activities.map(a => `${a.processName}_${a.startTime}_${a.duration}`)
    );

    let totalImported = 0;
    let totalSkipped = 0;
    let totalDuplicates = 0;

    // 逐个处理文件
    for (const filePath of existingFiles) {
        const fileName = path.basename(filePath);
        console.log(`\n处理文件: ${fileName}`);
        console.log('─'.repeat(50));

        try {
            const workbook = new ExcelJS.Workbook();
            await workbook.xlsx.readFile(filePath);
            const sheet = workbook.getWorksheet(1);

            if (!sheet) {
                console.warn(`  警告: 文件 ${fileName} 没有工作表，跳过`);
                continue;
            }

            const result = await parseSheet(sheet, fileName);
            const { activities, categories, stats } = result;

            console.log(`  解析完成: ${stats.total} 条记录，跳过 ${stats.skipped} 条无效记录`);

            // 去重并合并
            let imported = 0;
            let duplicates = 0;

            for (const act of activities) {
                const key = `${act.processName}_${act.startTime}_${act.duration}`;
                if (!existingKeys.has(key)) {
                    db.activities.push(act);
                    existingKeys.add(key);
                    imported++;
                } else {
                    duplicates++;
                }
            }

            // 合并分类
            Object.assign(db.categories, categories);

            totalImported += imported;
            totalDuplicates += duplicates;
            totalSkipped += stats.skipped;

            console.log(`  导入结果: 新增 ${imported} 条，重复 ${duplicates} 条`);

        } catch (err) {
            console.error(`  错误: 处理文件 ${fileName} 时出错:`, err.message);
        }
    }

    // 限制数据量（保留最近 50000 条）
    if (db.activities.length > 50000) {
        console.log(`\n数据量超过限制，保留最近 50000 条记录`);
        db.activities = db.activities.slice(-50000);
    }

    // 保存数据库
    console.log('\n' + '═'.repeat(50));
    console.log('导入统计:');
    console.log(`  新增记录: ${totalImported} 条`);
    console.log(`  重复记录: ${totalDuplicates} 条`);
    console.log(`  无效记录: ${totalSkipped} 条`);
    console.log(`  数据库总计: ${db.activities.length} 条记录`);
    console.log(`  分类数量: ${Object.keys(db.categories).length} 个`);

    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
    console.log('\n✓ 导入完成！数据已保存到:', dbPath);
}

// 执行导入
importData().catch(err => {
    console.error('\n✗ 导入失败:', err);
    process.exit(1);
});

