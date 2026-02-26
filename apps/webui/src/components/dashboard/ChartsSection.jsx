/*
[INPUT]  processedTrend (calculated in Dashboard), categories, COLORS, stats, t, lang, isResizing
[OUTPUT] includes time distribution chart, energy radar chart, and pie chart section
[POS]    Dashboard child component
[DECISION] keep Recharts container stable to avoid flicker during updates
*/
import React from "react";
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

const formatDurationTooltip = (minutes) => {
    if (!minutes) return "0m";
    const h = Math.floor(minutes / 60);
    const m = Math.floor(minutes % 60);
    if (h === 0) return `${m}m`;
    return `${h}h ${m}m`;
};

const ChartsSection = ({
    processedTrend,
    categories,
    COLORS,
    stats,
    isLoading,
    t,
    lang,
    isResizing,
    timeRange,
}) => {
    const yAxisDomain = [0, "auto"];
    const displayData = React.useMemo(() => processedTrend || [], [processedTrend]);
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
            <div className="chart-card" style={{ height: "350px", position: "relative" }}>
                <h4>{t.timeDist}</h4>
                {isLoading ? (
                    <div
                        style={{
                            height: 280,
                            background: "transparent",
                        }}
                    />
                ) : (
                    <ResponsiveContainer width="100%" height={280}>
                        <BarChart
                            key={chartMotionKey}
                            data={displayData}
                            margin={{ top: 10, right: 10, left: 0, bottom: 20 }}
                            barSize={32}
                        >
                            <CartesianGrid vertical={true} horizontal={false} stroke="var(--text-main)" strokeOpacity={0.05} />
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
                            <YAxis width={0} stroke="none" domain={yAxisDomain} />
                            <Tooltip
                                contentStyle={{
                                    background: "var(--bg-secondary)",
                                    borderRadius: "8px",
                                    border: "2px solid var(--border-color)",
                                    boxShadow: "4px 4px 0 var(--border-color)",
                                }}
                                itemStyle={{ fontWeight: 700 }}
                                formatter={(value, name) => {
                                    const cat = categories?.find((c) => c.id === name);
                                    return [
                                        formatDurationTooltip(Math.floor(value / 60)),
                                        cat?.name || (name === "Unclassified" ? t.unclassified : name),
                                    ];
                                }}
                            />
                            {categories?.map((cat) => (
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
                            <Bar
                                dataKey="Offline"
                                stackId="a"
                                fill={COLORS.Offline || "#9CA3AF"}
                                isAnimationActive={shouldAnimateCharts}
                                animationDuration={CHART_ANIMATION_DURATION}
                                animationEasing={CHART_ANIMATION_EASING}
                            />
                            <Bar
                                dataKey="Unclassified"
                                stackId="a"
                                fill={COLORS.Unclassified || "var(--gray-4)"}
                                isAnimationActive={shouldAnimateCharts}
                                animationDuration={CHART_ANIMATION_DURATION}
                                animationEasing={CHART_ANIMATION_EASING}
                            />
                        </BarChart>
                    </ResponsiveContainer>
                )}
            </div>

            <div className="chart-card" style={{ height: "350px", position: "relative" }}>
                <h4>{t.energyRadar}</h4>
                <ResponsiveContainer width="100%" height={280}>
                    <CategoryRadarChart
                        stats={stats}
                        categories={categories}
                        t={t}
                        isResizing={isResizing}
                        isAnimationActive={shouldAnimateCharts}
                        animationDuration={CHART_ANIMATION_DURATION}
                    />
                </ResponsiveContainer>
            </div>

            <div className="chart-card" style={{ height: "350px", position: "relative" }}>
                <h4>{t.pieChart || "Distribution"}</h4>
                <div style={{ height: "280px" }}>
                    <CategoryPieChart
                        stats={stats}
                        categories={categories}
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
