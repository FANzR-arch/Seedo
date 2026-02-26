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

const TrendChart = ({
    processedTrend,
    safeCats,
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
                            border: `2px solid ${UIcolor.基础色.纯黑}`,
                            boxShadow: `5px 5px 0 0 ${UIcolor.基础色.纯黑}`,
                        }}
                        itemStyle={{ fontWeight: 700 }}
                    />
                    {safeCats.map((cat) => (
                        <Line
                            key={cat.id}
                            type="monotone"
                            dataKey={cat.id}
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
