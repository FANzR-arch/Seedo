/*
[INPUT]  ：t (translations), lang, timeRange, setTimeRange, selectedDate, setSelectedDate
[OUTPUT] ：仪表盘顶部导航栏（包含标题、DatePicker 和时间切换 Tab）
[POS]    ：Dashboard 子组件
[DECISION]：保持 UI 与业务逻辑分离，通过 Props 接收状态控制权限
*/
import React from "react";
import { BarChart3 } from "lucide-react";
import DatePicker from "../ui/DatePicker";

const Header = ({ t, lang, timeRange, setTimeRange, selectedDate, setSelectedDate }) => {
    return (
        <div
            style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "20px",
            }}
        >
            {/* 左侧：标题 */}
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <BarChart3 size={28} strokeWidth={2.5} />
                <h1
                    style={{
                        margin: 0,
                        fontSize: "1.8rem",
                        fontWeight: 700,
                        lineHeight: 1,
                        fontFamily: "var(--font-title)",
                    }}
                >
                    {t.dashboard}
                </h1>
            </div>

            {/* 右侧：控件 */}
            <div style={{ display: "flex", gap: "12px", height: "44px" }}>
                {/* DatePicker 容器 */}
                <div style={{ width: "140px", flexShrink: 0, display: "flex" }}>
                    <DatePicker
                        mode={timeRange}
                        value={selectedDate}
                        onChange={setSelectedDate}
                        t={t}
                        style={{ width: "100%", height: "100%" }}
                    />
                </div>

                {/* 时间范围切换 */}
                <div className="time-tabs-container" style={{ display: "flex" }}>
                    <div
                        className="time-tabs"
                        style={{ display: "flex", height: "100%", borderRadius: 0 }}
                    >
                        {["day", "week", "month", "year"].map((range) => (
                            <button
                                key={range}
                                style={{
                                    padding: "0 16px",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                }}
                                className={timeRange === range ? "active" : ""}
                                onClick={() => setTimeRange(range)}
                            >
                                {t[range] || range.charAt(0).toUpperCase() + range.slice(1)}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Header;
