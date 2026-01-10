const fs = require('fs');

const pngPath = process.argv[2];
const icoPath = process.argv[3];

if (!pngPath || !icoPath) {
    console.error('Usage: node png2ico.js <input.png> <output.ico>');
    process.exit(1);
}

const pngData = fs.readFileSync(pngPath);
const size = pngData.length;

// ICO Header
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0); // Reserved
header.writeUInt16LE(1, 2); // Type (1 = ICO)
header.writeUInt16LE(1, 4); // Count (1 image)

// Directory Entry
header.writeUInt8(0, 6); // Width (0 = 256 or auto)
header.writeUInt8(0, 7); // Height
header.writeUInt8(0, 8); // Colors
header.writeUInt8(0, 9); // Reserved
header.writeUInt16LE(1, 10); // Planes
header.writeUInt16LE(32, 12); // BPP
header.writeUInt32LE(size, 14); // Size
header.writeUInt32LE(22, 18); // Offset (6+16 = 22)

const icoData = Buffer.concat([header, pngData]);

fs.writeFileSync(icoPath, icoData);
console.log(`Converted ${pngPath} to ${icoPath}`);
