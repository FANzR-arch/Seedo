import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { install } from "../install.mjs";
test("temporary home installation, idempotence, ownership, dry run and teardown", async (t) => {
  await assert.rejects(install(["--home", "--dry-run"]), /安装参数无效/);
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "seedo-install-"));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  const args = ["--home", home, "--target", "all"];
  await install([...args, "--dry-run"]);
  assert.deepEqual(await fs.readdir(home), []);
  await install(args);
  await install(args);
  for (const target of [".claude", ".agents"])
    assert.match(
      await fs.readFile(
        path.join(home, target, "skills/seedo/SKILL.md"),
        "utf8",
      ),
      /name: seedo/,
    );
  await install(args, true);
  assert.deepEqual(await fs.readdir(path.join(home, ".agents/skills")), []);
  const dest = path.join(home, ".claude/skills/seedo");
  await fs.mkdir(dest);
  await fs.writeFile(path.join(dest, "personal"), "keep");
  await assert.rejects(install(args), /没有 .seedo-kit/);
  assert.equal(await fs.readFile(path.join(dest, "personal"), "utf8"), "keep");
  await assert.rejects(install(args, true), /没有 .seedo-kit/);
});
