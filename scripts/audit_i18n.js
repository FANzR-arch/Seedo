const fs = require('fs');
const path = require('path');

const localesPath = path.join('d:', '00_Formula', '03_Coding', '20260110_Seedo_v2', 'apps', 'webui', 'src', 'locales.js');
const content = fs.readFileSync(localesPath, 'utf8');

function extractKeys(text, lang) {
    // Regex explanation:
    // Match "lang:"
    // Followed by whitespace and "{"
    // Capture content until a line starting with whitespace and "}"
    // The "}" might be followed by "," or nothing.
    const regex = new RegExp(`${lang}:\\s*{([\\s\\S]*?)}\n?\\s*};?`, 'm');
    const match = text.match(regex);

    // Fallback if the above strict one fails (e.g. if formatting is different)
    // Just find the start position and manually count braces or scan?
    // Let's stick to regex but make the end more flexible

    if (!match) {
        // Try a simpler one: capture until the next "}," or "};"
        // This assumes indentation is nice.
        const simpleRegex = new RegExp(`${lang}:\\s*{([\\s\\S]*?)^\\s*}`, 'm');
        const m2 = text.match(simpleRegex);
        if (!m2) return [];
        return parseKeys(m2[1]);
    }

    return parseKeys(match[1]);
}

function parseKeys(block) {
    const keys = [];
    const lines = block.split('\n');
    lines.forEach(line => {
        // Match key: 'value' or key: "value"
        const keyMatch = line.match(/^\s*([a-zA-Z0-9_]+):/);
        if (keyMatch) keys.push(keyMatch[1]);
    });
    return keys;
}

const enKeys = extractKeys(content, 'en');
const zhKeys = extractKeys(content, 'zh');

const missingInZh = enKeys.filter(k => !zhKeys.includes(k));
const missingInEn = zhKeys.filter(k => !enKeys.includes(k));

const report = [];
report.push('--- i18n Key Parity Check ---');
report.push(`EN Keys: ${enKeys.length}`);
report.push(`ZH Keys: ${zhKeys.length}`);

if (missingInZh.length > 0) {
    report.push(`\nMissing in ZH (${missingInZh.length}):`);
    report.push(JSON.stringify(missingInZh, null, 2));
}
if (missingInEn.length > 0) {
    report.push(`\nMissing in EN (${missingInEn.length}):`);
    report.push(JSON.stringify(missingInEn, null, 2));
}

if (missingInZh.length === 0 && missingInEn.length === 0) {
    report.push('\n✅ Keys match perfectly.');
}

fs.writeFileSync('audit_report_i18n.txt', report.join('\n'));
console.log('i18n audit done.');
