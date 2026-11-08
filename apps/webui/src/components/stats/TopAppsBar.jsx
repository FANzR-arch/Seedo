/*
[INPUT]  ：safeStats, COLORS, t, UIcolor
[OUTPUT] ：Top 应用排行柱状图
[POS]    ：Statistics 子组件
[DECISION]：纵向布局展示前 10 名应用。
*/
import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import {
  CHART_ANIMATION_DURATION,
  CHART_ANIMATION_EASING,
} from "../../styles/motion";

const TopAppsBar = ({
  safeStats,
  COLORS,
  t,
  UIcolor,
  isAnimationActive = false,
  animationDuration = CHART_ANIMATION_DURATION,
}) => {
  return (
    <div
      className="chart-card"
      style={{
        height: "420px",
        padding: "20px",
        background: "var(--bg-secondary)",
        border: "3px solid var(--border-color)",
        boxShadow: "4px 4px 0 var(--border-color)",
        position: "relative",
      }}
    >
      <h4 style={{ margin: "0 0 20px 0", fontWeight: 800 }}>
        {t.topApps || "Most Frequent"}
      </h4>

      <ResponsiveContainer width="100%" height="90%">
        <BarChart
          data={safeStats.stats ? safeStats.stats.slice(0, 10) : []}
          layout="vertical"
          margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
        >
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="process_name"
            width={120}
            tick={{
              fontSize: 11,
              fill: "var(--text-main)",
              fontWeight: 600,
            }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={{
              background: "var(--bg-secondary)",
              border: "2px solid var(--border-color)",
              boxShadow: "4px 4px 0 0 var(--shadow-color)",
              borderRadius: 0,
              fontWeight: 700,
              color: "var(--text-main)",
            }}
            labelStyle={{ color: "var(--text-main)" }}
            itemStyle={{ color: "var(--text-main)" }}
            cursor={{ fill: "var(--hover-bg)" }}
            formatter={(value) => {
              const secs = Math.max(0, Math.round(Number(value) || 0));
              const h = Math.floor(secs / 3600);
              const m = Math.round((secs % 3600) / 60);
              return [h > 0 ? `${h}h ${m}m` : `${m}m`, t.duration || "时长"];
            }}
          />
          <Bar
            dataKey="total_duration"
            radius={[0, 4, 4, 0]}
            isAnimationActive={isAnimationActive}
            animationDuration={animationDuration}
            animationEasing={CHART_ANIMATION_EASING}
          >
            {(safeStats.stats || []).slice(0, 10).map((entry, index) => (
              <Cell
                key={`cell-${entry.process_name ?? index}`}
                fill={COLORS[entry.category] || COLORS.Unclassified}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default TopAppsBar;
