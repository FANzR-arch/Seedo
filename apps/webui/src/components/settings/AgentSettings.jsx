import React, { useEffect, useState } from "react";
import { tauriAPI } from "../../tauriAPI";
import { toast, confirmDialog } from "../../utils/toast";

export default function AgentSettings({ t }) {
  const [config, setConfig] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState([]);
  const [exclude, setExclude] = useState("");
  const [retention, setRetention] = useState("180");
  const [worklogDir, setWorklogDir] = useState("");
  const [sync, setSync] = useState(null);
  const apply = (value) => {
    setConfig(value);
    if (value) {
      setExclude(value.agentlog_exclude.join("\n"));
      setRetention(String(value.agentlog_retention_days));
      setWorklogDir(value.agent_worklog_dir);
    }
  };
  useEffect(() => {
    let alive = true;
    tauriAPI.getAgentApiConfig().then((value) => {
      if (alive) {
        apply(value);
        setLoaded(true);
      }
    });
    const refresh = () => {
      tauriAPI.getAgentApiLog().then((value) => {
        if (alive) setLog(value);
      });
      tauriAPI.getAgentWorklogSyncStatus().then((value) => {
        if (alive) setSync(value);
      });
    };
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  const save = async (patch) => {
    setBusy(true);
    const result = await tauriAPI.setAgentApiConfig(patch);
    apply(result || config);
    setBusy(false);
    if (result) {
      toast.success(t.settingsSaved);
      window.dispatchEvent(new Event("agent_config_changed"));
    } else toast.error(t.agentSaveFailed);
  };
  const enableRead = async () => {
    if (
      !config.agent_api_enabled &&
      !(await confirmDialog({
        title: t.agentReadTitle,
        message: t.agentReadConsent,
        confirmText: t.confirm,
        cancelText: t.cancel,
      }))
    )
      return;
    await save({ agent_api_enabled: !config.agent_api_enabled });
  };
  const regenerate = async () => {
    if (
      !(await confirmDialog({
        title: t.agentRegenerate,
        message: t.agentRegenerateConsent,
        danger: true,
        confirmText: t.confirm,
        cancelText: t.cancel,
      }))
    )
      return;
    setBusy(true);
    const result = await tauriAPI.regenerateAgentToken();
    setBusy(false);
    if (result) {
      apply(result);
      toast.success(t.settingsSaved);
    } else toast.error(t.agentSaveFailed);
  };
  const copy = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t.agentCopied);
    } catch {
      toast.error(t.agentSaveFailed);
    }
  };
  const toggle = (label, key, action, disabled = false) => (
    <div className="settings-item settings-item-split">
      <span>{label}</span>
      <label className="toggle-switch">
        <input
          type="checkbox"
          aria-label={label}
          checked={config[key]}
          disabled={busy || disabled}
          onChange={action || (() => save({ [key]: !config[key] }))}
        />
        <span className="slider" />
      </label>
    </div>
  );
  const choice = (label, key, options) => (
    <label className="settings-item agent-field">
      <span>{label}</span>
      <select
        value={config[key]}
        disabled={busy}
        onChange={(e) => save({ [key]: e.target.value })}
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
  if (!loaded) return <p>{t.loading}</p>;
  if (!config)
    return (
      <section className="settings-card" role="status">
        <h3>{t.tabAgent}</h3>
        <p>{t.agentBackendUnavailable}</p>
      </section>
    );
  const install = `node "${config.kit_dir}\\install.mjs" --target all`;
  return (
    <div className="agent-settings">
      <section className="settings-card">
        <h3>{t.agentReadTitle}</h3>
        {toggle(t.agentReadEnable, "agent_api_enabled", enableRead)}
        {choice(t.agentDetail, "agent_api_detail", [
          ["full", t.agentFull],
          ["no_titles", t.agentNoTitles],
        ])}
        {toggle(
          t.agentWriteEnable,
          "agent_api_write",
          null,
          !config.agent_api_enabled,
        )}
      </section>
      <section className="settings-card">
        <h3>{t.agentToken}</h3>
        <p>
          {config.token_exists
            ? `${t.agentTokenReady} ····${config.token_last4}`
            : t.agentTokenMissing}
        </p>
        <div className="agent-actions">
          <button
            disabled={busy || !config.token_exists}
            onClick={async () => {
              if (await tauriAPI.copyAgentToken()) toast.success(t.agentCopied);
              else toast.error(t.agentSaveFailed);
            }}
          >
            {t.agentCopyToken}
          </button>
          <button disabled={busy} onClick={regenerate}>
            {t.agentRegenerate}
          </button>
        </div>
      </section>
      <section className="settings-card">
        <h3>{t.agentRecords}</h3>
        <p>{t.agentRecordsDescription}</p>
        <button
          disabled={busy}
          onClick={async () => {
            if (
              !(await confirmDialog({
                title: t.agentClear,
                message: t.agentClearConsent,
                danger: true,
                confirmText: t.confirm,
                cancelText: t.cancel,
              }))
            )
              return;
            setBusy(true);
            const count = await tauriAPI.clearAgentRecords();
            setBusy(false);
            if (count === null) toast.error(t.agentSaveFailed);
            else {
              toast.success(`${t.agentCleared} ${count}`);
              window.dispatchEvent(new Event("agent_config_changed"));
            }
          }}
        >
          {t.agentClear}
        </button>
        {toggle(t.agentRecordsEnable, "agentlog_enabled")}
        <label className="agent-field">
          {t.agentSourcePath}
          <input
            value={worklogDir}
            disabled={busy}
            onChange={(e) => setWorklogDir(e.target.value)}
            onBlur={() => {
              if (worklogDir !== config.agent_worklog_dir)
                save({ agent_worklog_dir: worklogDir });
            }}
          />
        </label>
        <p>
          {config.sync_script_found ? t.agentScriptFound : t.agentScriptMissing}
        </p>
        {toggle(
          t.agentAutoSync,
          "agentlog_auto_sync",
          null,
          !config.agentlog_enabled,
        )}
        <button
          disabled={
            busy ||
            sync?.running ||
            !config.agentlog_enabled ||
            !config.sync_script_found
          }
          onClick={async () => {
            setBusy(true);
            const result = await tauriAPI.runAgentWorklogSync();
            setBusy(false);
            setSync(result);
            if (result?.exit_code === 0) {
              toast.success(t.agentSyncDone);
              window.dispatchEvent(new Event("agent_config_changed"));
            } else toast.error(t.agentSyncFailed);
          }}
        >
          {sync?.running || busy ? t.agentSyncRunning : t.agentSyncNow}
        </button>
        {sync?.last_sync_at && (
          <p role="status">
            {t.agentLastSync} {new Date(sync.last_sync_at).toLocaleTimeString()}{" "}
            ·{" "}
            {sync.exit_code === 0
              ? `${t.agentAdded} ${sync.summary?.accepted || 0}`
              : t.agentSyncFailed}
          </p>
        )}
        {sync?.error && (
          <p role="status">
            {sync.error === "未找到 Python"
              ? t.agentPythonMissing
              : t.agentSyncFailed}
          </p>
        )}
        {choice(t.agentCapture, "agentlog_capture", [
          ["metadata", t.agentMetadata],
          ["title", t.agentTitleCapture],
        ])}
        <label className="agent-field">
          {t.agentExclude}
          <textarea
            disabled={busy}
            rows={3}
            value={exclude}
            onChange={(e) => setExclude(e.target.value)}
            onBlur={() => {
              const value = exclude
                .split(/\r?\n/)
                .map((s) => s.trim())
                .filter(Boolean);
              if (
                JSON.stringify(value) !==
                JSON.stringify(config.agentlog_exclude)
              )
                save({ agentlog_exclude: value });
            }}
          />
        </label>
        <label className="agent-field">
          {t.agentRetention}
          <input
            type="number"
            min="0"
            max="36500"
            value={retention}
            disabled={busy}
            onChange={(e) => setRetention(e.target.value)}
            onBlur={() => {
              const n = Number(retention);
              if (
                retention !== "" &&
                Number.isInteger(n) &&
                n >= 0 &&
                n <= 36500
              ) {
                if (n !== config.agentlog_retention_days)
                  save({ agentlog_retention_days: n });
              } else setRetention(String(config.agentlog_retention_days));
            }}
          />
        </label>
      </section>
      <section className="settings-card">
        <h3>{t.agentConnect}</h3>
        <button
          disabled={busy}
          onClick={async () => {
            if (!(await tauriAPI.openAgentKitDir()))
              toast.error(t.agentKitUnavailable);
          }}
        >
          {t.agentOpenKit}
        </button>
        <div className="agent-command">
          <code>{install}</code>
          <button onClick={() => copy(install)}>{t.agentCopy}</button>
        </div>
        <p className="agent-path">{config.discovery_file}</p>
        <h4>{t.agentRecentAccess}</h4>
        {log.length === 0 ? (
          <p>{t.agentNoAccess}</p>
        ) : (
          <div className="agent-log">
            <table>
              <thead>
                <tr>
                  <th>{t.agentAccessTime}</th>
                  <th>{t.agentAccessRoute}</th>
                  <th>{t.agentAccessStatus}</th>
                  <th>{t.agentAccessClient}</th>
                </tr>
              </thead>
              <tbody>
                {log.map((entry, i) => (
                  <tr key={`${entry.ts}-${i}`}>
                    <td>{new Date(entry.ts).toLocaleTimeString()}</td>
                    <td>
                      {entry.method} {entry.path}
                      {entry.write && ` (${t.agentWriteLabel})`}
                    </td>
                    <td>{entry.status}</td>
                    <td>{entry.client}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
