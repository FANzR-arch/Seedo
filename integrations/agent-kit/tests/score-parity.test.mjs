import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  computeLocalScore,
  computeLocalKeywords,
} from "../../../apps/webui/src/utils/score.js";
test("JavaScript score matches the same twenty fixtures checked by Rust", async () => {
  const cases = JSON.parse(
    await readFile(
      new URL("./fixtures/score-cases.json", import.meta.url),
      "utf8",
    ),
  );
  assert.equal(cases.length, 20);
  for (const data of cases)
    assert.equal(
      computeLocalScore(data.categories, data.weights),
      data.expected,
    );
  assert.equal(computeLocalScore({}, {}), 50);
  assert.equal(computeLocalScore({ Dev: 100 }, { Dev: 0.01 }), 51);
  assert.equal(computeLocalScore({ Dev: 100 }, { Dev: "not numeric" }), 50);
  assert.equal(
    computeLocalKeywords({
      stats: [{ process_name: "Editor" }, { process_name: "Browser" }],
      categories: { Dev: 100, Offline: 10 },
    }),
    "Editor, Browser, Dev",
  );
});
