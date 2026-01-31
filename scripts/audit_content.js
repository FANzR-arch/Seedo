const fs = require('fs');
const path = require('path');

const srcDir = path.join('d:', '00_Formula', '03_Coding', '20260110_Seedo_v2', 'apps', 'webui', 'src');
const outputFile = 'audit_report_content.txt';

// Clear previous report
if (fs.existsSync(outputFile)) fs.unlinkSync(outputFile);

function log(msg) {
    fs.appendFileSync(outputFile, msg + '\n');
}

function walkDir(dir, callback) {
    fs.readdirSync(dir).forEach(f => {
        let dirPath = path.join(dir, f);
        let isDirectory = fs.statSync(dirPath).isDirectory();
        if (isDirectory) {
            walkDir(dirPath, callback);
        } else {
            callback(path.join(dir, f));
        }
    });
}

const colorRegex = /#[0-9a-fA-F]{3,6}/g;
const chineseRegex = /[\u4e00-\u9fa5]+/g;

log('--- Hardcoded Content Audit ---');

walkDir(srcDir, (filePath) => {
    const content = fs.readFileSync(filePath, 'utf8');
    const ext = path.extname(filePath);
    const relativePath = path.relative(srcDir, filePath);

    if (ext === '.jsx' || ext === '.js') {
        const lines = content.split('\n');
        lines.forEach((line, index) => {
            const trimmed = line.trim();
            // Skip comments and metadata
            if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return;
            if (trimmed.startsWith('[INPUT]') || trimmed.startsWith('[OUTPUT]') || trimmed.startsWith('[POS]') || trimmed.startsWith('[DECISION]')) return;

            // Skip data files
            if (relativePath.includes('locales.js') || relativePath.includes('prompts.js') || relativePath.includes('UIcolor.js')) return;

            // Check for Chinese
            const chineseMatches = line.match(chineseRegex);
            if (chineseMatches) {
                // Filter out common false positives if any (e.g. comments inline)
                // Assuming simple check for now
                if (!line.includes('//') && !line.includes('/*')) {
                    log(`[ZH] ${relativePath}:${index + 1} -> ${trimmed}`);
                }
            }

            // Check for colors in JS/JSX
            // Ignore UIcolor.js (already skipped above)
            const colorMatches = line.match(colorRegex);
            if (colorMatches) {
                // Ignore if it looks like a variable reference or prop passing that is valid?
                // Actually, any hex code in JSX is worth looking at.
                log(`[Color] ${relativePath}:${index + 1} -> ${trimmed}`);
            }
        });
    }

    if (ext === '.css') {
        const lines = content.split('\n');
        lines.forEach((line, index) => {
            const colorMatches = line.match(colorRegex);
            if (colorMatches) {
                if (!line.trim().startsWith('--') && !line.includes('var(')) {
                    // It's a direct color usage
                    log(`[CSS Color] ${relativePath}:${index + 1} -> ${line.trim()}`);
                }
            }
        });
    }
});

console.log('Content audit done.');
