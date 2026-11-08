/*
[INPUT]  ：stats (full dataset), sortedStats (processed), processedStats, COLORS, categories, t, showTotalTime, setShowTotalTime, handleContextMenu
[OUTPUT] ：三个核心数据卡片展示区
[POS]    ：Dashboard 子组件
[DECISION]：集中展示核心 KPI，支持总时长/专注时长切换。
*/
import React from "react";
import { Clock, Hourglass, Activity, LayoutGrid } from "lucide-react";
import AppIcon from "../ui/AppIcon";
import { focusSeconds } from "../../utils/metrics";

const formatDurationTooltip = (minutes) => {
  if (!minutes) return "0m";
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
};

const StatsCards = ({
  stats,
  sortedStats,
  processedStats,
  COLORS,
  categories,
  t,
  showTotalTime,
  setShowTotalTime,
  handleContextMenu,
}) => {
  // Helper to get category NAME from ID
  const getCategoryName = (catId) => {
    if (!catId || catId === "Unclassified")
      return t.unclassified || "Unclassified";
    const cat = categories?.find((c) => c.id === catId);
    return cat?.name || catId;
  };

  // [FIX] 忽略离线活动（如休息），寻找第一个非 Offline 的活动作为最长专注。
  // Computed once so the card and its context menu always target the same item.
  const topApp =
    sortedStats && sortedStats.length > 0
      ? sortedStats.find((s) => s.category !== "Offline") || sortedStats[0]
      : null;

  return (
    <div
      className="dashboard-layout"
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr 1.2fr",
        gap: "20px",
      }}
    >
      {/* 卡片 1: 专注时间 / 总活跃时间 切换 */}
      <div
        className="stat-card"
        role="button"
        tabIndex={0}
        aria-pressed={showTotalTime}
        onClick={() => setShowTotalTime((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setShowTotalTime((prev) => !prev);
          }
        }}
        style={{
          position: "relative",
          overflow: "hidden",
          padding: "0 20px",
          height: "120px",
          display: "flex",
          alignItems: "center",
          cursor: "pointer",
        }}
      >
        <Clock
          size={100}
          style={{
            position: "absolute",
            right: "40px",
            bottom: "-20px",
            opacity: 0.1,
            strokeWidth: 1,
          }}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            width: "100%",
            position: "relative",
            zIndex: 1,
          }}
        >
          <div
            style={{
              width: "48px",
              height: "48px",
              background: "var(--text-main)",
              border: "2px solid var(--border-color)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              marginRight: "20px",
            }}
          >
            {showTotalTime ? (
              <Hourglass size={24} color="var(--bg-primary)" />
            ) : (
              <Clock size={24} color="var(--bg-primary)" />
            )}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignSelf: "flex-end",
              paddingBottom: "4px",
            }}
          >
            <div
              style={{
                fontSize: "0.75rem",
                fontWeight: 800,
                marginBottom: "4px",
                opacity: 0.7,
              }}
            >
              {showTotalTime ? t.totalTime : t.totalFocus}
            </div>
            <div
              style={{
                fontSize: "2.4rem",
                fontWeight: 900,
                fontFamily: "var(--font-heading)",
                lineHeight: 0.9,
              }}
            >
              {(() => {
                const val = showTotalTime
                  ? stats.total_run_time || stats.total
                  : focusSeconds(stats);
                return (
                  <>
                    {Math.floor(val / 3600)}
                    <span style={{ fontSize: "1rem" }}>h</span>{" "}
                    {Math.floor((val % 3600) / 60)}
                    <span style={{ fontSize: "1rem" }}>m</span>
                  </>
                );
              })()}
            </div>
          </div>

          <div
            style={{
              marginLeft: "auto",
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: "6px",
            }}
          >
            {(() => {
              const totalRun = stats.total_run_time || stats.total || 1;
              const focus = focusSeconds(stats);
              const percentage = Math.min(100, Math.round((focus / totalRun) * 100));
              return (
                <div
                  className="trend-badge"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                    padding: "4px 8px",
                    border: `2px solid var(--border-color)`,
                    background: "var(--bg-secondary)",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                  }}
                >
                  <Activity size={12} strokeWidth={3} />
                  {percentage}%
                </div>
              );
            })()}

            {!showTotalTime && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  opacity: 0.6,
                  marginTop: "2px",
                }}
              >
                <Hourglass size={12} strokeWidth={2} />
                <span
                  style={{
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    fontFamily: "var(--font-heading)",
                  }}
                >
                  {(() => {
                    const val = stats.total_run_time || stats.total || 0;
                    const h = Math.floor(val / 3600);
                    const m = Math.floor((val % 3600) / 60);
                    return `${h}h ${m}m`;
                  })()}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 卡片 2: 应用/网页 追踪数 */}
      <div
        className="stat-card"
        style={{
          position: "relative",
          overflow: "hidden",
          padding: "0 20px",
          height: "120px",
          display: "flex",
          alignItems: "center",
        }}
      >
        <LayoutGrid
          size={100}
          style={{
            position: "absolute",
            right: "40px",
            bottom: "-20px",
            opacity: 0.1,
            strokeWidth: 1,
          }}
        />
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
            position: "relative",
            zIndex: 1,
          }}
        >
          <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
            <div
              style={{
                width: "48px",
                height: "48px",
                background: "var(--text-main)",
                border: "2px solid var(--border-color)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <LayoutGrid size={24} color="var(--bg-primary)" />
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div
                style={{
                  fontSize: "0.75rem",
                  fontWeight: 800,
                  marginBottom: "4px",
                  opacity: 0.7,
                }}
              >
                {t.processStats}
              </div>
              <div
                style={{ display: "flex", gap: "16px", alignItems: "baseline" }}
              >
                <div>
                  <span
                    style={{
                      fontSize: "2.2rem",
                      fontWeight: 900,
                      lineHeight: 1,
                    }}
                  >
                    {processedStats.appCount}
                  </span>
                  <span
                    style={{
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      marginLeft: "4px",
                      opacity: 0.6,
                    }}
                  >
                    {t.appUnit}
                  </span>
                </div>
                <div
                  style={{
                    width: "2px",
                    height: "24px",
                    background: "var(--text-main)",
                    opacity: 0.2,
                  }}
                ></div>
                <div>
                  <span
                    style={{
                      fontSize: "2.2rem",
                      fontWeight: 900,
                      lineHeight: 1,
                    }}
                  >
                    {processedStats.webCount}
                  </span>
                  <span
                    style={{
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      marginLeft: "4px",
                      opacity: 0.6,
                    }}
                  >
                    {t.webUnit}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 卡片 3: 最多专注 (Top Activity) */}
      <div
        className="stat-card"
        style={{
          position: "relative",
          overflow: "hidden",
          padding: "0 20px",
          height: "120px",
          display: "flex",
          alignItems: "center",
          cursor:
            topApp && topApp.category !== "Offline"
              ? "context-menu"
              : "default",
        }}
        onContextMenu={(e) => {
          if (topApp) {
            handleContextMenu(e, topApp.process_name, topApp);
          } else {
            e.preventDefault();
          }
        }}
      >
        {topApp ? (
          (() => {
            const percentage =
              stats.total > 0
                ? Math.round((topApp.total_duration / stats.total) * 100)
                : 0;
            return (
              <>
                <Hourglass
                  size={100}
                  style={{
                    position: "absolute",
                    right: "40px",
                    bottom: "-20px",
                    opacity: 0.1,
                    strokeWidth: 1,
                  }}
                />
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    width: "100%",
                    position: "relative",
                    zIndex: 1,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      gap: "16px",
                      alignItems: "center",
                      maxWidth: "65%",
                    }}
                  >
                    <AppIcon
                      processName={topApp.process_name}
                      path={topApp.path}
                      category={topApp.category}
                      colors={COLORS}
                      categories={categories}
                      size={48}
                    />
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        minWidth: 0,
                      }}
                    >
                      <div
                        style={{
                          fontSize: "0.75rem",
                          fontWeight: 800,
                          marginBottom: "2px",
                          opacity: 0.7,
                        }}
                      >
                        {t.topActivity}
                      </div>
                      <div
                        style={{
                          fontSize: "1.4rem",
                          fontWeight: 900,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          paddingBottom: "4px",
                        }}
                        title={topApp.process_name}
                      >
                        {topApp.process_name}
                      </div>
                    </div>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-end",
                      gap: "8px",
                    }}
                  >
                    <div
                      className="trend-badge"
                      style={{
                        padding: "4px 8px",
                        border: `2px solid var(--border-color)`,
                        background: "var(--bg-secondary)",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                      }}
                    >
                      {percentage}%
                    </div>
                    <div style={{ display: "flex", gap: "4px" }}>
                      <span
                        style={{
                          fontSize: "0.65rem",
                          fontWeight: 800,
                          background:
                            COLORS[topApp.category] || "var(--gray-8)",
                          padding: "2px 6px",
                          border: `1px solid var(--border-color)`,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {getCategoryName(topApp.category)}
                      </span>
                      <span
                        style={{
                          fontSize: "0.65rem",
                          fontWeight: 800,
                          padding: "2px 6px",
                          border: `1px solid var(--border-color)`,
                          background: "var(--bg-secondary)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {formatDurationTooltip(
                          Math.floor(topApp.total_duration / 60),
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            );
          })()
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "100%",
              height: "100%",
              opacity: 0.5,
            }}
          >
            {t.noData}
          </div>
        )}
      </div>
    </div>
  );
};

export default StatsCards;
