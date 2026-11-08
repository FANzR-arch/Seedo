import React, { useEffect, useState } from "react";
import { toast } from "../../utils/toast";
import { tauriAPI } from "../../tauriAPI";

const MIN_DISPLAY_COUNT = 5;
const MAX_DISPLAY_COUNT = 50;

const clampDisplayCount = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) return fallback;
  return Math.min(MAX_DISPLAY_COUNT, Math.max(MIN_DISPLAY_COUNT, parsed));
};

const GeneralSettings = ({
  settings,
  saveSettings,
  handleAutoStartToggle,
  t,
}) => {
  const currentDisplayCount = settings.general.moreDisplayCount ?? 20;
  const [displayCountInput, setDisplayCountInput] = useState(
    String(currentDisplayCount),
  );

  useEffect(() => {
    setDisplayCountInput(String(currentDisplayCount));
  }, [currentDisplayCount]);

  // Feedback is shown as a toast so it is visible regardless of scroll position
  const showFeedback = (type, message) => {
    if (type === "success") toast.success(message, { duration: 2200 });
    else toast.error(message);
  };

  const persistGeneralSettings = async (patch, successMessage) => {
    try {
      await saveSettings({
        ...settings,
        general: {
          ...settings.general,
          ...patch,
        },
      });
      showFeedback("success", successMessage);
    } catch (error) {
      showFeedback(
        "error",
        error?.message || t.settingsSaveFailed || "Failed to save settings.",
      );
    }
  };

  const handleDisplayCountBlur = async () => {
    const nextValue = clampDisplayCount(displayCountInput, currentDisplayCount);
    setDisplayCountInput(String(nextValue));

    if (nextValue === currentDisplayCount) return;

    await persistGeneralSettings(
      { moreDisplayCount: nextValue },
      t.displayCountSaved || t.settingsSaved || "Display count updated.",
    );
  };

  const handleStartPageChange = async (event) => {
    await persistGeneralSettings(
      { startPage: event.target.value },
      t.settingsSaved || "Settings updated.",
    );
  };

  const [autoStartBusy, setAutoStartBusy] = useState(false);

  const onAutoStartChange = async () => {
    if (autoStartBusy) return;
    setAutoStartBusy(true);
    try {
      const changed = await handleAutoStartToggle();
      if (changed === false) return;
      showFeedback(
        "success",
        t.autoStartSaved || t.settingsSaved || "Settings updated.",
      );
    } catch (error) {
      showFeedback(
        "error",
        error?.message || t.settingsSaveFailed || "Failed to save settings.",
      );
    } finally {
      setAutoStartBusy(false);
    }
  };

  // Anonymous launch ping (install id + version). Stored in the backend
  // settings table because the desktop app reads it before the UI loads.
  const [telemetryOn, setTelemetryOn] = useState(true);
  const [telemetryBusy, setTelemetryBusy] = useState(false);
  useEffect(() => {
    let cancelled = false;
    tauriAPI.getSettings("telemetry_enabled").then((value) => {
      if (!cancelled) setTelemetryOn(value !== "false");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const onTelemetryChange = async () => {
    if (telemetryBusy) return;
    const next = !telemetryOn;
    setTelemetryBusy(true);
    setTelemetryOn(next);
    const ok = await tauriAPI.saveSettings("telemetry_enabled", next ? "true" : "false");
    setTelemetryBusy(false);
    if (!ok) {
      setTelemetryOn(!next);
      showFeedback("error", t.settingsSaveFailed || "Failed to save settings.");
      return;
    }
    showFeedback("success", t.settingsSaved || "Settings updated.");
  };

  return (
    <div className="settings-page-grid">
      <section className="brutalist-card settings-card">
        <div className="settings-card-header">
          <div>
            <h3 className="settings-section-title">
              {t.generalStartupSection || "Startup & Display"}
            </h3>
            <p className="settings-section-lead">
              {t.generalStartupSectionDesc ||
                "Choose how Seedo opens and how much activity detail it shows by default."}
            </p>
          </div>
        </div>

        <div className="settings-stack">
          <div className="settings-item settings-item-split">
            <div className="settings-copy">
              <div className="settings-label">{t.autoStart}</div>
              <div className="settings-desc">{t.autoStartDesc}</div>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={Boolean(settings.general.autoStart)}
                disabled={autoStartBusy}
                aria-label={t.autoStart}
                onChange={onAutoStartChange}
              />
              <span className="slider"></span>
            </label>
          </div>

          <div className="settings-item">
            <div className="settings-copy">
              <div className="settings-label">{t.startPage}</div>
              <div className="settings-desc">
                {t.startPageDesc ||
                  "Pick the first view you want to see after Seedo launches."}
              </div>
            </div>
            <div className="settings-control">
              <select
                value={
                  settings.general.startPage === "stats"
                    ? "statistics"
                    : settings.general.startPage || "dashboard"
                }
                aria-label={t.startPage}
                onChange={handleStartPageChange}
                className="settings-input settings-control-fill"
              >
                <option value="dashboard">{t.dashboard}</option>
                <option value="statistics">{t.statistics}</option>
              </select>
            </div>
          </div>

          <div className="settings-item">
            <div className="settings-copy">
              <div className="settings-label">{t.moreDisplayCount}</div>
              <div className="settings-desc">
                {t.moreDisplayCountDesc ||
                  "Control how many activity rows are shown before expanding the list."}
              </div>
            </div>
            <div className="settings-control settings-control-compact">
              <input
                type="number"
                min={MIN_DISPLAY_COUNT}
                max={MAX_DISPLAY_COUNT}
                value={displayCountInput}
                onChange={(event) => setDisplayCountInput(event.target.value)}
                onBlur={handleDisplayCountBlur}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }
                }}
                aria-label={t.moreDisplayCount}
                className="settings-input settings-control-fill"
              />
              <span className="settings-hint">
                {t.displayCountHint || `${MIN_DISPLAY_COUNT}-${MAX_DISPLAY_COUNT}`}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="brutalist-card settings-card">
        <div className="settings-card-header">
          <div>
            <h3 className="settings-section-title">
              {t.privacySection || "隐私与联网"}
            </h3>
            <p className="settings-section-lead">
              {t.privacySectionDesc ||
                "活动记录只保存在本机数据库。只有以下情况会联网：你主动使用 AI 复盘或分类建议时，相关活动摘要会发给你选定的 AI 服务；以及下面这项匿名启动统计。"}
            </p>
          </div>
        </div>
        <div className="settings-stack">
          <div className="settings-item settings-item-split">
            <div className="settings-copy">
              <div className="settings-label">{t.telemetryLabel || "匿名启动统计"}</div>
              <div className="settings-desc">
                {t.telemetryDesc ||
                  "每次启动发送一个随机安装 ID 和版本号到 analytics.seedo.tech，用于统计活跃用户数。不包含任何活动记录。关闭后下次启动生效。"}
              </div>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={telemetryOn}
                disabled={telemetryBusy}
                aria-label={t.telemetryLabel || "匿名启动统计"}
                onChange={onTelemetryChange}
              />
              <span className="slider"></span>
            </label>
          </div>
        </div>
      </section>
    </div>
  );
};

export default GeneralSettings;
