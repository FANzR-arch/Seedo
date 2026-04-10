import React, { useEffect, useState } from "react";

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
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    setDisplayCountInput(String(currentDisplayCount));
  }, [currentDisplayCount]);

  const showFeedback = (type, message) => {
    setFeedback({ type, message });
    if (type === "success") {
      window.clearTimeout(showFeedback.timeoutId);
      showFeedback.timeoutId = window.setTimeout(() => setFeedback(null), 2200);
    }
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

  const handleSleepMonitorChange = async (event) => {
    try {
      await saveSettings({
        ...settings,
        behavior: {
          ...settings.behavior,
          sleepMonitor: event.target.checked,
        },
      });
      showFeedback("success", t.settingsSaved || "Settings updated.");
    } catch (error) {
      showFeedback(
        "error",
        error?.message || t.settingsSaveFailed || "Failed to save settings.",
      );
    }
  };

  const onAutoStartChange = async () => {
    try {
      await handleAutoStartToggle();
      showFeedback(
        "success",
        t.autoStartSaved || t.settingsSaved || "Settings updated.",
      );
    } catch (error) {
      showFeedback(
        "error",
        error?.message || t.settingsSaveFailed || "Failed to save settings.",
      );
    }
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
                checked={settings.general.autoStart}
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
                value={settings.general.startPage}
                onChange={handleStartPageChange}
                className="settings-input settings-control-fill"
              >
                <option value="dashboard">{t.dashboard}</option>
                <option value="stats">{t.statistics}</option>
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
              {t.generalTrackingSection || "Tracking Preferences"}
            </h3>
            <p className="settings-section-lead">
              {t.generalTrackingSectionDesc ||
                "Keep collection behavior predictable without introducing extra management tools here."}
            </p>
          </div>
        </div>

        <div className="settings-stack">
          <div className="settings-item settings-item-split">
            <div className="settings-copy">
              <div className="settings-label">{t.sleepMonitor}</div>
              <div className="settings-desc">{t.sleepMonitorDesc}</div>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={settings.behavior?.sleepMonitor ?? false}
                onChange={handleSleepMonitorChange}
              />
              <span className="slider"></span>
            </label>
          </div>
        </div>
      </section>

      {feedback ? (
        <div className={`settings-status ${feedback.type}`}>
          {feedback.message}
        </div>
      ) : null}
    </div>
  );
};

export default GeneralSettings;
