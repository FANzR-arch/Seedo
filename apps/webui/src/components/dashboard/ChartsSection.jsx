/*
[INPUT]  distributionData, distributionCategories, stats, t
[OUTPUT] normalized time distribution chart, radar chart, and pie chart
[POS]    Dashboard child component
[DECISION] chart always uses a fixed 0-100% occupancy axis
*/
import React from "react";
import { AgentTrack } from "./AgentWorkCard";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import CategoryPieChart from "../ui/CategoryPieChart";
import CategoryRadarChart from "../ui/CategoryRadarChart";
import {
  CHART_ANIMATION_DURATION,
  CHART_ANIMATION_EASING,
} from "../../styles/motion";

const formatDuration = (seconds) => {
  if (!seconds) return "0m";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
};

const formatPercent = (ratio) => `${Math.round((ratio || 0) * 100)}%`;

const DistributionTooltip = ({
  active,
  payload,
  distributionCategories,
  t = {},
}) => {
  if (!active || !payload?.length) return null;

  const bucketData = payload[0].payload;
  const bucketRows = distributionCategories
    .map((cat) => ({
      ...cat,
      rawSeconds: bucketData?.rawValues?.[cat.id] || 0,
    }))
    .filter((row) => row.rawSeconds > 0)
    .sort((a, b) => b.rawSeconds - a.rawSeconds);

  const labels = {
    ratio: t.distShare || "Share",
    total: t.distTotal || t.total || "Total",
    capacity: t.distCapacity || "Capacity",
  };

  return (
    <div
      style={{
        background: "var(--bg-secondary)",
        borderRadius: "8px",
        border: "2px solid var(--border-color)",
        boxShadow: "4px 4px 0 var(--shadow-color)",
        color: "var(--text-main)",
        padding: "10px 12px",
        minWidth: "220px",
      }}
    >
      <div
        style={{
          fontWeight: 900,
          marginBottom: "8px",
          color: "var(--text-main)",
        }}
      >
        {bucketData?.label}
      </div>

      <div
        style={{
          display: "grid",
          gap: "6px",
          marginBottom: "10px",
        }}
      >
        {bucketRows.map((row) => (
          <div
            key={row.id}
            style={{
              display: "grid",
              gridTemplateColumns: "10px 1fr auto auto",
              gap: "8px",
              alignItems: "center",
              fontSize: "0.78rem",
              fontWeight: 700,
            }}
          >
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: "999px",
                background: row.color,
                border: "1px solid var(--border-color)",
              }}
            />
            <span>{row.name}</span>
            <span>{formatDuration(row.rawSeconds)}</span>
            <span style={{ opacity: 0.7 }}>
              {formatPercent(
                row.rawSeconds / (bucketData?.bucketCapacitySec || 1),
              )}
            </span>
          </div>
        ))}
      </div>

      <div
        style={{
          borderTop: "1px solid var(--border-color)",
          paddingTop: "8px",
          display: "grid",
          gap: "4px",
          fontSize: "0.75rem",
          fontWeight: 700,
        }}
      >
        <div>
          {labels.ratio}: {formatPercent(bucketData?.bucketOccupancyRatio || 0)}
        </div>
        <div>
          {labels.total}: {formatDuration(bucketData?.bucketTotalSec || 0)}
        </div>
        <div>
          {labels.capacity}:{" "}
          {formatDuration(bucketData?.bucketCapacitySec || 0)}
        </div>
      </div>
    </div>
  );
};

const ChartsSection = ({
  agentData,
  distributionData,
  distributionCategories,
  stats,
  isLoading,
  t,
  lang,
  isResizing,
  timeRange,
}) => {
  const displayData = React.useMemo(
    () => distributionData || [],
    [distributionData],
  );
  const hasPlayedRangeAnimationRef = React.useRef(false);
  const prevTimeRangeRef = React.useRef(timeRange);

  React.useEffect(() => {
    if (prevTimeRangeRef.current !== timeRange) {
      prevTimeRangeRef.current = timeRange;
      hasPlayedRangeAnimationRef.current = false;
    }
  }, [timeRange]);

  const shouldAnimateCharts =
    !isResizing &&
    !isLoading &&
    displayData.length > 0 &&
    !hasPlayedRangeAnimationRef.current;

  React.useEffect(() => {
    if (shouldAnimateCharts) {
      hasPlayedRangeAnimationRef.current = true;
    }
  }, [shouldAnimateCharts]);

  const chartMotionKey = `${timeRange || "day"}`;

  return (
    <div
      className="dashboard-layout"
      style={{
        display: "grid",
        gridTemplateColumns: "1.8fr 1fr 1fr",
        gap: "20px",
        marginTop: "20px",
      }}
    >
      <div
        className="chart-card"
        style={{ height: "350px", position: "relative" }}
      >
        <h4>{t.timeDist}</h4>
        {/* Keep the previous chart on screen (dimmed) while loading instead of
            unmounting it, so date/tab switches don't flash an empty card. */}
        <div
          aria-busy={isLoading || undefined}
          style={{
            opacity: isLoading ? 0.45 : 1,
            transition: "opacity 0.2s ease-out",
          }}
        >
          <ResponsiveContainer width="100%" height={280}>
            <BarChart
              key={chartMotionKey}
              data={displayData}
              margin={{ top: 10, right: 10, left: 0, bottom: 20 }}
              barSize={32}
            >
              <CartesianGrid
                vertical
                horizontal={false}
                stroke="var(--text-main)"
                strokeOpacity={0.05}
              />
              <XAxis
                dataKey="label"
                stroke="var(--text-main)"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                fontWeight={700}
                minTickGap={10}
                height={30}
                interval="preserveStartEnd"
              />
              <YAxis
                width={40}
                stroke="var(--text-dim)"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                domain={[0, 1]}
                tickFormatter={formatPercent}
                tickCount={4}
              />
              <Tooltip
                cursor={{ fill: "var(--hover-bg)", fillOpacity: 0.6 }}
                content={
                  <DistributionTooltip
                    distributionCategories={distributionCategories || []}
                    t={t}
                  />
                }
              />
              {(distributionCategories || []).map((cat) => (
                <Bar
                  key={cat.id}
                  dataKey={cat.id}
                  stackId="a"
                  fill={cat.color}
                  isAnimationActive={shouldAnimateCharts}
                  animationDuration={CHART_ANIMATION_DURATION}
                  animationEasing={CHART_ANIMATION_EASING}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
        {timeRange === "day" && <AgentTrack data={agentData} t={t} />}
      </div>

      <div
        className="chart-card"
        style={{ height: "350px", position: "relative" }}
      >
        <h4>{t.energyRadar}</h4>
        <ResponsiveContainer width="100%" height={280}>
          <CategoryRadarChart
            stats={stats}
            categories={distributionCategories}
            t={t}
            isResizing={isResizing}
            isAnimationActive={shouldAnimateCharts}
            animationDuration={CHART_ANIMATION_DURATION}
          />
        </ResponsiveContainer>
      </div>

      <div
        className="chart-card"
        style={{ height: "350px", position: "relative" }}
      >
        <h4>{t.pieChart || "Distribution"}</h4>
        <div style={{ height: "280px" }}>
          <CategoryPieChart
            stats={stats}
            categories={distributionCategories}
            t={t}
            lang={lang}
            isAnimationActive={shouldAnimateCharts}
            animationDuration={CHART_ANIMATION_DURATION}
          />
        </div>
      </div>
    </div>
  );
};

export default ChartsSection;
