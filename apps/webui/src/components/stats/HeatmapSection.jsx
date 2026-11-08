/*
[INPUT]  ：heatmapMode, statsDate, t, lang, UIcolor
[OUTPUT] ：热力图展示区域（支持日、周、月、年切换）
[POS]    ：Statistics 子组件
[DECISION]：将复杂的热力图渲染逻辑从主页面剥离，自管理热力图相关的数据抓取逻辑。
*/
import React, { useState, useEffect, useMemo } from "react";

const HOURLY_META_KEYS = new Set([
  "hour",
  "label",
  "total",
  "bucket_key",
  "bucket_start_ts",
  "bucket_end_ts",
  "bucket_capacity_sec",
  "bucketCapacitySec",
  "bucketTotalSec",
  "bucketOccupancyRatio",
  "rawValues",
]);

const getHourIndex = (bucket, fallbackIndex) => {
  if (Number.isInteger(bucket?.hour)) return bucket.hour;

  const label = typeof bucket?.label === "string" ? bucket.label : "";
  const labelMatch = label.match(/^(\d{1,2}):00$/);
  if (labelMatch) return Number(labelMatch[1]);

  const bucketStartTs = Number(bucket?.bucket_start_ts);
  if (Number.isFinite(bucketStartTs) && bucketStartTs > 0) {
    return new Date(bucketStartTs).getHours();
  }

  return fallbackIndex;
};

const getHourTotal = (bucket) => {
  const explicitTotal = Number(bucket?.total);
  if (Number.isFinite(explicitTotal) && explicitTotal >= 0) {
    return explicitTotal;
  }

  return Object.keys(bucket || {}).reduce((sum, key) => {
    if (HOURLY_META_KEYS.has(key)) return sum;
    return typeof bucket[key] === "number" ? sum + bucket[key] : sum;
  }, 0);
};

// Level 0..3 → background colour; text colour picked per level so numbers
// stay readable on both light and dark themes.
const getLevel = (seconds, max) => {
  if (!seconds || !max) return 0;
  const ratio = seconds / max;
  if (ratio < 0.2) return 1;
  if (ratio < 0.5) return 2;
  return 3;
};
const levelTextColor = (level) =>
  level >= 2 ? "var(--text-on-accent)" : "var(--text-main)";

