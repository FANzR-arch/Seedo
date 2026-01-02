/*
[INPUT]  ：Mock Data Generator, db.js
[OUTPUT] ：Injected Test Data
[POS]    ：一次性数据注入脚本，用于开发测试（手动执行）
*/
const { generateMockData } = require('./electron/mock_data_generator');
const db = require('./electron/db');

console.log('Generating data...');
const mockData = generateMockData();
console.log(`Generated ${mockData.length} records.`);

console.log('Injecting into DB...');
db.injectMockData(mockData);
console.log('Done.');
