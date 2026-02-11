/*
[INPUT]  ：sortedStats, displayCount, COLORS, categories, t, lang, handleContextMenu, setShowDetailedList
[OUTPUT] ：底部活动列表与详情入口
[POS]    ：Dashboard 子组件
[DECISION]：将详情模态框的触发逻辑与列表渲染解耦。
*/
import React from "react";
import { List } from "lucide-react";
import AppIcon from "../ui/AppIcon";
import { UIcolor } from "../../UIcolor";

const formatDurationTooltip = (minutes) => {
    if (!minutes) return "0m";
    const h = Math.floor(minutes / 60);
    const m = Math.floor(minutes % 60);
    if (h === 0) return `${m}m`;
    return `${h}h ${m}m`;
};

const ActivityTable = ({
    sortedStats,
    displayCount,
    COLORS,
    categories,
    t,
    lang,
    handleContextMenu,
    setShowDetailedList,
}) => {
    const getCategoryName = (catId) => {
        if (!catId || catId === "Unclassified")
            return t.unclassified || "Unclassified";
        const cat = categories?.find((c) => c.id === catId);
        return cat?.name || catId;
    };

    return (
        <div className="list-card" style={{ marginTop: "20px" }}>
            <div
                className="list-header"
                style={{ display: "flex", alignItems: "center", gap: "8px" }}
            >
                <span>{t.activityList}</span>
                <span style={{ fontSize: "0.7rem", fontWeight: 600, opacity: 0.6 }}>
                    {t.tagHint}
                </span>
                <button
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setShowDetailedList(true);
                    }}
                    style={{
                        marginLeft: "auto",
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                        opacity: 0.6,
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        position: "relative",
                        zIndex: 10,
                        color: "var(--text-main)",
                    }}
                    title={t.viewDetailsTooltip}
                >
                    <List size={14} />
                    {t.moreDetails}
                </button>
            </div>
            <div className="list-content">
                {sortedStats &&
                    sortedStats.slice(0, displayCount).map((item, idx) => (
                        <div
                            key={item.process_name}
                            className="app-item"
                            onContextMenu={(e) => handleContextMenu(e, item.process_name)}
                        >
                            <div className="app-info" style={{ flex: 1, minWidth: 0 }}>
                                <AppIcon
                                    processName={item.process_name}
                                    path={item.path}
                                    category={item.category}
                                    colors={COLORS}
                                    categories={categories}
                                    size={42}
                                />
                                <span className="app-name text-ellipsis">
                                    {item.process_name === "Offline Activity"
                                        ? t.offlineActivities
                                        : item.process_name}
                                </span>
                            </div>

                            <div
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "16px",
                                    flexShrink: 0,
                                    width: "185px",
                                    justifyContent: "flex-end",
                                }}
                            >
                                {/* 分类标签 */}
                                <span
                                    className="app-tag"
                                    style={{
                                        background: COLORS[item.category] || COLORS.Unclassified,
                                        color: UIcolor.基础色.纯黑,
                                        margin: 0,
                                        width: "85px",
                                        height: "26px",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        fontSize: "0.75rem",
                                        fontWeight: 900,
                                        border: `1px solid ${UIcolor.基础色.纯黑}`,
                                        borderRadius: "0px",
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                    }}
                                >
                                    {getCategoryName(item.category)}
                                </span>

                                {/* 时长标签 */}
                                <span
                                    style={{
                                        background: "#F2E7C3",
                                        color: "#714e1a",
                                        width: "75px",
                                        height: "26px",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        fontSize: "0.85rem",
                                        fontWeight: 900,
                                        border: `1px solid ${UIcolor.基础色.纯黑}`,
                                        borderRadius: "0px",
                                    }}
                                >
                                    {formatDurationTooltip(Math.floor(item.total_duration / 60))}
                                </span>
                            </div>
                        </div>
                    ))}
            </div>
        </div>
    );
};

export default ActivityTable;