// Parse "YYYY-MM-DD" as a *local* date (new Date("YYYY-MM-DD") is UTC)
const parseLocalDate = (str) => {
  const [y, m, d] = String(str).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

const toLocalDateStr = (d) => {
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().split("T")[0];
};

const HeatmapSection = ({
  heatmapMode,
  statsDate,
  t,
  lang,
  UIcolor,
  refreshToken,
}) => {
  const [heatmapData, setHeatmapData] = useState({});
  const [dayData, setDayData] = useState([]);
  const [weekData, setWeekData] = useState([]);
  const [maxVal, setMaxVal] = useState(0);

  const LEVEL_BG = [
    UIcolor.基础色.纸张底3,
    UIcolor.基础色.绿.弱化,
    UIcolor.基础色.绿.高亮,
    UIcolor.基础色.绿.主,
  ];

  // --- Helpers ---
  const getColorLevel = (seconds, max = maxVal) =>
    LEVEL_BG[getLevel(seconds, max)];

  const statsDateKey = statsDate ? toLocalDateStr(statsDate) : "";

  // --- Data Fetching ---
  // `refreshToken` changes when App's polled stats change, so today's cells
  // stay live like the rest of the page. Each effect drops stale responses.
  useEffect(() => {
    let cancelled = false;
    const fetchHeatmap = async () => {
      const { tauriAPI } = await import("../../tauriAPI");
      const yearToFetch = statsDate
        ? statsDate.getFullYear()
        : new Date().getFullYear();
      try {
        const data = await tauriAPI.getHeatmapData(yearToFetch);
        if (cancelled) return;
        setHeatmapData(data || {});
        const vals = Object.values(data || {});
        setMaxVal(vals.length ? Math.max(...vals) : 0);
      } catch (e) {
        console.error("Heatmap fetch error:", e);
      }
    };
    fetchHeatmap();
    return () => {
      cancelled = true;
    };
  }, [statsDate ? statsDate.getFullYear() : null, refreshToken]);

  useEffect(() => {
    let cancelled = false;
    if (heatmapMode === "day") {
      const fetchDay = async () => {
        const { tauriAPI } = await import("../../tauriAPI");
        const targetDate = statsDate
          ? toLocalDateStr(statsDate)
          : toLocalDateStr(new Date());
        const res = await tauriAPI.getStatsByDate(targetDate);
        const hours = new Array(24).fill(0);
        if (res && res.hourly) {
          res.hourly.forEach((h, index) => {
            const hour = getHourIndex(h, index);
            if (hour >= 0 && hour < 24) {
              hours[hour] = getHourTotal(h);
            }
          });
        }
        if (!cancelled) setDayData(hours);
      };
      fetchDay();
    }
    return () => {
      cancelled = true;
    };
  }, [heatmapMode, statsDateKey, refreshToken]);

  useEffect(() => {
    let cancelled = false;
    if (heatmapMode === "week") {
      const fetchWeek = async () => {
        const { tauriAPI } = await import("../../tauriAPI");
        const curr = new Date(statsDate || new Date());
        const day = curr.getDay() || 7;
        const start = new Date(curr);
        start.setDate(curr.getDate() - day + 1);

        const days = [];
        for (let i = 0; i < 7; i++) {
          const d = new Date(start);
          d.setDate(start.getDate() + i);
          days.push(toLocalDateStr(d));
        }

        const results = await Promise.all(
          days.map(async (dateStr) => {
            const res = await tauriAPI.getStatsByDate(dateStr);
            const periods = [0, 0, 0];
            if (res && res.hourly) {
              res.hourly.forEach((h, index) => {
                const hour = getHourIndex(h, index);
                const hourTotal = getHourTotal(h);
                if (hour < 8) periods[0] += hourTotal;
                else if (hour < 16) periods[1] += hourTotal;
                else periods[2] += hourTotal;
              });
            }
            return { date: dateStr, periods };
          }),
        );
        if (!cancelled) setWeekData(results);
      };
      fetchWeek();
    }
    return () => {
      cancelled = true;
    };
  }, [heatmapMode, statsDateKey, refreshToken]);

  // --- Renderers ---
  const renderDayHeatmap = () => {
    const localMax = Math.max(...dayData, 1);

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(12, 1fr)",
            gap: "6px",
            width: "100%",
            height: "160px",
          }}
        >
          {dayData.map((val, h) => {
            const level = getLevel(val, localMax);
            return (
              <div
                key={h}
                title={`${h}:00 : ${(val / 60).toFixed(0)}m`}
                style={{
                  background: val > 0 ? LEVEL_BG[level] : "var(--bg-tertiary)",
                  border: "1px solid var(--border-color)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "0.9rem",
                  color: val > 0 ? levelTextColor(level) : "var(--text-dim)",
                  fontWeight: 700,
                  cursor: "default",
                }}
              >
                <span>{h}</span>
              </div>
            );
          })}
        </div>
        <div
          style={{
            marginTop: "10px",
            fontSize: "0.8rem",
            fontWeight: 600,
            color: "var(--text-dim)",
          }}
        >
          {t.day || "Day"} (24h)
        </div>
      </div>
    );
  };

  const renderWeekHeatmap = () => {
    if (!weekData.length) return null;
    const periodsLabels = ["0-8h", "8-16h", "16-24h"];
    // Scale against this week's 8h periods, not the year's best *day*
    const weekMax = Math.max(1, ...weekData.flatMap((d) => d.periods));
    const dayLabels = weekData.map((d) => {
      const dObj = parseLocalDate(d.date);
      return dObj.toLocaleDateString(lang === "zh" ? "zh-CN" : "en-US", {
        weekday: "short",
      });
    });

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 20px",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            height: "180px",
            paddingRight: "12px",
            paddingBottom: "24px",
          }}
        >
          {periodsLabels.map((p) => (
            <span
              key={p}
              style={{
                fontSize: "0.75rem",
                fontWeight: 600,
                color: "var(--text-dim)",
                textAlign: "right",
                display: "flex",
                alignItems: "center",
                flex: 1,
              }}
            >
              {p}
            </span>
          ))}
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, 1fr)",
            gap: "6px",
            flex: 1,
            height: "210px",
          }}
        >
          {[0, 1, 2].map((periodIdx) =>
            weekData.map((day, dIdx) => {
              const val = day.periods[periodIdx];
              return (
                <div
                  key={`${periodIdx}-${dIdx}`}
                  title={`${day.date} (${periodsLabels[periodIdx]}): ${(val / 60).toFixed(0)}m`}
                  style={{
                    background: getColorLevel(val, weekMax),
                    border: `1px solid var(--border-color)`,
                    gridRow: periodIdx + 1,
                    gridColumn: dIdx + 1,
                  }}
                ></div>
              );
            }),
          )}
          {weekData.map((_, dIdx) => (
            <div
              key={`label-${dIdx}`}
              style={{
                gridRow: 4,
                textAlign: "center",
                fontSize: "0.75rem",
                fontWeight: 700,
                paddingTop: "4px",
              }}
            >
              {dayLabels[dIdx]}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderMonthHeatmap = () => {
    const now = new Date();
    const year = statsDate ? statsDate.getFullYear() : now.getFullYear();
    const month = statsDate ? statsDate.getMonth() : now.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // Monday-first, matching the week view and backend week boundaries
    const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
    const weekdayHeaders = [
      t.mon || "Mon",
      t.tue || "Tue",
      t.wed || "Wed",
      t.thu || "Thu",
      t.fri || "Fri",
      t.sat || "Sat",
      t.sun || "Sun",
    ];

    const grid = [];
    for (let i = 0; i < firstDay; i++) grid.push(null);
    for (let i = 1; i <= daysInMonth; i++) grid.push(new Date(year, month, i));

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, 1fr)",
            gap: "6px",
            width: "100%",
            height: "100%",
          }}
        >
          {weekdayHeaders.map((d, i) => (
            <div
              key={i}
              style={{
                textAlign: "center",
                fontSize: "0.8rem",
                fontWeight: 800,
                color: "var(--text-dim)",
                marginBottom: "4px",
              }}
            >
              {d}
            </div>
          ))}
          {grid.map((date, idx) => {
            if (!date) return <div key={idx} />;
            const k = toLocalDateStr(date);
            const val = heatmapData[k] || 0;
            const level = getLevel(val, maxVal);
            return (
              <div
                key={k}
                title={`${k}: ${(val / 60).toFixed(0)} m`}
                style={{
                  background: val > 0 ? LEVEL_BG[level] : "var(--bg-tertiary)",
                  border: "1px solid var(--border-color)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "0.9rem",
                  color: val > 0 ? levelTextColor(level) : "var(--text-main)",
                  fontWeight: 700,
                }}
              >
                {date.getDate()}
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: "8px", fontSize: "0.9rem", fontWeight: 700 }}>
          {new Date(year, month, 1).toLocaleDateString(
            lang === "zh" ? "zh-CN" : "en-US",
            { month: "long", year: "numeric" },
          )}
        </div>
      </div>
    );
  };

  const renderYearHeatmap = () => {
    const year = statsDate ? statsDate.getFullYear() : new Date().getFullYear();
    const start = new Date(year, 0, 1);
    const end = new Date(year, 11, 31);
    const weeks = [];
    let currentWeek = new Array(7).fill(null);
    const monthPositions = [];
    let lastMonth = -1;

    let d = new Date(start);
    const startDow = d.getDay();
    for (let i = 0; i < startDow; i++) currentWeek[i] = null;

    while (d <= end) {
      const dow = d.getDay();
      const m = d.getMonth();
      if (m !== lastMonth) {
        monthPositions.push({
          index: weeks.length,
          label: d.toLocaleDateString(lang === "zh" ? "zh-CN" : "en-US", {
            month: "short",
          }),
        });
        lastMonth = m;
      }
      currentWeek[dow] = new Date(d);
      if (dow === 6 || d.getTime() === end.getTime()) {
        weeks.push([...currentWeek]);
        currentWeek = new Array(7).fill(null);
      }
      d.setDate(d.getDate() + 1);
    }

    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            display: "flex",
            height: "20px",
            width: "100%",
            fontSize: "0.7rem",
            color: "var(--text-dim)",
            fontWeight: 600,
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: `30px repeat(${weeks.length}, 1fr)`,
              width: "100%",
            }}
          >
            <div></div>
            {weeks.map((_, i) => {
              const m = monthPositions.find((p) => p.index === i);
              return (
                <div
                  key={i}
                  style={{ overflow: "visible", whiteSpace: "nowrap" }}
                >
                  {m ? m.label : ""}
                </div>
              );
            })}
          </div>
        </div>
        <div style={{ display: "flex", flex: 1, paddingBottom: "10px" }}>
          <div
            style={{
              width: "30px",
              display: "grid",
              gridTemplateRows: "repeat(7, 1fr)",
              gap: "2px",
              paddingRight: "4px",
              fontSize: "0.65rem",
              color: "var(--text-dim)",
              fontWeight: 600,
            }}
          >
            <div></div>
            <div>{lang === "zh" ? "一" : "Mon"}</div>
            <div></div>
            <div>{lang === "zh" ? "三" : "Wed"}</div>
            <div></div>
            <div>{lang === "zh" ? "五" : "Fri"}</div>
            <div></div>
          </div>
          <div
            style={{
              flex: 1,
              display: "grid",
              gridTemplateColumns: `repeat(${weeks.length}, 1fr)`,
              gap: "2px",
              height: "100%",
            }}
          >
            {weeks.map((week, wIdx) => (
              <div
                key={wIdx}
                style={{
                  display: "grid",
                  gridTemplateRows: "repeat(7, 1fr)",
                  gap: "2px",
                }}
              >
                {week.map((date, dIdx) => {
                  if (!date) return <div key={dIdx} />;
                  const k = toLocalDateStr(date);
                  const val = heatmapData[k] || 0;
                  return (
                    <div
                      key={dIdx}
                      title={`${k}: ${(val / 60).toFixed(0)}m`}
                      style={{
                        background:
                          val > 0 ? getColorLevel(val) : "var(--bg-tertiary)",
                        borderRadius: "1px",
                        border: val > 0 ? "1px solid var(--border-soft)" : "none",
                        width: "100%",
                        height: "100%",
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: "16px",
          flexWrap: "wrap",
          gap: "12px",
          alignItems: "center",
        }}
      >
        <h4 style={{ fontWeight: 800, margin: 0 }}>
          {t.activityHeatmap || "活动热力图"}
        </h4>
      </div>
      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: 0,
        }}
      >
        {heatmapMode === "day" && renderDayHeatmap()}
        {heatmapMode === "week" && renderWeekHeatmap()}
        {heatmapMode === "month" && renderMonthHeatmap()}
        {heatmapMode === "year" && renderYearHeatmap()}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "4px",
          fontSize: "0.7rem",
          marginTop: "12px",
          color: UIcolor.文字.次,
          justifyContent: "flex-end",
        }}
      >
        <span>{t.less}</span>
        <div
          style={{ width: 10, height: 10, background: UIcolor.基础色.纸张底3 }}
        />
        <div
          style={{ width: 10, height: 10, background: UIcolor.基础色.绿.弱化 }}
        />
        <div
          style={{ width: 10, height: 10, background: UIcolor.基础色.绿.高亮 }}
        />
        <div
          style={{ width: 10, height: 10, background: UIcolor.基础色.绿.主 }}
        />
        <span>{t.more}</span>
      </div>
    </div>
  );
};

export default HeatmapSection;
