// Run with playwright-cli run-code --filename against the local webui preview.
async function testAgentSettings(page) {
  const results = [];
  const source = () =>
    page.getByRole("textbox", {
      name: /^(agent-worklog 数据来源目录|agent-worklog source folder)$/,
    });
  const syncButton = () =>
    page.getByRole("button", { name: /^(立即同步|Sync now)$/ });
  const idle = () =>
    page.waitForFunction(
      () =>
        document.querySelector(".agent-settings")?.getAttribute("aria-busy") ===
        "false",
    );
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const setup = async (fail = false) => {
    await page.evaluate((fail) => {
      const api = window.tauriAPI;
      const config = {
        agent_api_enabled: true,
        agent_api_detail: "full",
        agent_api_write: false,
        agentlog_enabled: true,
        agent_worklog_dir: "D:/Synthetic/worklog",
        agentlog_auto_sync: true,
        agentlog_capture: "title",
        agentlog_exclude: [],
        agentlog_retention_days: 180,
        token_exists: true,
        token_last4: "test",
        kit_dir: "D:/Synthetic/kit",
        discovery_file: "D:/Synthetic/agent_api.json",
        sync_script_found: true,
      };
      const state = {
        fail,
        saves: 0,
        finished: 0,
        syncs: 0,
        config,
        used: null,
      };
      window.__agentSettingsTest = state;
      api.getAgentApiConfig = async () => structuredClone(config);
      api.getAgentApiLog = async () => [];
      api.getAgentWorklogSyncStatus = async () => ({ running: false });
      api.setAgentApiConfig = async (patch) => {
        state.saves += 1;
        await new Promise((resolve) => setTimeout(resolve, 300));
        state.finished += 1;
        if (state.fail) return null;
        Object.assign(config, patch);
        return structuredClone(config);
      };
      api.runAgentWorklogSync = async () => {
        state.syncs += 1;
        state.used = structuredClone(config);
        return {
          exit_code: 0,
          summary: { accepted: 0 },
          last_sync_at: Date.now(),
        };
      };
    }, fail);
    await page.getByRole("button", { name: /^(设 置|Settings)$/ }).click();
    await page.getByRole("button", { name: /^(常规|General)$/ }).click();
    await page
      .getByRole("button", { name: /^(本地 Agent|Local Agent)$/ })
      .click();
    await source().waitFor();
  };

  await setup();
  await source().fill("D:/Synthetic/changed");
  await syncButton().click();
  await page.waitForFunction(() => window.__agentSettingsTest.syncs === 1);
  let state = await page.evaluate(() => window.__agentSettingsTest);
  check(
    state.saves === 1 &&
      state.used.agent_worklog_dir === "D:/Synthetic/changed",
    "The first sync click must wait for the saved source path",
  );
  results.push("first click saves then syncs once");

  await setup(true);
  await source().fill("D:/Synthetic/retry");
  await syncButton().click();
  await idle();
  state = await page.evaluate(() => window.__agentSettingsTest);
  check(
    state.finished === 1 && state.syncs === 0,
    "Failed source saves must prevent syncing",
  );
  check(
    (await source().inputValue()) === "D:/Synthetic/retry",
    "Failed saves must preserve the source draft",
  );
  results.push("failed save blocks sync and keeps the draft");
  await page.evaluate(() => {
    window.__agentSettingsTest.fail = false;
  });
  await syncButton().click();
  await page.waitForFunction(() => window.__agentSettingsTest.syncs === 1);
  state = await page.evaluate(() => window.__agentSettingsTest);
  check(
    state.saves === 2 && state.used.agent_worklog_dir === "D:/Synthetic/retry",
    "A retry must persist the draft before syncing",
  );
  results.push("retry persists the draft and resumes sync");

  await setup();
  await source().fill("D:/Synthetic/concurrent");
  const excluded = page.getByRole("textbox", {
    name: /^(排除目录前缀，每行一个|Excluded directory prefixes, one per line)$/,
  });
  await excluded.fill("D:/Private");
  await page.waitForFunction(() => window.__agentSettingsTest.finished === 1);
  check(
    (await excluded.inputValue()) === "D:/Private",
    "An unrelated save must preserve the exclusion draft",
  );
  await syncButton().click();
  await page.waitForFunction(() => window.__agentSettingsTest.syncs === 1);
  state = await page.evaluate(() => window.__agentSettingsTest);
  check(
    state.used.agentlog_exclude[0] === "D:/Private",
    "Exclusions must be persisted before syncing",
  );
  results.push("unrelated saves preserve drafts and ordered settings");

  await setup(true);
  const automatic = page.getByRole("checkbox", {
    name: /^(每 15 分钟自动同步|Sync automatically every 15 minutes)$/,
  });
  await automatic.focus();
  await automatic.press("Space");
  await idle();
  check(
    await automatic.isChecked(),
    "Failed toggle saves must show the persisted value",
  );
  results.push("failed toggles retain the persisted setting");
  return { passed: results.length, scenarios: results };
}
