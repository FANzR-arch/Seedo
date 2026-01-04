/*
[INPUT]  ：stats (统计数据对象), timeRange (时间范围), categories (分类配置), t (翻译字典)
[OUTPUT] ：Dashboard UI 组件，包含统计卡片、时间分布图表、雷达图与活动列表
[POS]    ：主视图组件，由 App.jsx 调用，负责展示用户的时间追踪数据
[DECISION]：使用 Recharts 进行数据可视化，支持自定义分类颜色映射与降级显示逻辑
*/
import React, { useMemo, useState, useEffect } from 'react';
import {
    BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
    Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis
} from 'recharts';
import AppIcon from './ui/AppIcon';
import DatePicker from './ui/DatePicker';

const formatDuration = (minutes) => {
    if (!minutes) return '0m';
    const h = Math.floor(minutes / 60);
    const m = Math.floor(minutes % 60);
    if (h === 0) return `${m}m`;
    return `${h}h ${m}m`;
};

const Dashboard = ({ stats, timeRange, setTimeRange, t, categories, onSetCategory, contextMenu, setContextMenu, selectedDate, setSelectedDate }) => {
    // Load settings for display limits
    const [settings, setSettings] = useState({ general: { topDisplayCount: 5, moreDisplayCount: 10 } });

    useEffect(() => {
        const loadSettings = async () => {
            if (window.electronAPI) {
                const data = await window.electronAPI.getSettings();
                setSettings(data);
            }
        };
        loadSettings();
    }, []);
    // Generate color map from categories
    const COLORS = useMemo(() => {
        const map = { Unclassified: '#94a3b8' };
        if (categories && Array.isArray(categories)) {
            categories.forEach(c => map[c.id] = c.color);
        }
        // Fallback for legacy keys if needed
        map['Dev'] = map['dev'] || '#a7f3d0';
        map['Work'] = map['work'] || '#fde68a';
        map['Entertainment'] = map['entertainment'] || '#fbcfe8';
        return map;
    }, [categories]);

    const radarData = useMemo(() => {
        const catsMap = stats.categories || {};
        // Use custom categories list for stable keys/order
        const baseCategories = (categories && categories.length > 0)
            ? categories.map(c => c.id)
            : ['dev', 'work', 'entertainment', 'social', 'other'];

        return baseCategories.map(catId => ({
            subject: t[catId.toLowerCase()] || catId,
            A: catsMap[catId] || 0,
            fullMark: Math.max(...Object.values(catsMap), 1)
        }));
    }, [stats.categories, categories, t]);

    const handleContextMenu = (e, processName) => {
        e.preventDefault();

        // Estimate menu height: Title (~35px) + Items (Categories * ~40px) + Padding (~20px)
        const catCount = (categories && categories.length) || 3;
        const estimatedHeight = 35 + (catCount * 42) + 20;

        let x = e.clientX;
        let y = e.clientY;

        // Boundary Check Y: If menu goes off-screen, open it upwards (from bottom-left of cursor)
        if (y + estimatedHeight > window.innerHeight) {
            y = e.clientY - estimatedHeight;
        }

        // Boundary Check X: If too close to right edge, shift left
        const estimatedWidth = 180;
        if (x + estimatedWidth > window.innerWidth) {
            x = window.innerWidth - estimatedWidth - 10;
        }

        setContextMenu({
            x,
            y,
            processName
        });
    };

    return (
        <div className="dashboard-grid" onClick={() => setContextMenu && setContextMenu(null)}>
            {/* Date Picker & Time Range Switcher */}
            <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', alignItems: 'center' }}>
                <DatePicker
                    mode={timeRange}
                    value={selectedDate}
                    onChange={setSelectedDate}
                    t={t}
                />

                {/* Time Range Switcher - Grouped Frame (Synced Style) */}
                <div className="time-tabs" style={{ marginLeft: 'auto' }}>
                    {['day', 'week', 'month', 'year'].map(range => (
                        <button
                            key={range}
                            className={timeRange === range ? 'active' : ''}
                            onClick={() => setTimeRange(range)}
                        >
                            {t[range] || range.charAt(0).toUpperCase() + range.slice(1)}
                        </button>
                    ))}
                </div>
            </div>


            <div className="stats-grid">
                <div className="stat-card">
                    <h3>{t.totalFocus}</h3>
                    <p className="big-num">
                        {Math.floor((stats.total || 0) / 3600)}<span style={{ fontSize: '1rem' }}>h</span> {Math.floor(((stats.total || 0) % 3600) / 60)}<span style={{ fontSize: '1rem' }}>m</span>
                    </p>
                </div>
                <div className="stat-card">
                    <h3>{t.appsActive}</h3>
                    <p className="big-num">{stats.stats?.length || 0}</p>
                </div>

                {/* Top Apps Card with Scroll - Positioned in stats-grid */}
                <div className="stat-card" style={{ gridColumn: 'span 1', padding: '16px 20px' }}>
                    <h3 style={{ marginBottom: '8px', fontWeight: 800, fontSize: '0.9rem' }}>{t.topActivity}</h3>
                    <div className="top-apps-scroll" style={{ maxHeight: '110px', overflowY: 'auto', paddingRight: '4px' }}>
                        {stats.stats && stats.stats.slice(0, settings.general.topDisplayCount || 5).map((item, idx) => (
                            <div key={idx} className="app-item" onContextMenu={(e) => handleContextMenu(e, item.process_name)} style={{ marginBottom: '4px', padding: '6px 4px', borderBottom: idx < (settings.general.topDisplayCount || 5) - 1 ? '1px solid rgba(0,0,0,0.1)' : 'none' }}>
                                <div className="app-info" style={{ gap: '8px' }}>
                                    <AppIcon processName={item.process_name} category={item.category} colors={COLORS} categories={categories} size={28} />
                                    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                                        <span className="app-name text-ellipsis" style={{ width: '100%', fontSize: '0.8rem', fontWeight: 700 }}>{item.process_name}</span>
                                        <span style={{ display: 'flex', gap: '4px' }}>
                                            <span className="app-tag" style={{ background: COLORS[item.category] || COLORS.Unclassified, fontSize: '0.6rem', padding: '1px 6px', border: '1px solid #000' }}>
                                                {t[item.category?.toLowerCase()] || item.category || t.unclassified}
                                            </span>
                                        </span>
                                    </div>
                                </div>
                                <span className="app-duration" style={{ fontSize: '0.75rem', fontWeight: 700 }}>{formatDuration(Math.floor(item.total_duration / 60))}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            <div className="charts-row">
                <div className="chart-card" style={{ height: '350px' }}>
                    <h4>{t.timeDist}</h4>
                    <ResponsiveContainer width="100%" height="90%">
                        <BarChart data={stats.trend || []} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                            <XAxis dataKey="label" stroke="var(--text-main)" fontSize={10} tickLine={false} axisLine={false} fontWeight={700} />
                            {/* Hide Y Axis Labels/Line per user request */}
                            <YAxis width={0} stroke="none" />
                            <Tooltip
                                contentStyle={{
                                    background: 'var(--bg-secondary)',
                                    borderRadius: '8px',
                                    border: '2px solid #000',
                                    boxShadow: '4px 4px 0 #000'
                                }}
                                itemStyle={{ fontWeight: 700 }}
                            />
                            {categories && categories.map(cat => (
                                <Bar key={cat.id} dataKey={cat.id} stackId="a" fill={cat.color} stroke="#000" strokeWidth={1} />
                            ))}
                            {/* Fallback bars if categories logic is mixed */}
                            {!categories && (
                                <>
                                    <Bar dataKey="Dev" stackId="a" fill={COLORS.Dev} stroke="#000" strokeWidth={1} />
                                    <Bar dataKey="Work" stackId="a" fill={COLORS.Work} stroke="#000" strokeWidth={1} />
                                    <Bar dataKey="Entertainment" stackId="a" fill={COLORS.Entertainment} stroke="#000" strokeWidth={1} />
                                </>
                            )}
                        </BarChart>
                    </ResponsiveContainer>
                </div>
                <div className="chart-card" style={{ height: '350px' }}>
                    <h4>{t.energyRadar}</h4>
                    <ResponsiveContainer width="100%" height="90%">
                        <RadarChart outerRadius="65%" data={radarData}>
                            <PolarGrid stroke="#000" strokeWidth={1} />
                            <PolarAngleAxis dataKey="subject" tick={{ fill: '#000', fontSize: 11, fontWeight: 800 }} />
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
                            {/* Fix radar scaling */}

                        </RadarChart>
                    </ResponsiveContainer>
                </div>
            </div>

            <div className="list-card">
                <div className="list-header">
                    <span>{t.activityList}</span>
                    <span style={{ fontSize: '0.7rem', fontWeight: 600, opacity: 0.6 }}>{t.tagHint}</span>
                </div>
                <div style={{ paddingBottom: '16px', maxHeight: '400px', overflowY: 'auto' }}>
                    {stats.stats && stats.stats.slice(0, settings.general.moreDisplayCount || 10).map((item, idx) => (
                        <div key={idx} className="app-item" onContextMenu={(e) => handleContextMenu(e, item.process_name)}>
                            <div className="app-info">
                                <AppIcon processName={item.process_name} category={item.category} colors={COLORS} categories={categories} size={42} />
                                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                                    <span className="app-name text-ellipsis" style={{ width: '100%' }}>{item.process_name}</span>
                                    <span style={{ display: 'flex', gap: '6px' }}>
                                        <span className="app-tag" style={{ background: COLORS[item.category] || COLORS.Unclassified }}>
                                            {t[item.category?.toLowerCase()] || item.category || t.unclassified}
                                        </span>
                                    </span>
                                </div>
                            </div>
                            <span className="app-duration">{formatDuration(Math.floor(item.total_duration / 60))}</span>
                        </div>
                    ))}
                </div>
            </div>

            {/* Context Menu */}
            {contextMenu && (
                <div
                    className="context-menu"
                    style={{
                        position: 'fixed',
                        top: contextMenu.y,
                        left: contextMenu.x,
                        background: 'var(--bg-secondary)',
                        border: '2px solid #000',
                        borderRadius: '8px',
                        boxShadow: '4px 4px 0 #000',
                        padding: '8px',
                        zIndex: 9999,
                        minWidth: '150px'
                    }}
                >
                    <div style={{ fontWeight: 700, fontSize: '0.75rem', padding: '8px', opacity: 0.6 }}>{t.setCategory || 'Set Category'}</div>
                    {categories && categories.map(cat => (
                        <button
                            key={cat.id}
                            onClick={() => onSetCategory(contextMenu.processName, cat.id)}
                            style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '10px 12px',
                                border: 'none',
                                background: 'transparent',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                fontWeight: 700,
                                fontSize: '0.9rem'
                            }}
                            className="context-menu-item"
                        >
                            <div style={{ width: 12, height: 12, borderRadius: '50%', background: cat.color, border: '2px solid #000' }} />
                            {cat.name}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

export default Dashboard;
