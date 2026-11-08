import React, { useState } from "react";
import {
  PieChart,
  Pie,
  Cell,
  Sector,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from "recharts";
import { UIcolor } from "../../UIcolor";
import {
  CHART_ANIMATION_DURATION,
  CHART_ANIMATION_EASING,
} from "../../styles/motion";

/**
 * [INPUT] : stats (stat object), categories (array), t (translations), lang (string)
 * [OUTPUT]: Standard Seedo v2 Pie Chart with interactive labels
 * [POS]   : Shared component for Dashboard and HistoryPage
 */
const CategoryPieChart = ({
  stats,
  categories,
  t,
  lang,
  isAnimationActive = true,
  animationDuration = CHART_ANIMATION_DURATION,
}) => {
  const [activeIndex, setActiveIndex] = useState(-1);

  const onPieEnter = (_, index) => setActiveIndex(index);
  const onPieLeave = () => setActiveIndex(-1);

  const getCategoryName = (catId) => {
    if (!catId || catId === "Unclassified")
      return t.unclassified || "Unclassified";
    const cat = categories?.find((c) => c.id === catId);
    return cat?.name || catId;
  };

  // Content-based key: polled stats arrive as a new object every 10s; keep
  // pieData referentially stable (no re-animation) unless numbers change.
  const catsKey = JSON.stringify(stats?.categories || {});

  const pieData = React.useMemo(() => {
    const catDurations = JSON.parse(catsKey);
    return Object.entries(catDurations)
      .filter(([, value]) => value > 0)
      .map(([id, value]) => {
        const name = getCategoryName(id);
        // Try to find color from categories array first
        const catObj = categories?.find((c) => c.id === id || c.name === id);
        const color =
          catObj?.color ||
          (UIcolor.基础色[id] ? UIcolor.基础色[id].主 : "var(--gray-7)");
        return { name, value, color, id };
      })
      .sort((a, b) => b.value - a.value);
  }, [catsKey, categories, t]);

  const renderActiveShape = (props) => {
    const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill } =
      props;
    return (
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={innerRadius}
        outerRadius={outerRadius + 8}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
        stroke="var(--bg-secondary)"
        strokeWidth={3}
      />
    );
  };

  const CustomTooltip = ({ active, payload }) => {
    if (!active || !payload || !payload.length) return null;
    const data = payload[0];

    return (
      <div
        style={{
          background: "var(--bg-secondary)",
          borderRadius: "0px",
          border: "2px solid var(--border-color)",
          boxShadow: "4px 4px 0 0 var(--shadow-color)",
          color: "var(--text-main)",
          padding: "8px 12px",
          fontWeight: 800,
          fontSize: "0.85rem",
          whiteSpace: "nowrap",
        }}
      >
        {data.name} : {Math.floor(data.value / 3600)}h{" "}
        {Math.floor((data.value % 3600) / 60)}m
      </div>
    );
  };

  return (
    <div
      className="category-pie-chart-container"
      style={{ width: "100%", height: "100%", position: "relative" }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={pieData}
            cx="50%"
            cy="45%"
            innerRadius={60}
            outerRadius={95}
            dataKey="value"
            stroke="var(--bg-secondary)"
            strokeWidth={3}
            activeIndex={activeIndex}
            activeShape={renderActiveShape}
            onMouseEnter={onPieEnter}
            onMouseLeave={onPieLeave}
            isAnimationActive={isAnimationActive}
            animationDuration={animationDuration}
            animationEasing={CHART_ANIMATION_EASING}
          >
            {pieData.map((entry, index) => (
              <Cell key={`cell-${entry.id ?? index}`} fill={entry.color} />
            ))}
          </Pie>
          <RechartsTooltip content={<CustomTooltip />} />

          <text x="50%" y="45%" textAnchor="middle" dominantBaseline="middle">
            {(() => {
              const activeData =
                activeIndex !== -1 ? pieData[activeIndex] : null;
              const totalSeconds = activeData
                ? activeData.value
                : Object.values(stats?.categories || {}).reduce(
                    (a, b) => a + b,
                    0,
                  );
              const h = Math.floor(totalSeconds / 3600);
              const m = Math.floor((totalSeconds % 3600) / 60);

              return (
                <>
                  <tspan
                    x="50%"
                    dy="-6"
                    fontSize="1.2rem"
                    fontWeight="900"
                    fill="var(--text-main)"
                    fontFamily="var(--font-heading)"
                  >
                    {h}h {m}m
                  </tspan>
                  <tspan
                    x="50%"
                    dy="22"
                    fontSize="0.75rem"
                    fontWeight="800"
                    fill="var(--text-dim)"
                  >
                    {activeData ? activeData.name : t.total || "Total"}
                  </tspan>
                </>
              );
            })()}
          </text>
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
};

export default CategoryPieChart;
