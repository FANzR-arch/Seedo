/*
[INPUT]  ：processedTrend (calculated in Dashboard), categories, COLORS, stats, t, lang, isResizing
[OUTPUT] ：包含时间分布图、能量雷达图、饼图的图表区域
[POS]    ：Dashboard 子组件
[DECISION]：重写 Recharts 容器逻辑，确保在 Dashbaord 响应式缩放时正确渲染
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
import { UIcolor } from "../../UIcolor";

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
    t,
    lang,
    isResizing,
}) => {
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
            {/* 图表 1: 时间分布柱状图 */}
            <div className="chart-card" style={{ height: "350px", position: "relative" }}>
                <h4>{t.timeDist}</h4>
                <ResponsiveContainer width="100%" height={280}>
                    <BarChart
                        data={processedTrend}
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
                        <YAxis width={0} stroke="none" />
                        <Tooltip
                            contentStyle={{
                                background: "var(--bg-secondary)",
                                borderRadius: "8px",
                                border: `2px solid ${UIcolor.基础色.纯黑}`,
                                boxShadow: `4px 4px 0 ${UIcolor.基础色.纯黑}`,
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
                                isAnimationActive={!isResizing}
                                animationDuration={300}
                            />
                        ))}
                        <Bar dataKey="Offline" stackId="a" fill={COLORS.Offline || "#9CA3AF"} isAnimationActive={!isResizing} />
                        <Bar dataKey="Unclassified" stackId="a" fill={COLORS.Unclassified || "var(--gray-4)"} isAnimationActive={!isResizing} />
                    </BarChart>
                </ResponsiveContainer>
            </div>

            {/* 图表 2: 能量雷达图 */}
            <div className="chart-card" style={{ height: "350px", position: "relative" }}>
                <h4>{t.energyRadar}</h4>
                <ResponsiveContainer width="100%" height={280}>
                    <CategoryRadarChart stats={stats} categories={categories} t={t} isResizing={isResizing} />
                </ResponsiveContainer>
            </div>

            {/* 图表 3: 饼图分布 */}
            <div className="chart-card" style={{ height: "350px", position: "relative" }}>
                <h4>{t.pieChart || "Distribution"}</h4>
                <div style={{ height: "280px" }}>
                    <CategoryPieChart stats={stats} categories={categories} t={t} lang={lang} />
                </div>
            </div>
        </div>
    );
};

export default ChartsSection;
