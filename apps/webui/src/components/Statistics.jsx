/*
[INPUT]  ：stats (full dataset), t (translations), categories (config), heatmapMode, setHeatmapMode
[OUTPUT] ：统计分析视图（三段式布局：活动趋势 + Top Apps + 热力图）
[POS]    ：统计页面主组件，专注于长期数据分析
[DECISION]：将复杂逻辑拆分为子组件 (TrendChart, TopAppsBar, HeatmapSection)，主文件仅保留布局与数据预处理。
*/
import React, { useMemo } from "react";
import { UIcolor } from "../UIcolor";
import TrendChart from "./stats/TrendChart";
import TopAppsBar from "./stats/TopAppsBar";
import HeatmapSection from "./stats/HeatmapSection";
import { CHART_ANIMATION_DURATION } from "../styles/motion";

const THEME_COLORS = {
  Dev: UIcolor.基础色.绿.主,
  Work: UIcolor.基础色.蓝.主,
  Entertainment: UIcolor.基础色.黄.主,
};

const Statistics = ({
  stats,
  categories,
  t,
  lang,
  heatmapMode,
  setHeatmapMode,
  statsDate,
}) => {
  // Defensive checks
  const safeStats = stats || {
    stats: [],
    total: 0,
    hourly: [],
    trend: [],
    categories: {},
  };
  const safeCats = categories || [];

  // Color Map
  const COLORS = useMemo(() => {
    const map = { Unclassified: UIcolor.基础色.灰.三级 };
    if (Array.isArray(safeCats)) {
      safeCats.forEach((c) => (map[c.id] = c.color));
    }
    // [FIX #3] 用大写 key 查找，与分类 ID 保持一致（分类 ID 为 "Dev"，不是 "dev"）
    map["Dev"] = map["Dev"] || THEME_COLORS.Dev;
    map["Work"] = map["Work"] || THEME_COLORS.Work;
    map["Entertainment"] = map["Entertainment"] || THEME_COLORS.Entertainment;
    return map;
  }, [safeCats]);

  // Pre-process trend data for child components
  const processedTrend = useMemo(() => {
    if (!safeStats.trend) return [];

    const weekdaysEn = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const weekdaysZh = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
    const monthsEn = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const monthsZh = [
      "1月",
      "2月",
      "3月",
      "4月",
      "5月",
      "6月",
      "7月",
      "8月",
      "9月",
      "10月",
      "11月",
      "12月",
    ];

    return safeStats.trend.map((item) => {
      const newItem = { ...item };
      if (newItem.label) {
        const label = newItem.label;
        const zhWeekIdx = weekdaysZh.indexOf(label);
        const enWeekIdx = weekdaysEn.indexOf(label);
        if (zhWeekIdx !== -1) {
          newItem.label =
            lang === "zh" ? weekdaysZh[zhWeekIdx] : weekdaysEn[zhWeekIdx];
        } else if (enWeekIdx !== -1) {
          newItem.label =
            lang === "zh" ? weekdaysZh[enWeekIdx] : weekdaysEn[enWeekIdx];
        }

        const zhMonthMatch = label.match(/^(\d{1,2})月$/);
        const enMonthIdx = monthsEn.indexOf(label);
        if (zhMonthMatch) {
          const monthNum = parseInt(zhMonthMatch[1]) - 1;
          newItem.label =
            lang === "zh" ? monthsZh[monthNum] : monthsEn[monthNum];
        } else if (enMonthIdx !== -1) {
          newItem.label =
            lang === "zh" ? monthsZh[enMonthIdx] : monthsEn[enMonthIdx];
        }
      }
      if (newItem.Unclassified === undefined) newItem.Unclassified = 0;
      safeCats.forEach((c) => {
        if (newItem[c.id] === undefined) newItem[c.id] = 0;
      });
      return newItem;
    });
  }, [safeStats.trend, safeCats, lang]);

  return (
    <div className="dashboard-grid">
      {/* 顶部：活动趋势折线图 */}
      <TrendChart
        processedTrend={processedTrend}
        safeCats={safeCats}
        COLORS={COLORS}
        t={t}
        UIcolor={UIcolor}
        isAnimationActive={false}
        animationDuration={CHART_ANIMATION_DURATION}
      />

      {/* 中间行：Top Apps（左）和 Heatmap（右） */}
      <div
        className="charts-row"
        style={{
          marginTop: "20px",
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "20px",
        }}
      >
        <TopAppsBar
          safeStats={safeStats}
          COLORS={COLORS}
          t={t}
          UIcolor={UIcolor}
          isAnimationActive={false}
          animationDuration={CHART_ANIMATION_DURATION}
        />

        <div
          className="chart-card"
          style={{
            height: "420px",
            padding: "20px",
            background: "var(--bg-secondary)",
            border: "3px solid var(--border-color)",
            boxShadow: "4px 4px 0 var(--border-color)",
          }}
        >
          <HeatmapSection
            heatmapMode={heatmapMode}
            statsDate={statsDate}
            t={t}
            lang={lang}
            UIcolor={UIcolor}
            refreshToken={safeStats.total}
          />
        </div>
      </div>
    </div>
  );
};

export default Statistics;
