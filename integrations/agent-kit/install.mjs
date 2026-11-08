import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = path.dirname(fileURLToPath(import.meta.url));
export async function install(argv, remove = false) {
  let home = os.homedir(),
    target = "all",
    dry = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--home" && argv[i + 1] && !argv[i + 1].startsWith("--"))
      home = path.resolve(argv[++i]);
    else if (
      argv[i] === "--target" &&
      ["claude", "codex", "all"].includes(argv[i + 1])
    )
      target = argv[++i];
    else if (argv[i] === "--skills" && argv[i + 1] === "seedo") i++;
    else if (argv[i] === "--dry-run") dry = true;
    else throw new Error("安装参数无效。");
  }
  const names =
    target === "all"
      ? [".claude", ".agents"]
      : [target === "claude" ? ".claude" : ".agents"];
  const plans = [];
  for (const name of names) {
    const dest = path.join(home, name, "skills", "seedo");
    let stat;
    try {
      stat = await fs.lstat(dest);
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
    if (stat) {
      if (stat.isSymbolicLink() || !stat.isDirectory())
        throw new Error("拒绝覆盖链接或非目录的 skill。");
      try {
        const mark = await fs.lstat(path.join(dest, ".seedo-kit"));
        if (!mark.isFile() || mark.isSymbolicLink()) throw new Error();
        await fs.readFile(path.join(dest, ".seedo-kit"));
      } catch {
        throw new Error("同名 skill 没有 .seedo-kit 标记，已保留原目录。");
      }
    }
    plans.push({ dest, exists: Boolean(stat) });
  }
  for (const { dest, exists } of plans) {
    console.log(
      `${dry ? "[dry-run] " : ""}${remove ? "卸载" : "安装"} ${dest}`,
    );
    if (dry || (remove && !exists)) continue;
    if (remove) await fs.rm(dest, { recursive: true });
    else {
      const staged = `${dest}.seedo-${process.pid}`;
      const previous = `${staged}.backup`;
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.cp(path.join(root, "skills", "seedo"), staged, {
        recursive: true,
        errorOnExist: true,
        force: false,
      });
      await fs.writeFile(path.join(staged, ".seedo-kit"), "1\n");
      try {
        if (exists) await fs.rename(dest, previous);
        await fs.rename(staged, dest);
      } catch (e) {
        if (exists) await fs.rename(previous, dest).catch(() => {});
        await fs.rm(staged, { recursive: true, force: true });
        throw e;
      }
      if (exists) await fs.rm(previous, { recursive: true });
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  install(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
