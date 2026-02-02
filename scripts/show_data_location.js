// 数据位置说明脚本 - show_data_location.js
const os = require("os");
const path = require("path");

const platform = os.platform();
let dataPath;

if (platform === "win32") {
  dataPath = path.join(process.env.APPDATA, "com.seedo.desktop", "seedo.db");
} else if (platform === "darwin") {
  dataPath = path.join(
    os.homedir(),
    "Library",
    "Application Support",
    "com.seedo.desktop",
    "seedo.db",
  );
} else {
  dataPath = path.join(
    os.homedir(),
    ".config",
    "com.seedo.desktop",
    "seedo.db",
  );
}

console.log("\n📍 Seedo 数据库位置 (Database Location):\n");
console.log(`   ${dataPath}\n`);
console.log("💡 快速打开 (Quick Access):");
console.log(`   - Windows: explorer "${path.dirname(dataPath)}"`);
console.log(`   - macOS:   open "${path.dirname(dataPath)}"`);
console.log(`   - Linux:   xdg-open "${path.dirname(dataPath)}"\n`);
