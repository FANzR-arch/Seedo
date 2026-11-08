import test from "node:test";
import assert from "node:assert/strict";
import { keys, summary, main } from "../skills/seedo/scripts/seedo.mjs";
test("calendar keys match ISO week year boundaries", () => {
  for (const [day, week] of [
    ["2026-01-01", "2026-W1"],
    ["2027-01-01", "2026-W53"],
    ["2024-12-30", "2025-W1"],
  ]) {
    assert.deepEqual(keys(day), {
      day,
      week,
      month: `${day.slice(0, 7)}_month`,
      year: `${day.slice(0, 4)}_year`,
    });
  }
  assert.throws(() => keys("2026-02-30"));
});
test("summary formatting uses returned effective values", () => {
  assert.match(
    summary({
      total: 7500,
      focus_sec: 7200,
      offline_sec: 300,
      stats: [{ process_name: "Editor", duration: 7200 }],
      categories: { Dev: 7200, Offline: 300 },
    }),
    /2h 05m[\s\S]*96.0%/,
  );
});
test("invalid CLI arguments fail before connection", async () => {
  await assert.rejects(main(["range", "decade"]), /范围/);
  await assert.rejects(main(["day", "2026-02-30"]), /日期/);
  await assert.rejects(main(["day", "--limit"]), /缺少值/);
});
