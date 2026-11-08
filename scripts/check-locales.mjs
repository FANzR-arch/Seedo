import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { translations } from "../apps/webui/src/locales.js";
const root = fileURLToPath(new URL("../apps/webui/src/", import.meta.url));
const missing = new Set();
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) await walk(path);
    else if (/\.(js|jsx)$/.test(entry.name)) {
      const source = await readFile(path, "utf8");
      for (const [, key] of source.matchAll(
        /\b(?:t|text)\.([A-Za-z_$][\w$]*)(?![\w$]|\s*\()/g,
      )) {
        for (const language of ["en", "zh"])
          if (!(key in translations[language]))
            missing.add(`${language}.${key}`);
      }
    }
  }
}
await walk(root);
for (const key of new Set([
  ...Object.keys(translations.en),
  ...Object.keys(translations.zh),
])) {
  for (const language of ["en", "zh"])
    if (!(key in translations[language])) missing.add(`${language}.${key}`);
}
if (missing.size) {
  console.error([...missing].sort().join("\n"));
  process.exitCode = 1;
} else console.log("Locale keys match in en and zh.");
