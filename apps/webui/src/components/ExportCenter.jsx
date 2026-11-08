import React, { useRef, useState } from "react";
import {
  Calendar,
  Download,
  Lock,
  Save,
  Unlock,
  Upload,
} from "lucide-react";
import { tauriAPI } from "../tauriAPI";
import { toast, confirmDialog } from "../utils/toast";

const downloadText = (content, filename, mimeType) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  // The anchor must be in the document for the download to start reliably
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoking synchronously can cancel the download before it starts
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};

// Local date (not UTC) so a morning export in UTC+8 gets today's date
const localDateStamp = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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
  const fileInputRef = useRef(null);

  const isBusy = (action) => busyAction === action;

  // Feedback goes to a toast so it is visible regardless of scroll position
  const setResult = (message, duration = 6000) =>
    toast.success(message, { duration });
  const setError = (message) => toast.error(message);

  const downloadStartedHint =
    t.downloadStartedHint || "文件已开始下载，请在系统「下载」文件夹中查看。";

  const handleStandardExport = async () => {
    setBusyAction("standard");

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
        `seedo_export_${range}_${localDateStamp()}.json`,
        "application/json;charset=utf-8",
      );
      setResult(downloadStartedHint);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleBundleExport = async () => {
    setBusyAction("bundleExport");

    try {
      const json = await tauriAPI.exportClassificationBundle();
      downloadText(
        json,
        `seedo_classification_bundle_${localDateStamp()}.json`,
        "application/json;charset=utf-8",
      );
      setResult(downloadStartedHint);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleBundleImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const ok = await confirmDialog({
      title: t.importBundle || "Import Bundle",
      message:
        t.importBundleConfirm ||
        "导入会覆盖同名（同 ID）的分类及其规则，确定继续吗？",
      confirmText: t.importBundleAction || "导入",
    });
    if (!ok) {
      event.target.value = "";
      return;
    }

    setBusyAction("bundleImport");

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

    try {
      const path = await tauriAPI.createBackup();
      if (!path) {
        throw new Error(t.backupFailed || "Backup failed");
      }

      setResult(
        `${t.backupSuccess || "Backup created successfully"}${t.pathSuffix || ":"} ${path}`,
        12000,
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
                aria-label={t.timeRange || "Time Range"}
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
                aria-label={t.redactInfo || "Redact Sensitive Info"}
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
              {/* Real button so the import is keyboard-accessible */}
              <button
                type="button"
                className="settings-secondary-upload"
                disabled={busyAction !== null}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={18} />
                {isBusy("bundleImport")
                  ? t.importing || "Importing..."
                  : t.importBundleAction || "Choose JSON File"}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                style={{ display: "none" }}
                tabIndex={-1}
                aria-hidden="true"
                onChange={handleBundleImport}
              />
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
              ? t.backingUp || "Backing up..."
              : t.backupDb || "Backup Database"}
          </button>
        </div>
      </section>

    </div>
  );
};

export default ExportCenter;
