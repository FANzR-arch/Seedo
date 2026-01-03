/*
[INPUT]  ：Tai Excel file (UXdesign/Tai数据.xlsx)
[OUTPUT] ：Merged db.json with imported activities
[POS]    ：一次性数据迁移脚本，将 Tai 历史记录导入 Seedo
[DECISION]：使用 ExcelJS 直接读取而非手动转 CSV，保证数据完整性
*/
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

const xlsxPath = "D:\\00_Formula\\03_Coding\\20251231_Seedo\\UXdesign\\Tai数据(2025年01月-2026年01月).xlsx";
const dbPath = "D:\\00_Formula\\03_Coding\\20251231_Seedo\\data\\db.json";

async function importData() {
    console.log(`Reading from: ${xlsxPath}`);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(xlsxPath);
    const sheet = workbook.getWorksheet(1);

    let db = { activities: [], categories: {}, settings: {} };
    if (fs.existsSync(dbPath)) {
        db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    }

    const activities = [];
    const newCategories = {};

    sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // Skip Headers

        const values = row.values;
        // Col 1 is Date, Col 2 is Process, etc.
        const dateVal = values[1];
        if (!dateVal) return;

        let startTime;
        try {
            startTime = new Date(dateVal).toISOString();
        } catch (e) {
            console.warn(`Skipping row ${rowNumber}: Invalid date`);
            return;
        }

        const processName = values[2];
        const title = values[3];
        const duration = parseInt(values[4]) || 0;
        const rawCategory = values[5];

        // Map Category
        let category = 'Unclassified';
        if (rawCategory && rawCategory !== '未知') {
            const map = {
                '办公': 'Work',
                '开发': 'Dev',
                '娱乐': 'Entertainment',
                '设计': 'Work',
                '影音': 'Entertainment',
                'Leisure': 'Entertainment',
                'Coding': 'Dev',
                'Work': 'Work'
            };
            category = map[rawCategory] || 'Unclassified';

            if (category !== 'Unclassified') {
                newCategories[processName] = category;
            }
        }

        activities.push({
            id: Date.now() + rowNumber,
            processName: processName,
            title: title || processName,
            startTime: startTime,
            duration: duration,
            category: category
        });
    });

    console.log(`Parsed ${activities.length} records.`);

    // Merge Data
    db.activities = [...db.activities, ...activities];
    Object.assign(db.categories, newCategories);

    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
    console.log('Import successful!');
}

importData().catch(err => {
    console.error('Import failed:', err);
});
