// Directory entry point for `node --test integrations/agent-kit/tests`.
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  for (const file of (await fs.readdir(__dirname)).filter((name) => name.endsWith('.test.mjs')).sort()) {
    await import(pathToFileURL(path.join(__dirname, file)).href);
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
