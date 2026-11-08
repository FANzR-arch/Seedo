/*
[INPUT]  ：t (翻译字典), lang (语言代码), categories (自定义分类配置数组)
[OUTPUT] ：历史复盘页面 UI，包含日历视图、时间分布图表、精力雷达图与每日复盘详情
[POS]    ：App.jsx 的 HistoryPage 视图，展示历史数据与 AI 复盘内容
[DECISION]：使用共享组件（DayPickerGrid, CategoryPieChart, CategoryRadarChart）确保与 Dashboard 的视觉一致性；采用左右双栏布局优化信息密度
*/
import React, { useState, useEffect, useCallback } from "react";
import { Share2, Award, Quote, Zap, List, Sprout } from "lucide-react";
import { tauriAPI } from "../tauriAPI";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import DayPickerGrid from "./ui/DayPickerGrid";
import CategoryPieChart from "./ui/CategoryPieChart";
import CategoryRadarChart from "./ui/CategoryRadarChart";
import { UIcolor } from "../UIcolor";
import { focusSeconds } from "../utils/metrics";
import { formatAgentDuration } from "../utils/agentWork";

const toLocalDateStr = (d) => {
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().split("T")[0];
};

function HistoryPage({ t, lang, categories }) {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [monthlyStats, setMonthlyStats] = useState([]);
  const [dailyReview, setDailyReview] = useState(null);
  const [dailyStats, setDailyStats] = useState(null);
  const [dailyAgent, setDailyAgent] = useState(null);
  const [agentRevision, setAgentRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setAgentRevision((revision) => revision + 1);
    window.addEventListener("agent_data_written", refresh);
    return () => window.removeEventListener("agent_data_written", refresh);
  }, []);
  const [isDailyLoading, setIsDailyLoading] = useState(false);
  // Month currently displayed by the calendar (may differ from selectedDate
  // when the user pages with the arrows).
  const [viewMonth, setViewMonth] = useState(() => ({
    year: selectedDate.getFullYear(),
    month: selectedDate.getMonth(),
  }));

  // Fallback: keep the view in sync with the selected date's month+year
  useEffect(() => {
    setViewMonth((prev) =>
      prev.year === selectedDate.getFullYear() &&
      prev.month === selectedDate.getMonth()
        ? prev
        : { year: selectedDate.getFullYear(), month: selectedDate.getMonth() },
    );
  }, [selectedDate]);

  const handleViewChange = useCallback((year, month) => {
    setViewMonth((prev) =>
      prev.year === year && prev.month === month ? prev : { year, month },
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fetchMonthly = async () => {
      const stats = await tauriAPI.getMonthlyReviewStats(
        viewMonth.year,
        viewMonth.month + 1,
      );
      if (!cancelled) setMonthlyStats(stats || []);
    };
    fetchMonthly();
    return () => {
      cancelled = true;
    };
  }, [viewMonth.year, viewMonth.month, agentRevision]);

  useEffect(() => {
    let cancelled = false;
    const fetchDaily = async () => {
      setIsDailyLoading(true);
      const dateStr = toLocalDateStr(selectedDate);
      try {
        const [review, stats, agent] = await Promise.all([
          tauriAPI.getDailyReviewComposite(dateStr),
          tauriAPI.getStatsByDate(dateStr),
          tauriAPI.getAgentSummary(dateStr),
        ]);
        if (cancelled) return;
        setDailyReview(review);
        setDailyStats(stats);
        setDailyAgent(agent);
      } finally {
        if (!cancelled) setIsDailyLoading(false);
      }
    };
    fetchDaily();
    return () => {
      cancelled = true;
    };
  }, [selectedDate, agentRevision]);

  const hasDailyData = Number(dailyStats?.total) > 0;

  const getDayStatsForView = (year, month, day) => {
    if (!day) return null;
    const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return monthlyStats.find((s) => s.date === dateStr);
  };

  return (
    <div className="history-view-wrapper">
      <div className="history-panels-flex">
        {/* Left Column: Calendar + Pie Chart */}
        <aside className="calendar-column">
          <div className="brutalist-card calendar-side-card">
            <DayPickerGrid
              t={t}
              date={selectedDate}
              setDate={setSelectedDate}
              onViewChange={handleViewChange}
              renderDay={({
                day,
                viewYear,
                viewMonth,
                isSelected,
                isCurrentMonth,
                dateObj,
              }) => {
                // For current month, we use the view params. For padding days, we use the dateObj if needed,
                // but our stats matching logic relies on 'monthlyStats' which is fetched for the CURRENT view month.
                // So we effectively only show stats for the current month's days to avoid mismatch.
                const stats = isCurrentMonth
                  ? getDayStatsForView(viewYear, viewMonth, day)
                  : null;

                return (
                  <div
                    className={`custom-day-cell ${isSelected ? "selected" : ""} ${!isCurrentMonth ? "off-month" : ""}`}
                  >
                    <span className="day-num">{day}</span>
                    {isCurrentMonth && (
                      <div className="indicators">
                        {stats?.has_summary ? (
                          <Sprout
                            size={14}
                            color={UIcolor.基础色.纯黑}
                            fill="var(--color-mint)"
                            strokeWidth={2.5}
                          />
                        ) : stats?.has_activity ? (
                          <div className="dot activity"></div>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              }}
            />
            <div className="calendar-status-legend">
              <div className="legend-bit">
                <div className="dot activity"></div>{" "}
                {t.activityData || "Activity"}
              </div>
              <div className="legend-bit">
                <Sprout
                  size={14}
                  color={UIcolor.基础色.纯黑}
                  fill="var(--color-mint)"
                  strokeWidth={2.5}
                />{" "}
                {t.review || "Review"}
              </div>
            </div>
          </div>

          <div className="brutalist-card radar-side-card">
            <h3 className="side-title">{t.energyRadar}</h3>
            <div className="radar-wrap">
              {hasDailyData ? (
                <CategoryRadarChart
                  stats={dailyStats}
                  categories={categories}
                  t={t}
                />
              ) : (
                <div className="null-state-centered">
                  {t.noData || "No Data"}
                </div>
              )}
            </div>
          </div>

          <div className="brutalist-card pie-side-card">
            <h3 className="side-title">{t.timeDist}</h3>
            <div className="pie-wrap">
              {hasDailyData ? (
                <CategoryPieChart
                  stats={dailyStats}
                  categories={categories}
                  t={t}
                  lang={lang}
                />
              ) : (
                <div className="null-state-centered">
                  {t.noData || "No Data"}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Right Column: Daily Details */}
        <main className="details-column">
          <div
            className="brutalist-card details-view-outer custom-scrollbar"
            aria-busy={isDailyLoading}
            style={{
              opacity: isDailyLoading ? 0.6 : 1,
              transition: "opacity 0.15s ease-out",
            }}
          >
            <header className="details-header-top">
              <div className="date-hero">
                <span className="date-day-num">
                  {String(selectedDate.getDate()).padStart(2, "0")}
                </span>
                <div className="date-label-stack">
                  <span className="day-name">
                    {selectedDate.toLocaleDateString(
                      lang === "zh" ? "zh-CN" : "en-US",
                      { weekday: "long" },
                    )}
                  </span>
                  <span className="full-month-year">
                    {selectedDate.toLocaleDateString(
                      lang === "zh" ? "zh-CN" : "en-US",
                      { year: "numeric", month: "long" },
                    )}
                  </span>
                </div>
              </div>
              {/* Not implemented yet: shown as visibly unavailable instead of
                  a primary action that dead-ends in a "coming soon" toast. */}
              <button
                type="button"
                className="brutalist-btn share-action-btn"
                disabled
                aria-disabled="true"
                title={t.featureComingSoon || "功能开发中，敬请期待 🌱"}
                style={{ opacity: 0.55, cursor: "not-allowed" }}
              >
                <Share2 size={16} /> <span>{t.shareImage}</span>
                <span
                  style={{
                    marginLeft: 6,
                    fontSize: "0.65rem",
                    fontWeight: 800,
                    padding: "1px 5px",
                    border: "1px solid currentColor",
                  }}
                >
                  {t.comingSoonBadge || "即将推出"}
                </span>
              </button>
            </header>

            <div className="quick-stats-row">
              <div className="quick-stat-item">
                <label>
                  <Zap size={14} /> {t.totalFocus}
                </label>
                <var>
                  {Math.round(focusSeconds(dailyStats) / 60)}{" "}
                  <i>{t.minUnit || "min"}</i>
                </var>
              </div>
              <div className="quick-stat-item highlight-box">
                <label>
                  <Award size={14} /> {t.focusScore}
                </label>
                <var>{dailyReview?.summary?.score ?? "-"}</var>
              </div>
            </div>

            {dailyAgent?.agent_busy_sec > 0 && <p>{t.agentRecords} {formatAgentDuration(dailyAgent.agent_busy_sec)}</p>}
            <div className="details-body-scroll">
              <section className="info-section">
                <h3 className="info-title">
                  <Quote size={18} /> {t.intention}
                </h3>
                <div className="intent-box-content">
                  {dailyReview?.plan?.content || (
                    <p className="null-state">{t.noDataDay}</p>
                  )}
                </div>
              </section>

              <section className="info-section">
                <h3 className="info-title">
                  <List size={18} /> {t.review}
                </h3>
                <div className="ai-review-box">
                  {dailyReview?.summary?.content ? (
                    <div className="markdown-content">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {dailyReview.summary.content}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <div className="empty-placeholder-v2">{t.noReview}</div>
                  )}
                </div>
              </section>
            </div>
          </div>
        </main>
      </div>

      <style>{`
                .history-view-wrapper { height: 100%; width: 100%; padding: 12px; box-sizing: border-box; overflow: hidden; }
                .history-panels-flex { display: flex; gap: 16px; height: 100%; align-items: stretch; }
                .calendar-column { width: 340px; flex-shrink: 0; display: flex; flex-direction: column; gap: 16px; height: 100%; overflow-y: auto; padding: 0 12px 24px 0; }
                .calendar-column::-webkit-scrollbar { width: 4px; }
                .calendar-column::-webkit-scrollbar-thumb { background: var(--gray-7); border-radius: 2px; }

                .details-column { flex: 1; height: 100%; min-width: 0; }
                
                .calendar-side-card { padding: 16px; flex-shrink: 0; }
                .radar-side-card { padding: 16px 20px; height: 300px; flex-shrink: 0; display: flex; flex-direction: column; }
                .radar-wrap { flex: 1; min-height: 200px; position: relative; }
                .pie-side-card { padding: 16px 20px; height: 320px; flex-shrink: 0; display: flex; flex-direction: column; }
                .pie-wrap { flex: 1; min-height: 240px; position: relative; }
                
                .details-view-outer { height: 100%; padding: 32px; display: flex; flex-direction: column; overflow-y: auto; }

                .side-title { font-size: 0.9rem; font-weight: 900; margin-bottom: 8px; border-left: 4px solid var(--color-mint); padding-left: 8px; }

                /* Custom Day Cell for DayPickerGrid */
                .custom-day-cell {
                    min-height: 54px;
                    width: 100%;
                    border: 1.5px solid ${UIcolor.基础色.纯黑}; /* Narrower border */
                    background: var(--bg-tertiary);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: flex-start;
                    padding-top: 6px;
                    cursor: pointer;
                    position: relative;
                    overflow: hidden;
                    transition: background-color 0.1s, border-color 0.1s, transform 0.1s;
                }
                .custom-day-cell:hover { background: var(--bg-secondary); }
                .custom-day-cell.selected { background: var(--accent-primary); }
                
                /* Off-month styling */
                .custom-day-cell.off-month {
                    border: 1px solid transparent;
                    background: transparent;
                    color: var(--text-dim);
                    opacity: 0.5;
                }
                .custom-day-cell.off-month:hover { 
                    background: var(--hover-bg); 
                    border-color: var(--border-soft);
                }

                .day-num { font-size: 0.85rem; font-weight: 800; border-bottom: 1px solid var(--divider); width: 100%; text-align: center; padding-bottom: 2px; }
                .indicators { 
                    display: flex; 
                    flex-direction: column;
                    align-items: center;
                    gap: 3px; 
                    margin-top: 4px;
                    width: 100%;
                }
                .dot { width: 6px; height: 6px; border-radius: 50%; }
                .dot.activity { background: var(--color-mint); border: 1px solid ${UIcolor.基础色.纯黑}; }

                .calendar-status-legend {
                    margin-top: 12px; display: flex; gap: 12px; padding-top: 12px; border-top: 1px solid var(--gray-7);
                }
                .legend-bit { display: flex; align-items: center; gap: 4px; font-size: 0.7rem; font-weight: 800; opacity: 0.8; }

                /* Details Specifics */
                .details-header-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px; flex-shrink: 0; }
                .date-hero { display: flex; align-items: center; gap: 16px; }
                .date-day-num { font-size: 4rem; font-weight: 900; line-height: 1; }
                .date-label-stack { display: flex; flex-direction: column; }
                .day-name { font-size: 1.25rem; font-weight: 800; }
                .full-month-year { font-size: 0.85rem; color: var(--text-dim); font-weight: 700; }
                .share-action-btn { display: flex; align-items: center; gap: 8px; padding: 10px 16px; font-size: 0.85rem; }

                .quick-stats-row { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 32px; flex-shrink: 0; }
                .quick-stat-item { padding: 16px; border: 2px solid var(--border-color); box-shadow: 4px 4px 0 var(--border-color); background: var(--bg-primary); }
                .quick-stat-item.highlight-box { background: var(--bg-secondary); }
                .quick-stat-item label { display: flex; align-items: center; gap: 6px; font-size: 0.7rem; font-weight: 800; text-transform: uppercase; color: var(--text-dim); margin-bottom: 8px; }
                .quick-stat-item var { font-style: normal; font-size: 2rem; font-weight: 900; }
                .quick-stat-item var i { font-style: normal; font-size: 0.9rem; margin-left: 2px; color: var(--text-dim); }

                .info-section { margin-bottom: 40px; }
                .info-title { display: flex; align-items: center; gap: 8px; font-size: 1rem; font-weight: 900; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.05em; }
                .intent-box-content { padding: 20px; background: var(--bg-secondary); border: 2px solid var(--border-color); font-weight: 700; line-height: 1.6; }
                .ai-review-box { padding: 28px; background: var(--bg-secondary); border: 2px solid var(--border-color); box-shadow: 4px 4px 0 rgba(0,0,0,0.05); }
                .null-state { color: var(--text-dim); font-style: italic; font-weight: 400; }
                .empty-placeholder-v2 { padding: 48px; text-align: center; color: var(--text-dim); font-style: italic; font-weight: 800; background: var(--bg-primary); border: 2px dashed var(--gray-4); }
                .null-state-centered { text-align: center; color: var(--text-dim); font-style: italic; padding: 60px 0; }
            `}</style>
    </div>
  );
}

export default HistoryPage;
