/*
[INPUT]  ：stats (统计数据), categories (分类配置), t (翻译), isResizing (是否缩放中)
[OUTPUT] ：精美分类能力雷达图
[POS]    ：Dashboard & HistoryPage
[DECISION]：复用 Dashboard 的雷达图逻辑，支持极坐标展示分类均衡度
*/
import React, { useMemo } from "react";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
} from "recharts";
import {
  CHART_ANIMATION_DURATION,
  CHART_ANIMATION_EASING,
} from "../../styles/motion";

const CategoryRadarChart = ({
  stats,
  categories,
  t,
  isResizing = false,
  isAnimationActive = true,
  animationDuration = CHART_ANIMATION_DURATION,
}) => {
  // Content-based key: polling returns a new object every 10s; only recompute
  // (and re-animate) when the numbers actually change.
  const catsKey = JSON.stringify(stats?.categories || {});

  const radarData = useMemo(() => {
    const catsMap = JSON.parse(catsKey);
    const baseCategories =
      categories && categories.length > 0
        ? categories.filter(
            (c) =>
              !["Offline", "offline", "Unclassified", "unclassified"].includes(
                c.id,
              ),
          )
        : [{ id: "Unclassified", name: t?.unclassified || "Unclassified" }];

    const resolved = baseCategories.map((cat) => {
      let value = catsMap[cat.id];
      if (value === undefined && cat.id) {
        const matchKey = Object.keys(catsMap).find(
          (k) => k.toLowerCase() === cat.id.toLowerCase(),
        );
        if (matchKey) value = catsMap[matchKey];

        if (value === undefined) {
          if ((cat.id === "工作" || cat.name === "工作") && catsMap["Work"])
            value = catsMap["Work"];
          if (
            (cat.id === "娱乐" || cat.name === "娱乐") &&
            catsMap["Entertainment"]
          )
            value = catsMap["Entertainment"];
          if ((cat.id === "开发" || cat.name === "开发") && catsMap["Dev"])
            value = catsMap["Dev"];
        }
      }

      return { cat, value: Number(value) || 0 };
    });

    // Scale only by the categories actually drawn (Offline/Unclassified are
    // filtered out above and must not shrink the visible shape).
    const rawMax = Math.max(...resolved.map((r) => r.value), 0);
    const max = Math.max(rawMax, 1);
    const baseline = max * 0.08;

    return resolved.map(({ cat, value }) => ({
      subject:
        cat.id === "Unclassified" ? t?.unclassified || cat.name : cat.name,
      A: value + baseline,
      fullMark: max + baseline,
    }));
  }, [catsKey, categories, t]);

  const radarCx = "50%";
  const radarCy = "50%";
  const radarRadius = "75%";

  return (
    <ResponsiveContainer width="100%" height="100%">
      <RadarChart
        outerRadius={radarRadius}
        cx={radarCx}
        cy={radarCy}
        data={radarData}
      >
        <PolarGrid
          stroke="var(--text-main)"
          strokeWidth={1}
          opacity={0.1}
          gridType="polygon"
        />
        <PolarGrid
          stroke="var(--text-main)"
          strokeWidth={0.5}
          opacity={0.05}
          gridType="circle"
        />
        <PolarAngleAxis
          dataKey="subject"
          tick={{
            fill: "var(--text-main)",
            fontSize: 10,
            fontWeight: 900,
            letterSpacing: "0.02em",
          }}
        />
        <PolarRadiusAxis
          angle={90}
          domain={[0, "auto"]}
          tick={false}
          axisLine={{
            stroke: "var(--text-main)",
            strokeOpacity: 0.1,
            strokeWidth: 1,
          }}
        />
        <Radar
          name="Reference"
          dataKey="fullMark"
          stroke="var(--text-main)"
          strokeWidth={1}
          strokeDasharray="4 4"
          fill="var(--text-main)"
          fillOpacity={0.02}
          isAnimationActive={false}
        />
        <Radar
          name="Actual"
          dataKey="A"
          stroke="none"
          fill="var(--color-mint)"
          fillOpacity={0.65}
          isAnimationActive={isAnimationActive && !isResizing}
          animationDuration={animationDuration}
          animationEasing={CHART_ANIMATION_EASING}
        />
      </RadarChart>
    </ResponsiveContainer>
  );
};

export default CategoryRadarChart;
