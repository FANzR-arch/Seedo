/*
[INPUT]  ：processedTrend (calculated), safeCats, COLORS, t, UIcolor
[OUTPUT] ：活动趋势折线图
[POS]    ：Statistics 子组件
[DECISION]：保持折线图全宽展示，强化趋势对比。
*/
import React from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  CHART_ANIMATION_DURATION,
  CHART_ANIMATION_EASING,
} from "../../styles/motion";

// Trend values are seconds → "1h 23m" / "45m"
const formatSeconds = (value) => {
  const secs = Math.max(0, Math.round(Number(value) || 0));
  const h = Math.floor(secs / 3600);
  const m = Math.round((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
};

const TrendChart = ({
  processedTrend,
  safeCats,
  COLORS,
  t,
  UIcolor,
  isAnimationActive = false,
  animationDuration = CHART_ANIMATION_DURATION,
}) => {
  // The seeded "Unclassified" category is drawn by the dedicated line below
  const lineCats = (safeCats || []).filter(
    (cat) => cat && cat.id !== "Unclassified",
  );
  return (
    <div
      className="chart-card"
      style={{
        height: "320px",
        padding: "20px",
        background: "var(--bg-secondary)",
        border: "3px solid var(--border-color)",
        boxShadow: "4px 4px 0 var(--border-color)",
        position: "relative",
      }}
    >
      <h4 style={{ margin: "0 0 20px 0", fontWeight: 800 }}>
        {t.activityTrends || "Activity Trends"}
      </h4>

      <ResponsiveContainer width="100%" height="90%">
        <LineChart
          data={processedTrend}
          margin={{ top: 10, right: 30, left: 10, bottom: 10 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={true}
            horizontal={false}
            stroke="var(--gray-7)"
            opacity={1}
          />
          <XAxis
            dataKey="label"
            stroke="var(--text-main)"
            fontSize={10}
            tickLine={false}
            axisLine={false}
            fontWeight={700}
          />
          <YAxis width={0} stroke="none" />
          <Tooltip
            contentStyle={{
              background: "var(--bg-secondary)",
              borderRadius: "0px",
              border: "2px solid var(--border-color)",
              boxShadow: "5px 5px 0 0 var(--shadow-color)",
              color: "var(--text-main)",
            }}
            labelStyle={{ color: "var(--text-main)", fontWeight: 800 }}
            itemStyle={{ fontWeight: 700 }}
            cursor={{ stroke: "var(--border-soft)", strokeWidth: 1 }}
            formatter={(value, name) => [formatSeconds(value), name]}
          />
          {lineCats.map((cat) => (
            <Line
              key={cat.id}
              type="monotone"
              dataKey={cat.id}
              name={cat.name || cat.id}
              stroke={cat.color}
              strokeWidth={3}
              dot={false}
              activeDot={{
                r: 6,
                strokeWidth: 2,
                stroke: "var(--bg-secondary)",
              }}
              isAnimationActive={isAnimationActive}
              animationDuration={animationDuration}
              animationEasing={CHART_ANIMATION_EASING}
            />
          ))}
          <Line
            type="monotone"
            dataKey="Unclassified"
            name={t.unclassified || "Unclassified"}
            stroke={COLORS.Unclassified || "var(--gray-4)"}
            strokeWidth={3}
            dot={false}
            isAnimationActive={isAnimationActive}
            animationDuration={animationDuration}
            animationEasing={CHART_ANIMATION_EASING}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export default TrendChart;
