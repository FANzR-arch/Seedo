/*
[INPUT]  ：File path (CSV/XLSX)
[OUTPUT] ：Parsed activity array [{ processName, startTime, duration, category }]
[POS]    ：Backend logic for file import, called by main.js
[DECISION]：Using simple line-by-line parsing for CSV to avoid heavy deps, and exceljs for XLSX if needed.
*/
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

class DataImporter {
    constructor() { }

    async parseFile(filePath) {
        const ext = path.extname(filePath).toLowerCase();
        if (ext === '.csv') {
            return this.parseCSV(filePath);
        } else if (ext === '.xlsx') {
            return this.parseXLSX(filePath);
        } else {
            throw new Error(`Unsupported file format: ${ext}`);
        }
    }

    async parseCSV(filePath) {
        const content = fs.readFileSync(filePath, 'utf-8');
        const lines = content.split('\n').filter(line => line.trim());
        const headers = lines[0].split(',').map(h => h.trim().toLowerCase());

        // Basic validation
        if (!headers.includes('process') && !headers.includes('app')) {
            throw new Error("Invalid CSV: Missing 'process' or 'app' column");
        }

        const data = [];
        for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split(',').map(c => c.trim());
            if (cols.length < headers.length) continue;

            const row = {};
            headers.forEach((h, idx) => row[h] = cols[idx]);

            // Adapter for Tai/Seedo formats
            const processName = row['process'] || row['app'] || row['name'];
            const startTime = row['start_time'] || row['starttime'] || row['date'];
            const duration = parseInt(row['duration'] || row['seconds'] || 0, 10);

            if (processName && startTime && duration > 0) {
                // Ensure ISO format
                let dateStr = startTime;
                if (!dateStr.includes('T')) {
                    // Try to fix common formats like "2023-01-01 10:00:00" -> ISO
                    dateStr = dateStr.replace(' ', 'T');
                }

                data.push({
                    processName: processName.replace(/"/g, ''), // Remove quotes
                    startTime: new Date(dateStr).toISOString(),
                    duration: duration,
                    category: row['category'] || 'Unclassified'
                });
            }
        }
        return data;
    }

    async parseXLSX(filePath) {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile(filePath);
        const worksheet = workbook.getWorksheet(1);

        const data = [];
        const headers = [];

        worksheet.getRow(1).eachCell((cell, colNumber) => {
            headers[colNumber] = cell.value.toString().toLowerCase().trim();
        });

        worksheet.eachRow((row, rowNumber) => {
            if (rowNumber === 1) return; // Skip header

            const rowData = {};
            row.eachCell((cell, colNumber) => {
                const header = headers[colNumber];
                if (header) rowData[header] = cell.value;
            });

            // Adapter
            const processName = rowData['process'] || rowData['app'] || rowData['name'];
            // Excel dates might be objects
            let startTime = rowData['start_time'] || rowData['starttime'] || rowData['date'];
            let duration = parseInt(rowData['duration'] || rowData['seconds'] || 0, 10);

            if (startTime && typeof startTime === 'object') {
                startTime = startTime.toISOString();
            }

            if (processName && startTime && duration > 0) {
                data.push({
                    processName,
                    startTime,
                    duration,
                    category: rowData['category'] || 'Unclassified'
                });
            }
        });

        return data;
    }
}

module.exports = new DataImporter();
