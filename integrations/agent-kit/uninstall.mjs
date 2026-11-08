import { install } from "./install.mjs";
install(process.argv.slice(2), true).catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
