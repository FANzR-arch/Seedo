import React, { useState } from "react";
import {
  Calendar,
  Download,
  Lock,
  Save,
  Unlock,
  Upload,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { tauriAPI } from "../tauriAPI";

const downloadText = (content, filename, mimeType) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};

const getRangeTimestamps = (preset) => {
  const now = new Date();
  const start = new Date(now);
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);

  if (preset === "today") {
    start.setHours(0, 0, 0, 0);
  } else if (preset === "yesterday") {
    start.setDate(now.getDate() - 1);
    start.setHours(0, 0, 0, 0);
    end.setDate(now.getDate() - 1);
    end.setHours(23, 59, 59, 999);
  } else if (preset === "week") {
    const day = now.getDay() || 7;
    start.setDate(now.getDate() - (day - 1));
    start.setHours(0, 0, 0, 0);
  } else if (preset === "last7") {
    start.setDate(now.getDate() - 6);
    start.setHours(0, 0, 0, 0);
  }

  return {
    startTs: start.getTime(),
    endTs: end.getTime(),
  };
};

const ExportCenter = ({ t }) => {
  const [range, setRange] = useState("today");
  const [redact, setRedact] = useState(false);
  const [busyAction, setBusyAction] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const isBusy = (action) => busyAction === action;

  const resetFeedback = () => {
    setResult(null);
    setError(null);
  };

  const handleStandardExport = async () => {
    setBusyAction("standard");
    resetFeedback();

    try {
      const { startTs, endTs } = getRangeTimestamps(range);
      const json = await tauriAPI.exportStandardPackage({
        startTs,
        endTs,
        rangePreset: range,
        redact,
      });

      downloadText(
        json,
        `seedo_export_${range}.json`,
        "application/json;charset=utf-8",
      );
      setResult(
        t.standardExportSuccess ||
          t.downloadSuccess ||
          "Standard JSON exported successfully.",
      );
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleBundleExport = async () => {
    setBusyAction("bundleExport");
    resetFeedback();

    try {
      const json = await tauriAPI.exportClassificationBundle();
      const date = new Date().toISOString().slice(0, 10);
      downloadText(
        json,
        `seedo_classification_bundle_${date}.json`,
        "application/json;charset=utf-8",
      );
      setResult(
        t.classificationBundleExportSuccess ||
          "Classification bundle exported successfully.",
      );
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleBundleImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setBusyAction("bundleImport");
    resetFeedback();

    try {
      const jsonStr = await file.text();
      const count = await tauriAPI.importClassificationBundle(jsonStr);
      setResult(
        `${
          t.classificationBundleImportSuccess ||
          "Classification bundle imported:"
        } ${count}`,
      );
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      event.target.value = "";
      setBusyAction(null);
    }
  };

  const handleBackup = async () => {
    setBusyAction("backup");
    resetFeedback();

    try {
      const path = await tauriAPI.createBackup();
      if (!path) {
        throw new Error(t.backupFailed || "Backup failed");
      }

      setResult(
        `${t.backupSuccess || "Backup created successfully"}${t.pathSuffix || ":"} ${path}`,
      );
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="settings-page-grid">
      <section className="brutalist-card settings-card">
        <div className="settings-card-header">
          <div>
            <h3 className="settings-section-title">
              {t.standardizedExport || "Standardized Export"}
            </h3>
            <p className="settings-section-lead">
              {t.standardizedExportDesc ||
                "Export one clean JSON package for AI workflows, analysis, and external tooling."}
            </p>
          </div>
        </div>

        <div className="settings-stack">
          <div className="settings-item">
            <div className="settings-copy">
              <div className="settings-label">
                <Calendar size={16} />
                {t.timeRange || "Time Range"}
              </div>
              <div className="settings-desc">
                {t.standardExportRangeDesc ||
                  "Choose the date window that should be included in this export package."}
              </div>
            </div>
            <div className="settings-control">
              <select
                value={range}
                onChange={(event) => setRange(event.target.value)}
                className="settings-input settings-control-fill"
              >
                <option value="today">{t.range_today}</option>
                <option value="yesterday">{t.range_yesterday}</option>
                <option value="week">{t.range_week}</option>
                <option value="last7">{t.range_last7}</option>
              </select>
            </div>
          </div>

          <div className="settings-item settings-item-split">
            <div className="settings-copy">
              <div className="settings-label">
                {redact ? <Lock size={16} /> : <Unlock size={16} />}
                {t.redactInfo || "Redact Sensitive Info"}
              </div>
              <div className="settings-desc">
                {t.redactInfoDesc ||
                  "Hide titles and URLs in the exported file while keeping structure and duration data."}
              </div>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={redact}
                onChange={(event) => setRedact(event.target.checked)}
              />
              <span className="slider"></span>
            </label>
          </div>
        </div>

        <div className="settings-actions">
          <button
            className="brutalist-btn settings-primary-action"
            onClick={handleStandardExport}
            disabled={busyAction !== null}
          >
            <Download size={18} />
            {isBusy("standard")
              ? t.exporting || "Exporting..."
              : t.exportStandardJson || "Export Standard JSON"}
          </button>
        </div>
      </section>

      <section className="brutalist-card settings-card">
        <div className="settings-card-header">
          <div>
            <h3 className="settings-section-title">
              {t.classificationBundle || "Classification Bundle"}
            </h3>
            <p className="settings-section-lead">
              {t.classificationBundleDesc ||
                "Move your categories, rules, and offline tags without exporting history data."}
            </p>
          </div>
        </div>

        <div className="settings-stack">
          <div className="settings-item">
            <div className="settings-copy">
              <div className="settings-label">{t.exportBundle || "Export Bundle"}</div>
              <div className="settings-desc">
                {t.exportBundleDesc ||
                  "Save your custom categories, category rules, task rules, and offline tags as one JSON bundle."}
              </div>
            </div>
            <div className="settings-actions">
              <button
                className="brutalist-btn settings-primary-action"
                onClick={handleBundleExport}
                disabled={busyAction !== null}
              >
                <Download size={18} />
                {isBusy("bundleExport")
                  ? t.exporting || "Exporting..."
                  : t.exportBundleAction || "Export Classification Bundle"}
              </button>
            </div>
          </div>

          <div className="settings-item">
            <div className="settings-copy">
              <div className="settings-label">{t.importBundle || "Import Bundle"}</div>
              <div className="settings-desc">
                {t.importBundleDesc ||
                  "Restore custom categories and rules from a classification bundle JSON file."}
              </div>
            </div>
            <div className="settings-actions">
              <label className="settings-secondary-upload">
                <Upload size={18} />
                {isBusy("bundleImport")
                  ? t.importing || "Importing..."
                  : t.importBundleAction || "Choose JSON File"}
                <input
                  type="file"
                  accept=".json"
                  style={{ display: "none" }}
                  disabled={busyAction !== null}
                  onChange={handleBundleImport}
                />
              </label>
            </div>
          </div>
        </div>
      </section>

      <section className="brutalist-card settings-card">
        <div className="settings-card-header">
          <div>
            <h3 className="settings-section-title">
              {t.databaseBackupTitle || "Database Backup"}
            </h3>
            <p className="settings-section-lead">
              {t.databaseBackupDesc ||
                "Create a full SQLite backup for archive, migration, or recovery."}
            </p>
          </div>
        </div>

        <div className="settings-actions">
          <button
            className="brutalist-btn settings-primary-action"
            onClick={handleBackup}
            disabled={busyAction !== null}
          >
            <Save size={18} />
            {isBusy("backup")
              ? t.exporting || "Working..."
              : t.backupDb || "Backup Database"}
          </button>
        </div>
      </section>

      <AnimatePresence>
        {result ? (
          <motion.div
            key="result"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="settings-status success"
          >
            {result}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {error ? (
          <motion.div
            key="error"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="settings-status error"
          >
            {error}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
};

export default ExportCenter;
