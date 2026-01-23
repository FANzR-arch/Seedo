/*
[INPUT]  ：stats (full dataset), t (translations), categories (config), heatmapMode, setHeatmapMode
[OUTPUT] ：统计分析视图（三段式布局：活动趋势 + Top Apps + 热力图）
[POS]    ：统计页面主组件，专注于长期数据分析
[DECISION]：采用三段式布局优化信息密度，删除雷达图避免冗余（分类对比数据可在 Dashboard 查看）
*/
import { UIcolor } from '../UIcolor';
const THEME_COLORS = {
    Dev: UIcolor.基础色.绿.主,
    Work: UIcolor.基础色.蓝.主,
    Entertainment: UIcolor.基础色.黄.主,
};
import React, { useMemo, useState, useEffect } from 'react';
import {
    BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
    LineChart, Line
} from 'recharts';

const Statistics = ({ stats, categories, t, lang, heatmapMode, setHeatmapMode, statsDate }) => {
    // Defensive checks
    const safeStats = stats || { stats: [], total: 0, hourly: [], trend: [], categories: {} };
    const safeCats = categories || [];

    const [heatmapData, setHeatmapData] = useState({});
    const [dayData, setDayData] = useState([]);
    const [maxVal, setMaxVal] = useState(0);

    // Color Map
    const COLORS = useMemo(() => {
        const map = { Unclassified: UIcolor.基础色.灰.三级 };
        if (Array.isArray(safeCats)) {
            safeCats.forEach(c => map[c.id] = c.color);
        }
        map['Dev'] = map['dev'] || THEME_COLORS.Dev;
        map['Work'] = map['work'] || THEME_COLORS.Work;
        map['Entertainment'] = map['entertainment'] || THEME_COLORS.Entertainment;
        return map;
    }, [safeCats]);

    // Radar Data removed - 雷达图已删除，分类对比数据可在 Dashboard 查看

    useEffect(() => {
        const fetchHeatmap = async () => {
            // Fetch year data
            if (window.electronAPI && window.electronAPI.getHeatmapData) {
                try {
                    const yearToFetch = statsDate ? statsDate.getFullYear() : new Date().getFullYear();
                    const data = await window.electronAPI.getHeatmapData(yearToFetch);
                    setHeatmapData(data || {});
                    const vals = Object.values(data || {});
                    setMaxVal(vals.length ? Math.max(...vals) : 0);
                } catch (e) {
                    console.error("Heatmap fetch error:", e);
                }
            }
        };
        fetchHeatmap();
    }, [statsDate ? statsDate.getFullYear() : null]); // Refetch when year changes

    // Fetch Day Data when switching to Day mode
    useEffect(() => {
        if (heatmapMode === 'day') {
            const fetchDay = async () => {
                if (window.electronAPI && window.electronAPI.getStatsByDate) {
                    const toLocalDateStr = (d) => { const offset = d.getTimezoneOffset() * 60000; return (new Date(d.getTime() - offset)).toISOString().split('T')[0]; };
                    const targetDate = statsDate ? toLocalDateStr(statsDate) : toLocalDateStr(new Date());
                    const res = await window.electronAPI.getStatsByDate(targetDate);
                    // Convert hourly object/array to simple array 0-23
                    // Hourly structure: {hour, label, Unclassified, ...category_id: duration}
                    // We need to sum all category durations for each hour
                    const hours = new Array(24).fill(0);
                    if (res && res.hourly) {
                        res.hourly.forEach(h => {
                            if (h.hour >= 0 && h.hour < 24) {
                                // Sum all values except 'hour' and 'label'
                                let total = 0;
                                for (const key of Object.keys(h)) {
                                    if (key !== 'hour' && key !== 'label' && typeof h[key] === 'number') {
                                        total += h[key];
                                    }
                                }
                                hours[h.hour] = total;
                            }
                        });
                    }
                    setDayData(hours);
                }
            };
            fetchDay();
        }
    }, [heatmapMode, statsDate]);


    // Generate Calendar Days (Current Year)
    const calendarGrid = useMemo(() => {
        const year = statsDate ? statsDate.getFullYear() : new Date().getFullYear();
        const start = new Date(year, 0, 1);
        const end = new Date(year, 11, 31);
        const days = [];

        // Pad start to align with Monday/Sunday depending on locale? 
        // Let's assume cols are weeks (Sun-Sat or Mon-Sun).
        // Standard is usually Sunday start for minimal complexity here.
        const startDay = start.getDay(); // 0 = Sun

        // Fill header padding
        for (let i = 0; i < startDay; i++) {
            days.push(null);
        }

        let curr = new Date(start);
        while (curr <= end) {
            days.push(new Date(curr));
            curr.setDate(curr.getDate() + 1);
        }
        return days;
    }, [statsDate ? statsDate.getFullYear() : null]);

    const getColorLevel = (seconds) => {
        if (!seconds) return UIcolor.基础色.纸张底3;
        if (maxVal === 0) return UIcolor.基础色.纸张底3;

        // Non-linear scale for better visibility of low activity
        const ratio = seconds / maxVal;

        if (ratio < 0.2) return UIcolor.基础色.绿.弱化;
        if (ratio < 0.5) return UIcolor.基础色.绿.高亮;
        return UIcolor.基础色.绿.主;
    };

    // --- Heatmap Data Fetching (Week View) ---
    const [weekData, setWeekData] = useState([]);

    useEffect(() => {
        if (heatmapMode === 'week') {
            const fetchWeek = async () => {
                if (!window.electronAPI?.getStatsByDate) return;

                // Calculate week range based on statsDate (Monday start)
                const curr = new Date(statsDate || new Date());
                const day = curr.getDay() || 7; // 1=Mon, 7=Sun
                const start = new Date(curr);
                start.setDate(curr.getDate() - day + 1); // Set to Monday

                // Helper for local date string
                const toLocalDateStr = (d) => { const offset = d.getTimezoneOffset() * 60000; return (new Date(d.getTime() - offset)).toISOString().split('T')[0]; };

                const days = [];
                for (let i = 0; i < 7; i++) {
                    const d = new Date(start);
                    d.setDate(start.getDate() + i);
                    days.push(toLocalDateStr(d));
                }

                const results = await Promise.all(days.map(async (dateStr) => {
                    const res = await window.electronAPI.getStatsByDate(dateStr);
                    // Bucket into 3x8h blocks: 0-8, 8-16, 16-24
                    // Hourly structure: {hour, label, Unclassified, ...category_id: duration}
                    const periods = [0, 0, 0];
                    if (res && res.hourly) {
                        res.hourly.forEach(h => {
                            // Sum all category durations for this hour
                            let hourTotal = 0;
                            for (const key of Object.keys(h)) {
                                if (key !== 'hour' && key !== 'label' && typeof h[key] === 'number') {
                                    hourTotal += h[key];
                                }
                            }
                            if (h.hour < 8) periods[0] += hourTotal;
                            else if (h.hour < 16) periods[1] += hourTotal;
                            else periods[2] += hourTotal;
                        });
                    }
                    return { date: dateStr, periods };
                }));
                setWeekData(results);
            };
            fetchWeek();
        }
    }, [heatmapMode, statsDate]);

    // --- Heatmap Renderers ---

    // 1. Day View (2x12 Grid - Scaled Up)
    const renderDayHeatmap = () => {
        // Calculate local max for day view
        const localMax = Math.max(...dayData, 1); // At least 1 to avoid division by 0

        const getDayColor = (seconds) => {
            if (!seconds) return UIcolor.基础色.纸张底3;
            const ratio = seconds / localMax;
            if (ratio < 0.2) return UIcolor.基础色.绿.弱化;
            if (ratio < 0.5) return UIcolor.基础色.绿.高亮;
            return UIcolor.基础色.绿.主;
        };

        return (
            <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: '6px', width: '100%', height: '160px' }}>
                    {dayData.map((val, h) => {
                        const hLabel = `${h}:00`;
                        const color = val > 0 ? getDayColor(val) : 'var(--bg-tertiary)';

                        return (
                            <div
                                key={h}
                                title={`${hLabel} : ${(val / 60).toFixed(0)}m`}
                                style={{
                                    background: color,
                                    border: '1px solid var(--border-color)',
                                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                                    fontSize: '0.9rem', color: 'var(--text-dim)',
                                    fontWeight: 700,
                                    cursor: 'default',
                                    position: 'relative'
                                }}
                            >
                                {/* Only show labels for 0, 6, 12, 18, or first of row */}
                                <span style={{ zIndex: 1 }}>{h}</span>
                            </div>
                        )
                    })}
                </div>
                <div style={{ marginTop: '10px', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-dim)' }}>
                    {t.day || 'Day'} (24h)
                </div>
            </div>
        );
    };


    // 2. Week View (3 Rows x 7 Cols)
    const renderWeekHeatmap = () => {
        if (!weekData.length) return null;

        const periodsLabels = ['0-8h', '8-16h', '16-24h'];
        const dayLabels = weekData.map(d => {
            const dObj = new Date(d.date);
            return dObj.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', { weekday: 'short' });
        });

        return (
            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 20px' }}>
                {/* Y Axis: Periods */}
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '180px', paddingRight: '12px', paddingBottom: '24px' }}>
                    {periodsLabels.map(p => (
                        <span key={p} style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-dim)', textAlign: 'right', display: 'flex', alignItems: 'center', flex: 1 }}>{p}</span>
                    ))}
                </div>

                {/* Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px', flex: 1, height: '210px' }}>
                    {[0, 1, 2].map((periodIdx) => (
                        // We need Row 1 (all days period 0), Row 2... no, CSS grid adds cells row by row.
                        // So we map rows first.
                        weekData.map((day, dIdx) => {
                            const val = day.periods[periodIdx];
                            return (
                                <div
                                    key={`${periodIdx}-${dIdx}`}
                                    title={`${day.date} (${periodsLabels[periodIdx]}): ${(val / 60).toFixed(0)}m`}
                                    style={{
                                        background: getColorLevel(val),
                                        border: `1px solid var(--border-color)`,
                                        position: 'relative',
                                        gridRow: periodIdx + 1, // Explicit row
                                        gridColumn: dIdx + 1    // Explicit col
                                    }}
                                >
                                </div>
                            );
                        })
                    ))}

                    {/* X Axis Labels (Row 4) */}
                    {weekData.map((_, dIdx) => (
                        <div key={`label-${dIdx}`} style={{ gridRow: 4, textAlign: 'center', fontSize: '0.75rem', fontWeight: 700, paddingTop: '4px' }}>
                            {dayLabels[dIdx]}
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    // 3. Month View (Calendar Grid - Scaled)
    const renderMonthHeatmap = () => {
        const now = new Date();
        const year = statsDate ? statsDate.getFullYear() : now.getFullYear();
        const month = statsDate ? statsDate.getMonth() : now.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const firstDay = new Date(year, month, 1).getDay(); // 0=Sun

        const grid = [];
        for (let i = 0; i < firstDay; i++) grid.push(null);
        for (let i = 1; i <= daysInMonth; i++) grid.push(new Date(year, month, i));

        return (
            <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px', width: '100%', height: '100%' }}>
                    {/* Header */}
                    {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                        <div key={i} style={{ textAlign: 'center', fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-dim)', marginBottom: '4px' }}>{d}</div>
                    ))}
                    {/* Days */}
                    {grid.map((date, idx) => {
                        if (!date) return <div key={idx} />;
                        const offset = date.getTimezoneOffset() * 60000;
                        const k = (new Date(date.getTime() - offset)).toISOString().split('T')[0];
                        const val = heatmapData[k] || 0;
                        return (
                            <div
                                key={k}
                                title={`${k}: ${(val / 60).toFixed(0)} m`}
                                style={{
                                    background: val > 0 ? getColorLevel(val) : 'var(--bg-tertiary)',
                                    border: '1px solid var(--border-color)', /* Border for structure */
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontSize: '0.9rem',
                                    color: val > 3600 ? UIcolor.基础色.纯白 : UIcolor.基础色.纯黑,
                                    fontWeight: 700,
                                    cursor: 'default',
                                    borderRadius: '0px'
                                }}
                            >
                                {date.getDate()}
                            </div>
                        );
                    })}
                </div>
                <div style={{ marginTop: '8px', fontSize: '0.9rem', fontWeight: 700 }}>
                    {/* Fix label to use constructed date */}
                    {new Date(year, month, 1).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', { month: 'long', year: 'numeric' })}
                </div>
            </div>
        );
    };

    // 4. Year View (GitHub Style - Full)
    const renderYearHeatmap = () => {
        const year = statsDate ? statsDate.getFullYear() : new Date().getFullYear();
        const startOfYear = new Date(year, 0, 1);
        const endOfYear = new Date(year, 11, 31);

        // Generate weeks array (Columns)
        const weeks = [];
        let currentWeek = new Array(7).fill(null);

        // Month Labels Calculation
        const monthPositions = []; // { index: colIdx, label: 'Jan' }
        let lastMonth = -1;

        // Iterate days using a pointer
        let d = new Date(startOfYear);
        // Correct start alignment: Day of week for Jan 1
        const startDow = d.getDay(); // 0=Sun

        // Pad first week
        for (let i = 0; i < startDow; i++) currentWeek[i] = null;

        while (d <= endOfYear) {
            const dow = d.getDay();
            const month = d.getMonth();

            // Check if this day starts a new month (simplistic approximation for col label)
            // If it's the first day of the month, or first seen week of month? 
            // Better: If `d.getDate() <= 7` and it's Sunday (start of col)?
            // GitHub puts label on the column where the month starts significantly.

            // We just note the column index when month changes
            if (month !== lastMonth) {
                // If we are mid-week, the label usually goes to this week or next?
                // Text alignment will handle it.
                // Current weeks.length is the index of the COMING week (currentWeek)
                // BUT currentWeek is being built.
                monthPositions.push({
                    index: weeks.length,
                    label: d.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', { month: 'short' })
                });
                lastMonth = month;
            }

            currentWeek[dow] = new Date(d);

            if (dow === 6 || d.getTime() === endOfYear.getTime()) {
                weeks.push([...currentWeek]);
                currentWeek = new Array(7).fill(null);
            }
            d.setDate(d.getDate() + 1);
        }

        return (
            <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
                {/* Month Axis */}
                <div style={{ display: 'flex', height: '20px', position: 'relative', width: '100%', fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: 600 }}>
                    {/* We rely on % positioning or grid columns? Grid is best. */}
                    {/* Actually, let's just make a row with same columns as grid below */}
                    <div style={{ display: 'grid', gridTemplateColumns: `30px repeat(${weeks.length}, 1fr)`, width: '100%' }}>
                        <div></div> {/* Left Axis spacer */}
                        {weeks.map((_, i) => {
                            const m = monthPositions.find(p => p.index === i);
                            return (
                                <div key={i} style={{ overflow: 'visible', whiteSpace: 'nowrap' }}>
                                    {m ? m.label : ''}
                                </div>
                            )
                        })}
                    </div>
                </div>

                <div style={{ display: 'flex', flex: 1, paddingBottom: '10px' }}>
                    {/* Left Axis (Weekdays) */}
                    <div style={{
                        width: '30px',
                        display: 'grid', gridTemplateRows: 'repeat(7, 1fr)',
                        gap: '2px', paddingRight: '4px',
                        fontSize: '0.65rem', color: 'var(--text-dim)', fontWeight: 600
                    }}>
                        {/* Only show Mon/Wed/Fri or just odd days to save space */}
                        <div style={{ display: 'flex', alignItems: 'center' }}></div> {/* Sun */}
                        <div style={{ display: 'flex', alignItems: 'center' }}>{lang === 'zh' ? '一' : 'Mon'}</div>
                        <div style={{ display: 'flex', alignItems: 'center' }}></div>
                        <div style={{ display: 'flex', alignItems: 'center' }}>{lang === 'zh' ? '三' : 'Wed'}</div>
                        <div style={{ display: 'flex', alignItems: 'center' }}></div>
                        <div style={{ display: 'flex', alignItems: 'center' }}>{lang === 'zh' ? '五' : 'Fri'}</div>
                        <div style={{ display: 'flex', alignItems: 'center' }}></div>
                    </div>

                    {/* The Grid */}
                    <div style={{
                        flex: 1,
                        display: 'grid',
                        gridTemplateColumns: `repeat(${weeks.length}, 1fr)`,
                        gap: '2px',
                        height: '100%'
                    }}>
                        {weeks.map((week, wIdx) => (
                            <div key={wIdx} style={{ display: 'grid', gridTemplateRows: 'repeat(7, 1fr)', gap: '2px' }}>
                                {week.map((date, dIdx) => {
                                    if (!date) return <div key={dIdx} />;

                                    const offset = date.getTimezoneOffset() * 60000;
                                    const k = (new Date(date.getTime() - offset)).toISOString().split('T')[0];
                                    const val = heatmapData[k] || 0;

                                    return (
                                        <div
                                            key={dIdx}
                                            title={`${k}: ${(val / 60).toFixed(0)}m`}
                                            style={{
                                                background: val > 0 ? getColorLevel(val) : 'var(--bg-tertiary)',
                                                borderRadius: '1px',
                                                border: val > 0 ? '1px solid rgba(0,0,0,0.1)' : 'none', // Subtle border for filled cells
                                                width: '100%',
                                                height: '100%'
                                            }}
                                        />
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        );
    }


    // Pre-process trend data to ensure continuous lines (fill missing keys with 0)
    // Also re-format labels based on current language setting
    const processedTrend = useMemo(() => {
        if (!safeStats.trend) return [];

        // Weekday names for re-formatting
        const weekdaysEn = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        const weekdaysZh = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
        const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const monthsZh = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];

        return safeStats.trend.map(item => {
            const newItem = { ...item };

            // Re-format label based on language
            if (newItem.label) {
                const label = newItem.label;

                // Week view: Convert weekday labels
                const zhWeekIdx = weekdaysZh.indexOf(label);
                const enWeekIdx = weekdaysEn.indexOf(label);
                if (zhWeekIdx !== -1) {
                    newItem.label = lang === 'zh' ? weekdaysZh[zhWeekIdx] : weekdaysEn[zhWeekIdx];
                } else if (enWeekIdx !== -1) {
                    newItem.label = lang === 'zh' ? weekdaysZh[enWeekIdx] : weekdaysEn[enWeekIdx];
                }

                // Year view: Convert month labels (e.g., "1月" or "Jan")
                const zhMonthMatch = label.match(/^(\d{1,2})月$/);
                const enMonthIdx = monthsEn.indexOf(label);
                if (zhMonthMatch) {
                    const monthNum = parseInt(zhMonthMatch[1]) - 1;
                    newItem.label = lang === 'zh' ? monthsZh[monthNum] : monthsEn[monthNum];
                } else if (enMonthIdx !== -1) {
                    newItem.label = lang === 'zh' ? monthsZh[enMonthIdx] : monthsEn[enMonthIdx];
                }
            }

            // Ensure Unclassified exists
            if (newItem.Unclassified === undefined) newItem.Unclassified = 0;
            // Ensure all known categories exist
            safeCats.forEach(c => {
                if (newItem[c.id] === undefined) newItem[c.id] = 0;
            });
            return newItem;
        });
    }, [safeStats.trend, safeCats, lang]);

    const renderHeatmap = () => (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                <h4 style={{ fontWeight: 800, margin: 0 }}>{t.activityHeatmap || '活动热力图'}</h4>
            </div>

            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0 }}>
                {heatmapMode === 'day' && renderDayHeatmap()}
                {heatmapMode === 'week' && renderWeekHeatmap()}
                {heatmapMode === 'month' && renderMonthHeatmap()}
                {heatmapMode === 'year' && renderYearHeatmap()}
            </div>

            {/* Legend */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.7rem', marginTop: '12px', color: UIcolor.文字.次, justifyContent: 'flex-end' }}>
                <span>{t.less}</span>
                <div style={{ width: 10, height: 10, background: UIcolor.基础色.纸张底3 }} />
                <div style={{ width: 10, height: 10, background: UIcolor.基础色.绿.弱化 }} />
                <div style={{ width: 10, height: 10, background: UIcolor.基础色.绿.高亮 }} />
                <div style={{ width: 10, height: 10, background: UIcolor.基础色.绿.主 }} />
                <span>{t.more}</span>
            </div>
        </div>
    );

    return (
        <div className="dashboard-grid">
            {/* 顶部：活动趋势折线图（全宽） */}
            <div className="chart-card" style={{ height: '320px', padding: '20px', background: 'var(--bg-secondary)', border: '3px solid var(--border-color)', boxShadow: '4px 4px 0 var(--border-color)' }}>
                <h4 style={{ margin: '0 0 20px 0', fontWeight: 800 }}>{t.activityTrends || 'Activity Trends'}</h4>
                <ResponsiveContainer width="100%" height="90%">
                    <LineChart
                        data={processedTrend}
                        margin={{ top: 10, right: 30, left: 10, bottom: 10 }}
                    >
                        <XAxis dataKey="label" stroke="var(--text-main)" fontSize={10} tickLine={false} axisLine={false} fontWeight={700} />
                        <YAxis width={0} stroke="none" />
                        <Tooltip
                            contentStyle={{
                                background: 'var(--bg-secondary)',
                                borderRadius: '0px',
                                border: `2px solid ${UIcolor.基础色.纯黑}`,
                                boxShadow: `5px 5px 0 0 ${UIcolor.基础色.纯黑}`
                            }}
                            itemStyle={{ fontWeight: 700 }}
                        />
                        {safeCats.map(cat => (
                            <Line
                                key={cat.id}
                                type="monotone"
                                dataKey={cat.id}
                                stroke={cat.color}
                                strokeWidth={3}
                                dot={false}
                                activeDot={{ r: 6, strokeWidth: 2, stroke: 'var(--bg-secondary)' }}
                                animationDuration={1500}
                                animationEasing="cubic-bezier(0.25, 0.46, 0.45, 0.94)"
                            />
                        ))}
                        <Line
                            type="monotone"
                            dataKey="Unclassified"
                            stroke={COLORS.Unclassified || '#94a3b8'}
                            strokeWidth={3}
                            dot={false}
                            animationDuration={1500}
                            animationEasing="cubic-bezier(0.25, 0.46, 0.45, 0.94)"
                        />
                    </LineChart>
                </ResponsiveContainer>
            </div>

            {/* 中间行：Top Apps（左）和 Heatmap（右） */}
            <div className="charts-row" style={{ marginTop: '20px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                {/* 左侧：最为频繁（Top Apps） */}
                <div className="chart-card" style={{ height: '420px', padding: '20px', background: 'var(--bg-secondary)', border: '3px solid var(--border-color)', boxShadow: '4px 4px 0 var(--border-color)' }}>
                    <h4 style={{ margin: '0 0 20px 0', fontWeight: 800 }}>{t.topApps || 'Most Frequent'}</h4>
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
                                tick={{ fontSize: 11, fill: 'var(--text-main)', fontWeight: 600 }}
                                tickLine={false}
                                axisLine={false}
                            />
                            <Tooltip
                                contentStyle={{
                                    background: 'var(--bg-primary)',
                                    border: `2px solid ${UIcolor.基础色.纯黑}`,
                                    borderRadius: 0,
                                    fontWeight: 700
                                }}
                                cursor={{ fill: 'transparent' }}
                                formatter={(value) => [`${(value / 60).toFixed(1)} m`, 'Duration']}
                            />
                            <Bar dataKey="total_duration" radius={[0, 4, 4, 0]}>
                                {
                                    (safeStats.stats || []).slice(0, 10).map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[entry.category] || COLORS.Unclassified} />
                                    ))
                                }
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>

                {/* 右侧：活动热力图 */}
                <div className="chart-card" style={{ height: '420px', padding: '20px', background: 'var(--bg-secondary)', border: '3px solid var(--border-color)', boxShadow: '4px 4px 0 var(--border-color)' }}>
                    {renderHeatmap()}
                </div>
            </div>
        </div>
    );
};

export default Statistics;
