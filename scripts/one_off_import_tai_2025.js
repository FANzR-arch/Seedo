/*
[INPUT]  ：UserData Excel
[OUTPUT] ：Merged db.json
[POS]    ：一次性导入脚本
[DECISION]：基于 import_tai_data_batch.js 修改，专门处理用户指定文件
*/
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

// 绝对路径配置
const sourceFile = String.raw`d:\00_Formula\03_Coding\20260110_Seedo_v2\userdata\Tai数据(2025年01月-2026年01月).xlsx`;
const dbPath = String.raw`d:\00_Formula\03_Coding\20260110_Seedo_v2\data\db.json`;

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
        let dateVal, processName, title, duration, rawCategory;
        
        // 尝试检测格式
        // 格式1: 日期 | 程序名称 | 标题 | 持续时长 | 分类
        if (values[1] instanceof Date || (typeof values[1] === 'string' && values[1].match(/\d{4}[-/]\d{2}[-/]\d{2}/))) {
            dateVal = values[1];
            processName = values[2];
            title = values[3] || processName;
            duration = parseInt(values[4]) || 0;
            rawCategory = values[5];
        } else {
             // 格式2: 程序名称 | 开始时间 | 结束时间 | 持续时长 | 分类 (Seedo/Tai 常见)
            processName = values[1]? values[1].toString() : "";
            dateVal = values[2];
            title = values[3] ? values[3].toString() : processName;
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
                const parsed = new Date(dateVal);
                if (isNaN(parsed.getTime())) {
                    skippedCount++;
                    return;
                }
                startTime = parsed.toISOString();
            } else {
                skippedCount++;
                return;
            }
        } catch (e) {
            skippedCount++;
            return;
        }

        if (duration <= 0) {
            skippedCount++;
            return;
        }

        let category = 'Unclassified';
        if (rawCategory && rawCategory !== '未知' && rawCategory !== '未分类') {
            category = categoryMap[rawCategory] || 'Unclassified';
            if (category !== 'Unclassified') {
                newCategories[processName] = category;
            }
        }

        // 构造 ISO 时间
        // const start = new Date(startTime);
        // const endTime = new Date(start.getTime() + duration * 1000);

        activities.push({
            processName: processName,
            windowTitle: title, 
            startTime: startTime,
            duration: duration,
            category: category
        });

        rowCount++;
    });

    return { activities, categories: newCategories, rowCount };
}

async function run() {
    console.log(`正在读取源文件: ${sourceFile}`);
    if (!fs.existsSync(sourceFile)) {
        console.error("源文件不存在！");
        return;
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(sourceFile);
    const sheet = workbook.getWorksheet(1);
    
    if (!sheet) {
        console.error("未找到工作表 (Sheet 1)");
        return;
    }

    const { activities, categories, rowCount } = await parseSheet(sheet, path.basename(sourceFile));
    console.log(`解析到 ${activities.length} 条记录 (总行数: ${rowCount})`);

    // 读取现有的 db.json (如果存在)
    let db = { activities: [], categories: {} };
    // 确保目录存在
    const dataDir = path.dirname(dbPath);
    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }

    if (fs.existsSync(dbPath)) {
        console.log(`读取现有的 db.json: ${dbPath}`);
        try {
            db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
            if (!Array.isArray(db.activities)) db.activities = [];
            if (!db.categories) db.categories = {};
        } catch (e) {
            console.warn("读取现有 db.json 失败，将创建新文件");
        }
    }

    // 去重逻辑
    const existingSet = new Set(db.activities.map(a => `${a.processName}_${a.startTime}_${a.duration}`));
    let added = 0;
    
    for (const act of activities) {
        const key = `${act.processName}_${act.startTime}_${act.duration}`;
        if (!existingSet.has(key)) {
            db.activities.push(act);
            existingSet.add(key);
            added++;
        }
    }

    // 合并分类
    Object.assign(db.categories, categories);

    // 写入
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
    console.log(`\n导入完成！`);
    console.log(`- 新增记录: ${added}`);
    console.log(`- 总记录数: ${db.activities.length}`);
    console.log(`- 目标文件: ${dbPath}`);
    console.log(`\n请重启应用以应用更改 (数据将被自动迁移至 SQLite)。`);
}

run().catch(console.error);
