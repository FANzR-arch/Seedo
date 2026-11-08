/*
[INPUT]  ：stats (统计数据对象), timeRange (时间范围), categories (分类配置), t (翻译字典)
[OUTPUT] ：Dashboard UI 主框架，作为子组件的调度中心
[POS]    ：主视图组件
[DECISION]：将 1300 行的逻辑拆分为 Header, StatsCards, ChartsSection, ActivityTable，
             本文件仅保留数据预处理与状态分发逻辑，极大提升维护性。
*/
import React, {
  useMemo,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { AnimatePresence } from "framer-motion";
import DailyIntentWidget from "./DailyIntentWidget";
import DetailedActivityList from "./DetailedActivityList";
import Header from "./dashboard/Header";
import StatsCards from "./dashboard/StatsCards";
import AgentWorkCard from "./dashboard/AgentWorkCard";
import ChartsSection from "./dashboard/ChartsSection";
import ActivityTable from "./dashboard/ActivityTable";

import { UIcolor } from "../UIcolor";
import { isOfflineItem } from "../utils/metrics";

const DISTRIBUTION_META_KEYS = new Set([
  "label",
  "hour",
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

// [FIX #11] 优先使用 source 字段判断（后端已正确设置 source='web'）
// 备用启发式判断：如果 source 不存在，则回退到字符串匹配
const isWeb = (item) => {
  if (item.source === "web") return true; // 最可靠：直接用 source
  if (item.source === "desktop" || item.source === "offline") return false;
  // 备用判断（历史导入数据可能没有 source）
  const name = item.process_name || "";
  if (item.path) return false;
  return name.includes(".") && !name.includes(" ") && !name.endsWith(".exe");
};

const CONTEXT_MENU_CSS = `
  .context-menu { animation: seedo-menu-in 0.15s ease-out; transform-origin: top left; }
  .context-menu .context-menu-item { border-radius: 8px; transition: background-color 0.15s ease-out; }
  .context-menu .context-menu-item:hover,
  .context-menu .context-menu-item:focus-visible { background: var(--hover-bg) !important; outline: none; }
  @keyframes seedo-menu-in { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }
  @media (prefers-reduced-motion: reduce) { .context-menu { animation: none; } }
`;

const Dashboard = ({
  agentData,
  onAgentConnect,
  stats,
  isStatsLoading,
  timeRange,
  setTimeRange,
  t,
  lang,
  categories,
  onSetCategory,
  contextMenu,
  setContextMenu,
  selectedDate,
  setSelectedDate,
  onRefresh,
}) => {
  // 1. 系统状态管理
  const [isResizing, setIsResizing] = useState(false);
  const [displayCount, setDisplayCount] = useState(20);
  const [showTotalTime, setShowTotalTime] = useState(false);
  const [showDetailedList, setShowDetailedList] = useState(false);

  // 监听窗口缩放，同步给图表组件禁用动画
  useEffect(() => {
    let timer;
    const handleResize = () => {
      setIsResizing(true);
      clearTimeout(timer);
      timer = setTimeout(() => setIsResizing(false), 200);
    };
    window.addEventListener("resize", handleResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  // 加载配置
  useEffect(() => {
    const loadLimit = async () => {
      const { tauriAPI } = await import("../tauriAPI");
      const raw = await tauriAPI.getSettings("app_settings");
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed.general?.moreDisplayCount) {
            setDisplayCount(parsed.general.moreDisplayCount);
          }
        } catch (e) {}
      }
    };
    loadLimit();
  }, []);

  // 2. 数据计算 (Memoized)
  const dateStr = useMemo(() => {
    if (!selectedDate) return "";
    const d =
      selectedDate instanceof Date ? selectedDate : new Date(selectedDate);
    const offset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - offset).toISOString().split("T")[0];
  }, [selectedDate]);

  const COLORS = useMemo(() => {
    const NEUTRAL_GRAY = "var(--gray-7)";
    const map = { Unclassified: NEUTRAL_GRAY, 未分类: NEUTRAL_GRAY };
    if (categories && Array.isArray(categories)) {
      categories.forEach((c) => {
        map[c.id] = c.color;
        map[c.name] = c.color;
      });
    }
    map["Dev"] = map["Dev"] || UIcolor.基础色.绿.主;
    map["Work"] = map["Work"] || UIcolor.基础色.红.主;
    map["Entertainment"] = map["Entertainment"] || UIcolor.基础色.黄.主;
    map["Offline"] = map["Offline"] || "#9CA3AF";
    return map;
  }, [categories]);

  const processedStats = useMemo(() => {
    if (!stats.stats) return { appCount: 0, webCount: 0 };
    // Offline records are one aggregate row, not an application
    const tracked = stats.stats.filter((s) => !isOfflineItem(s));
    const web = tracked.filter((s) => isWeb(s));
    const app = tracked.filter((s) => !isWeb(s));
    return { appCount: app.length, webCount: web.length };
  }, [stats.stats]);

  const sortedStats = useMemo(() => {
    if (!stats.stats || !Array.isArray(stats.stats)) return [];
    return [...stats.stats].sort(
      (a, b) => (b.total_duration || 0) - (a.total_duration || 0),
    );
  }, [stats.stats]);

  const processedTrend = useMemo(() => {
    if (!stats.trend) return [];
    // Backend always sends Chinese weekday labels ("周一".."周日")
    const BACKEND_WEEKDAYS = [
      "周一",
      "周二",
      "周三",
      "周四",
      "周五",
      "周六",
      "周日",
    ];
    const weekdaysLocal = [t.mon, t.tue, t.wed, t.thu, t.fri, t.sat, t.sun];
    const monthsEn = [
      t.jan,
      t.feb,
      t.mar,
      t.apr,
      t.may,
      t.jun,
      t.jul,
      t.aug,
      t.sep,
      t.oct,
      t.nov,
      t.dec,
    ];
    const monthsZh = [
      t.jan,
      t.feb,
      t.mar,
      t.apr,
      t.may,
      t.jun,
      t.jul,
      t.aug,
      t.sep,
      t.oct,
      t.nov,
      t.dec,
    ];

    return stats.trend.map((item) => {
      const newItem = { ...item };
      const label = newItem.label || "";
      if (timeRange === "week") {
        const zhWeekIdx = BACKEND_WEEKDAYS.indexOf(label);
        if (zhWeekIdx !== -1) newItem.label = weekdaysLocal[zhWeekIdx] || label;
      } else if (timeRange === "month" && /^\d+$/.test(label)) {
        newItem.label =
          lang === "zh" ? `${parseInt(label)}${t.dayUnit}` : label;
      } else if (timeRange === "year") {
        const zhMonthMatch = label.match(/^(\d{1,2})月$/);
        if (zhMonthMatch) {
          const monthNum = parseInt(zhMonthMatch[1]) - 1;
          newItem.label =
            lang === "zh" ? monthsZh[monthNum] : monthsEn[monthNum];
        }
      }
      return newItem;
    });
  }, [stats.trend, lang, timeRange, t]);

  const distributionCategories = useMemo(() => {
    const keys = new Set(["Offline", "Unclassified"]);

    (categories || []).forEach((cat) => {
      if (cat?.id) keys.add(cat.id);
    });

    (processedTrend || []).forEach((item) => {
      Object.entries(item || {}).forEach(([key, value]) => {
        if (!DISTRIBUTION_META_KEYS.has(key) && typeof value === "number") {
          keys.add(key);
        }
      });
    });

    return Array.from(keys).map((id) => {
      const matched = categories?.find((cat) => cat.id === id);
      if (matched) return matched;

      if (id === "Offline") {
        return {
          id,
          name: t.offlineActivities || "Offline",
          color: COLORS.Offline || "#9CA3AF",
        };
      }

      if (id === "Unclassified") {
        return {
          id,
          name: t.unclassified || "Unclassified",
          color: COLORS.Unclassified || "var(--gray-4)",
        };
      }

      return {
        id,
        name: id,
        color: COLORS[id] || "var(--gray-7)",
      };
    });
  }, [categories, processedTrend, t, COLORS]);

  const distributionDisplayData = useMemo(() => {
    const getFallbackCapacitySec = (item) => {
      if (timeRange === "day") return 3600;
      if (timeRange === "week" || timeRange === "month") return 86400;

      const bucketStartTs = Number(item?.bucket_start_ts);
      if (!Number.isNaN(bucketStartTs) && bucketStartTs > 0) {
        const bucketStartDate = new Date(bucketStartTs);
        return (
          new Date(
            bucketStartDate.getFullYear(),
            bucketStartDate.getMonth() + 1,
            0,
          ).getDate() * 86400
        );
      }

      return 31 * 86400;
    };

    return (processedTrend || []).map((item) => {
      const rawValues = {};
      distributionCategories.forEach((cat) => {
        rawValues[cat.id] = Number(item?.[cat.id]) || 0;
      });

      const bucketCapacitySec =
        Number(item?.bucket_capacity_sec) > 0
          ? Number(item.bucket_capacity_sec)
          : getFallbackCapacitySec(item);
      const rawTotalSec =
        Number(item?.total) ||
        Object.values(rawValues).reduce((sum, value) => sum + value, 0);
      const normalizedItem = {
        ...item,
        rawValues,
        bucketCapacitySec,
        bucketTotalSec: rawTotalSec,
        bucketOccupancyRatio:
          bucketCapacitySec > 0 ? rawTotalSec / bucketCapacitySec : 0,
      };

      distributionCategories.forEach((cat) => {
        normalizedItem[cat.id] =
          bucketCapacitySec > 0 ? rawValues[cat.id] / bucketCapacitySec : 0;
      });

      return normalizedItem;
    });
  }, [distributionCategories, processedTrend, timeRange]);

  // 3. 事件处理器
  const MENU_MARGIN = 8;
  const clampMenu = (x, y, w, h) => {
    let nx = x;
    let ny = y;
    if (nx + w + MENU_MARGIN > window.innerWidth)
      nx = window.innerWidth - w - MENU_MARGIN;
    // Prefer flipping above the cursor when there is no room below
    if (ny + h + MENU_MARGIN > window.innerHeight) ny = y - h;
    nx = Math.max(MENU_MARGIN, nx);
    ny = Math.max(
      MENU_MARGIN,
      Math.min(ny, window.innerHeight - h - MENU_MARGIN),
    );
    return { x: nx, y: ny };
  };

  const handleContextMenu = (e, processName, item) => {
    e.preventDefault();
    e.stopPropagation();
    // Offline activities are not apps; categorising them would create bogus rules
    if (
      !processName ||
      item?.category === "Offline" ||
      item?.source === "offline"
    ) {
      setContextMenu(null);
      return;
    }
    const catCount = (categories && categories.length) || 3;
    const estimatedHeight = 35 + catCount * 42 + 20;
    const { x, y } = clampMenu(e.clientX, e.clientY, 200, estimatedHeight);
    setContextMenu({ x, y, rawX: e.clientX, rawY: e.clientY, processName });
  };

  // Measure the real menu after mount and re-clamp so it never clips
  const menuRef = useRef(null);
  useLayoutEffect(() => {
    if (!contextMenu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const { x, y } = clampMenu(
      contextMenu.rawX ?? contextMenu.x,
      contextMenu.rawY ?? contextMenu.y,
      rect.width,
      rect.height,
    );
    if (x !== contextMenu.x || y !== contextMenu.y) {
      setContextMenu((prev) => (prev ? { ...prev, x, y } : prev));
    }
    menuRef.current
      .querySelector(".context-menu-item")
      ?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextMenu?.rawX, contextMenu?.rawY, contextMenu?.processName]);

  // Close on Esc, scroll, resize or window blur
  const isMenuOpen = Boolean(contextMenu);
  useEffect(() => {
    if (!isMenuOpen || !setContextMenu) return undefined;
    const close = () => setContextMenu(null);
    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [isMenuOpen, setContextMenu]);

  // 4. 渲染
  return (
    <div
      className="dashboard-grid"
      onClick={() => setContextMenu && setContextMenu(null)}
    >
      {/* 顶部导航与日期控制 */}
      <Header
        t={t}
        lang={lang}
        timeRange={timeRange}
        setTimeRange={setTimeRange}
        selectedDate={selectedDate}
        setSelectedDate={setSelectedDate}
      />

      {/* 休息意图小挂件 */}
      <DailyIntentWidget
        date={dateStr}
        timeRange={timeRange}
        selectedDate={selectedDate}
        t={t}
        lang={lang}
      />

      {/* 核心 KPI 数据卡片 */}
      <StatsCards
        stats={stats}
        sortedStats={sortedStats}
        processedStats={processedStats}
        COLORS={COLORS}
        categories={categories}
        t={t}
        showTotalTime={showTotalTime}
        setShowTotalTime={setShowTotalTime}
        handleContextMenu={handleContextMenu}
      />

      {/* 图表展示区 */}
      <AgentWorkCard data={agentData} timeRange={timeRange} t={t} onRefresh={onRefresh} onConnect={onAgentConnect} />
      <ChartsSection
        agentData={agentData}
        distributionData={distributionDisplayData}
        distributionCategories={distributionCategories}
        categories={categories}
        COLORS={COLORS}
        stats={stats}
        isLoading={isStatsLoading}
        t={t}
        lang={lang}
        isResizing={isResizing}
        timeRange={timeRange} // [FIX #13] 传递给 ChartsSection 用作 Y轴固定比例
      />

      {/* 活跃程序列表 */}
      <ActivityTable
        sortedStats={sortedStats}
        displayCount={displayCount}
        COLORS={COLORS}
        categories={categories}
        t={t}
        lang={lang}
        handleContextMenu={handleContextMenu}
        setShowDetailedList={setShowDetailedList}
      />

      {/* 归类右键菜单 */}
      {contextMenu && (
        <div
          ref={menuRef}
          className="context-menu"
          role="menu"
          aria-label={t.setCategory}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          style={{
            position: "fixed",
            top: contextMenu.y,
            left: contextMenu.x,
            minWidth: 200,
            maxHeight: "calc(100vh - 16px)",
            overflowY: "auto",
            background: "var(--bg-primary)",
            color: "var(--text-main)",
            border: "2px solid var(--border-color)",
            borderRadius: "12px",
            boxShadow: "6px 6px 0 0 var(--shadow-color)",
            padding: "8px",
            zIndex: 9999,
          }}
        >
          <style>{CONTEXT_MENU_CSS}</style>
          <div
            style={{
              fontWeight: 700,
              fontSize: "0.75rem",
              padding: "8px",
              opacity: 0.6,
            }}
          >
            {t.setCategory}
          </div>
          <button
            onClick={() =>
              onSetCategory(contextMenu.processName, "Unclassified")
            }
            role="menuitem"
            className="context-menu-item"
            style={{
              width: "100%",
              textAlign: "left",
              padding: "10px 12px",
              border: "none",
              background: "transparent",
              color: "inherit",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontWeight: 700,
            }}
          >
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: "50%",
                background: "var(--gray-4)",
                border: "2px solid var(--border-color)",
              }}
            />
            {t.unclassified}
          </button>
          {categories
            ?.filter((cat) => cat.id !== "Unclassified")
            .map((cat) => (
              <button
                key={cat.id}
                onClick={() => onSetCategory(contextMenu.processName, cat.id)}
                role="menuitem"
                className="context-menu-item"
                style={{
                  width: "100%",
                  textAlign: "left",
                  padding: "10px 12px",
                  border: "none",
                  background: "transparent",
                  color: "inherit",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  fontWeight: 700,
                }}
              >
                <div
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: "50%",
                    background: cat.color,
                    border: "2px solid var(--border-color)",
                  }}
                />
                {cat.name}
              </button>
            ))}
        </div>
      )}

      {/* 活动流水详情模态框 */}
      <AnimatePresence>
        {showDetailedList && (
          <DetailedActivityList
            key="detailed-activity"
            date={dateStr}
            timeRange={timeRange}
            selectedDate={selectedDate || new Date()}
            onClose={() => setShowDetailedList(false)}
            t={t}
            lang={lang}
            categories={categories}
            onCategoryChanged={onRefresh}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default Dashboard;
