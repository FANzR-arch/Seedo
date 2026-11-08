import React, { useState } from "react";
import { Bot, Circle } from "lucide-react";
import Modal from "../ui/Modal";
import { tauriAPI } from "../../tauriAPI";
import { toast } from "../../utils/toast";
import { formatAgentDuration } from "../../utils/agentWork";
import "./AgentWorkCard.css";

const agentName = (agent) =>
  ({ "claude-code": "Claude Code", codex: "Codex", grok: "Grok" })[agent] ||
  agent;
export default function AgentWorkCard({
  data,
  timeRange,
  t,
  onRefresh,
  onConnect,
}) {
  const [open, setOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const summary = data?.summary;
  const sessions = summary?.sessions || [];
  if (!data?.enabled && sessions.length === 0) return null;
  const projects = Object.entries(summary?.by_project || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const sync = async () => {
    setSyncing(true);
    const result = await tauriAPI.runAgentWorklogSync();
    setSyncing(false);
    if (result?.exit_code === 0) {
      toast.success(t.agentSyncDone);
      onRefresh?.();
    } else toast.error(t.agentSyncFailed);
  };
  return (
    <>
      <section className="agent-work-card">
        <div className="agent-work-heading">
          <span>
            <Bot size={20} /> {t.agentRecords}
          </span>
          {sessions.some((s) => s.running) && (
            <span className="agent-running">
              <Circle size={8} fill="currentColor" /> {t.agentWorking}
            </span>
          )}
        </div>
        <button
          className="agent-work-open"
          onClick={() => setOpen(true)}
          aria-label={t.agentSessionList}
        >
          <strong>{formatAgentDuration(summary?.agent_busy_sec)}</strong>
          <span>
            {sessions.length} {t.agentSessionUnit}
          </span>
        </button>
        {summary?.while_away_sec > 0 && (
          <p>
            {t.agentWhileAway} {formatAgentDuration(summary.while_away_sec)}
          </p>
        )}
        {sessions.length === 0 ? (
          <p>
            {t.agentEmpty}{" "}
            <button onClick={onConnect}>{t.agentHowConnect}</button>
          </p>
        ) : (
          <>
            <div className="agent-projects">
              {projects.map(([name, seconds]) => (
                <div key={name}>
                  <span>{name || t.agentUnknownProject}</span>
                  <div className="agent-project-bar">
                    <i
                      style={{
                        width: `${Math.min(100, (seconds / Math.max(1, summary.agent_busy_sec)) * 100)}%`,
                      }}
                    />
                  </div>
                  <span>{formatAgentDuration(seconds)}</span>
                </div>
              ))}
            </div>
            <div className="agent-badges">
              {Object.entries(summary.by_agent || {}).map(([name, sec]) => (
                <span key={name}>
                  {agentName(name)} · {formatAgentDuration(sec)}
                </span>
              ))}
            </div>
          </>
        )}
      </section>
      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title={t.agentSessionList}
        closeLabel={t.close}
        style={{ width: "min(860px, 94vw)" }}
      >
        <div className="agent-session-list">
          {timeRange === "day"
            ? sessions.map((session) => (
                <article key={session.id}>
                  <Bot size={18} />
                  <div>
                    <b>
                      {agentName(session.agent)} ·{" "}
                      {session.project || t.agentUnknownProject}
                    </b>
                    {session.title && <p>{session.title}</p>}
                    <small>
                      {new Date(
                        Math.max(session.started_at, data.startMs),
                      ).toLocaleTimeString()}{" "}
                      –{" "}
                      {session.running
                        ? t.agentWorking
                        : new Date(
                            Math.min(
                              session.ended_at || session.last_event_at,
                              data.endMs,
                            ),
                          ).toLocaleTimeString()}{" "}
                      · {session.prompt_count} {t.agentPromptUnit}
                    </small>
                  </div>
                  <span>
                    {session.has_timing
                      ? formatAgentDuration(session.work_sec)
                      : t.agentNoTiming}
                  </span>
                </article>
              ))
            : projects.map(([name, sec]) => (
                <article key={name}>
                  <b>{name || t.agentUnknownProject}</b>
                  <span>{formatAgentDuration(sec)}</span>
                </article>
              ))}
          {sessions.length === 0 && <p>{t.agentEmpty}</p>}
          <footer>
            <span>
              {t.agentDataSource}
              {data.sync?.last_sync_at &&
                ` · ${t.agentLastSync} ${new Date(data.sync.last_sync_at).toLocaleTimeString()}`}
            </span>
            <button disabled={syncing || data.sync?.running} onClick={sync}>
              {syncing ? t.agentSyncRunning : t.agentSyncNow}
            </button>
          </footer>
        </div>
      </Modal>
    </>
  );
}

export function AgentTrack({ data, t }) {
  if (!data?.summary?.intervals?.length) return null;
  const span = data.endMs - data.startMs;
  return (
    <div className="agent-track" aria-label={t.agentTimeline}>
      <span>Agent</span>
      <div>
        {data.summary.intervals.map(([start, end], i) => {
          const names = [
            ...new Set(
              (data.summary.sessions || [])
                .filter((s) =>
                  (s.intervals || []).some(([a, b]) => a < end && b > start),
                )
                .map((s) => s.project || t.agentUnknownProject),
            ),
          ].join(", ");
          return (
            <i
              key={i}
              tabIndex={0}
              role="img"
              aria-label={`${names} · ${formatAgentDuration((end - start) / 1000)}`}
              title={`${names} · ${formatAgentDuration((end - start) / 1000)}`}
              style={{
                left: `${((start - data.startMs) / span) * 100}%`,
                width: `${((end - start) / span) * 100}%`,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
