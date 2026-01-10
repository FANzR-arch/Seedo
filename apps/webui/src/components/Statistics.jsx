/*
[INPUT]  ：stats (full dataset), t (translations), categories (config)
[OUTPUT] ：Historical analysis view (Heatmap, Trends, Radar)
[POS]    ：New main view component
[DECISION]：Separated from Dashboard to focus on long-term analysis. Optimized for memory by using visibility detection in App.jsx to pause background rendering.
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
    Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
    LineChart, Line
} from 'recharts';

const Statistics = ({ stats, categories, t, lang, heatmapMode, setHeatmapMode }) => {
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

    // ... (omitted radarData logic for brevity in tool call, but need to be careful not to delete it)
    // Actually, replace_file_content needs start/end lines. I will target the imports and the getColorLevel function separately or essentially rewrite the top part.
    // Let's split this into two replacements for safety.
    // 1. Imports
    // 2. getColorLevel

    // Radar Data
    const radarData = useMemo(() => {
        if (!safeStats.categories) return [];
        const catsMap = safeStats.categories || {};
        const baseCategories = (safeCats.length > 0)
            ? safeCats.map(c => c.id)
            : ['dev', 'work', 'entertainment', 'social', 'other'];

        // Debug Log
        console.log("Radar Logic:", { catsMap, baseCategories });

        return baseCategories.map(catId => {
            const cat = safeCats.find(c => c.id === catId);
            return {
                subject: cat ? cat.name : (t[catId.toLowerCase()] || catId),
                A: catsMap[catId] || 0,
                fullMark: Math.max(...Object.values(catsMap), 1)
            };
        });
    }, [safeStats.categories, safeCats, t]);

    useEffect(() => {
        const fetchHeatmap = async () => {
            // Fetch year data
            if (window.electronAPI && window.electronAPI.getHeatmapData) {
                try {
                    const data = await window.electronAPI.getHeatmapData();
                    setHeatmapData(data || {});
                    const vals = Object.values(data || {});
                    setMaxVal(vals.length ? Math.max(...vals) : 0);
                } catch (e) {
                    console.error("Heatmap fetch error:", e);
                }
            }
        };
        fetchHeatmap();
    }, []);

    // Fetch Day Data when switching to Day mode
    useEffect(() => {
        if (heatmapMode === 'day') {
            const fetchDay = async () => {
                if (window.electronAPI && window.electronAPI.getStatsByDate) {
                    const today = new Date().toISOString().split('T')[0];
                    const res = await window.electronAPI.getStatsByDate(today);
                    // Convert hourly object/array to simple array 0-23
                    const hours = new Array(24).fill(0);
                    if (res && res.hourly) {
                        res.hourly.forEach(h => {
                            if (h.hour >= 0 && h.hour < 24) hours[h.hour] = h.duration;
                        });
                    }
                    setDayData(hours);
                }
            };
            fetchDay();
        }
    }, [heatmapMode]);

    // Generate Calendar Days (Current Year)
    const calendarGrid = useMemo(() => {
        const year = new Date().getFullYear();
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
    }, []);

    const getColorLevel = (seconds) => {
        if (!seconds) return UIcolor.基础色.纸张底3;
        if (maxVal === 0) return UIcolor.基础色.纸张底3;

        // Non-linear scale for better visibility of low activity
        const ratio = seconds / maxVal;

        if (ratio < 0.2) return UIcolor.基础色.绿.弱化;
        if (ratio < 0.5) return UIcolor.基础色.绿.高亮;
        return UIcolor.基础色.绿.主;
    };

    // --- Heatmap Renderers ---

    // 1. Day View (24h)
    const renderDayHeatmap = () => {
        const maxHour = Math.max(...dayData, 1);
        return (
            <div style={{ display: 'flex', gap: '4px', height: '120px', alignItems: 'flex-end', paddingTop: '20px' }}>
                {dayData.map((val, h) => {
                    const height = Math.max((val / maxHour) * 100, 5); // min 5% height
                    const hLabel = h.toString().padStart(2, '0');
                    return (
                        <div key={h} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                            <div
                                title={`${hLabel}:00 - ${(val / 60).toFixed(0)} m`}
                                style={{
                                    width: '100%',
                                    height: `${height}% `,
                                    background: val > 0 ? getColorLevel(val) : 'var(--bg-tertiary)',
                                    borderRadius: '0px',
                                    transition: 'height 0.3s ease'
                                }}
                            />
                            <span style={{ fontSize: '0.6rem', color: 'var(--text-dim)' }}>{h % 3 === 0 ? h : ''}</span>
                        </div>
                    );
                })}
            </div>
        );
    };

    // 2. Week View (Last 7 Days)
    const renderWeekHeatmap = () => {
        const dates = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            dates.push(d);
        }

        return (
            <div style={{ display: 'flex', gap: '8px', height: '120px', alignItems: 'center', justifyContent: 'center' }}>
                {dates.map((date, idx) => {
                    const k = date.toISOString().split('T')[0];
                    const val = heatmapData[k] || 0;
                    const dayName = date.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', { weekday: 'short' });

                    return (
                        <div key={k} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                            <div
                                title={`${k}: ${(val / 60).toFixed(0)} m`}
                                style={{
                                    width: '40px',
                                    height: '40px',
                                    background: getColorLevel(val),
                                    borderRadius: '0px',
                                    border: `1px solid ${UIcolor.基础色.灰.七级}`
                                }}
                            />
                            <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>{dayName}</span>
                        </div>
                    );
                })}
            </div>
        );
    };

    // 3. Month View (Calendar Grid)
    const renderMonthHeatmap = () => {
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const firstDay = new Date(year, month, 1).getDay(); // 0=Sun

        const grid = [];
        // Padding
        for (let i = 0; i < firstDay; i++) grid.push(null);
        // Days
        for (let i = 1; i <= daysInMonth; i++) grid.push(new Date(year, month, i));

        return (
            <div style={{ margin: '0 auto', maxWidth: '400px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '8px' }}>
                    {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                        <div key={i} style={{ textAlign: 'center', fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-dim)' }}>{d}</div>
                    ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
                    {grid.map((date, idx) => {
                        if (!date) return <div key={idx} />;
                        const k = date.toISOString().split('T')[0];
                        const val = heatmapData[k] || 0;
                        return (
                            <div
                                key={k}
                                title={`${k}: ${(val / 60).toFixed(0)} m`}
                                style={{
                                    aspectRatio: '1',
                                    background: getColorLevel(val),
                                    borderRadius: '0px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '0.7rem',
                                    color: val > 3600 ? UIcolor.基础色.纯白 : UIcolor.基础色.纯黑,
                                    fontWeight: 700
                                }}
                            >
                                {date.getDate()}
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    };

    // 4. Year View (Original)
    const renderYearHeatmap = () => {
        // We need to group by months to add borders or spacing
        // Simplest "Monthly Border" simulation: Add margin-right to the last week of a month
        // But the grid is column-based (vertical weeks). 
        // We can just rely on the existing grid and maybe add a tooltip or better spacing.
        // User asked for "shallow border for each month". 
        // Implementation: Add a container style change? No, it's a single grid.
        // We'll stick to the standard year grid for now but ensure it renders correctly.

        return (
            <div style={{
                display: 'grid',
                gridTemplateRows: 'repeat(7, 10px)',
                gridAutoFlow: 'column',
                gap: '3px',
                height: '100px',
                overflowX: 'auto',
                paddingBottom: '4px'
            }}>
                {calendarGrid.map((date, idx) => {
                    if (!date) return <div key={idx} style={{ width: '10px', height: '10px' }}></div>;
                    const k = date.toISOString().split('T')[0];
                    const val = heatmapData[k] || 0;
                    const h = Math.floor(val / 3600);
                    const m = Math.floor((val % 3600) / 60);
                    const title = `${k}: ${h}h ${m} m`;

                    // Month Border Logic: If this day is the 1st of a month, maybe highlight?
                    // Or we just rely on standard look.
                    // Let's add a subtle border color if it's the start of a month?
                    const isFirst = date.getDate() === 1;

                    return (
                        <div
                            key={k}
                            title={title}
                            style={{
                                width: '10px',
                                height: '10px',
                                background: getColorLevel(val),
                                borderRadius: '0px',
                                border: isFirst ? `1px solid ${UIcolor.基础色.纯黑}` : (val > 0 ? `1px solid ${UIcolor.基础色.灰.七级}` : 'none'),
                                opacity: isFirst ? 1 : 0.9
                            }}
                        />
                    );
                })}
            </div>
        );
    }


    const renderHeatmap = () => (
        <div className="brutalist-card" style={{ padding: '24px', overflowX: 'auto', minHeight: '220px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                <h3 style={{ fontWeight: 800 }}>{t.activityHeatmap} ({heatmapMode.toUpperCase()})</h3>

                {/* TimeTabs for Statistics */}
                <div className="time-tabs-container" style={{ width: '280px', height: '36px', pointerEvents: 'auto', zIndex: 10, position: 'relative' }}>
                    <div className="time-tabs" style={{ display: 'flex', width: '100%', height: '100%', borderRadius: 0 }}>
                        {['day', 'week', 'month', 'year'].map(range => (
                            <button
                                key={range}
                                style={{ flex: 1, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'auto' }}
                                className={heatmapMode === range ? 'active' : ''}
                                onClick={() => setHeatmapMode(range)}
                            >
                                {t[range] || range.charAt(0).toUpperCase() + range.slice(1)}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            <div style={{ marginTop: '10px' }}>
                {heatmapMode === 'day' && renderDayHeatmap()}
                {heatmapMode === 'week' && renderWeekHeatmap()}
                {heatmapMode === 'month' && renderMonthHeatmap()}
                {heatmapMode === 'year' && renderYearHeatmap()}
            </div>

            {/* Legend */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', marginTop: '16px', color: UIcolor.文字.次, justifyContent: 'flex-end' }}>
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
            {renderHeatmap()}

            <div className="charts-row" style={{ marginTop: '20px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                {/* Bar Chart - Top Apps */}
                <div className="chart-card" style={{ height: '350px', padding: '20px', background: 'var(--bg-secondary)', border: '3px solid var(--border-color)', boxShadow: '4px 4px 0 var(--border-color)' }}>
                    <h4 style={{ margin: '0 0 20px 0', fontWeight: 800 }}>{t.topApps || 'Top Apps'}</h4>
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
                                width={100}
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

                <div className="chart-card" style={{ height: '350px', padding: '20px', background: 'var(--bg-secondary)', border: '3px solid var(--border-color)', boxShadow: '4px 4px 0 var(--border-color)' }}>
                    <h4 style={{ margin: '0 0 20px 0', fontWeight: 800 }}>{t.trends || 'Trends'}</h4>
                    <ResponsiveContainer width="100%" height="90%">
                        <LineChart
                            data={safeStats.trend || []}
                            margin={{ top: 10, right: 10, left: 10, bottom: 10 }}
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
                                <Line key={cat.id} type="monotone" dataKey={cat.id} stroke={cat.color} strokeWidth={2} dot={false} />
                            ))}
                            <Line type="monotone" dataKey="Unclassified" stroke={COLORS.Unclassified || '#94a3b8'} strokeWidth={2} dot={false} />
                        </LineChart>
                    </ResponsiveContainer>
                </div>

                <div className="chart-card" style={{ height: '350px', padding: '20px', background: 'var(--bg-secondary)', border: '3px solid var(--border-color)', boxShadow: '4px 4px 0 var(--border-color)', gridColumn: 'span 2' }}>
                    <h4 style={{ margin: '0 0 20px 0', fontWeight: 800 }}>{t.radar || 'Radar'}</h4>
                    <ResponsiveContainer width="100%" height="90%">
                        <RadarChart outerRadius="65%" data={radarData}>
                            <PolarGrid stroke={UIcolor.基础色.纯黑} strokeWidth={1} />
                            <PolarAngleAxis dataKey="subject" tick={{ fill: UIcolor.基础色.纯黑, fontSize: 11, fontWeight: 800 }} />
                            <PolarRadiusAxis angle={30} domain={[0, 'auto']} tick={false} axisLine={false} />
                            <Radar
                                name="Duration"
                                dataKey="A"
                                stroke="var(--accent-primary)"
                                strokeWidth={2}
                                fill="var(--accent-primary)"
                                fillOpacity={0.6}
                                isAnimationActive={true}
                                animationDuration={400}
                            />
                        </RadarChart>
                    </ResponsiveContainer>
                </div>
            </div >
        </div >
    );
};

export default Statistics;
