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
import { BarChart3 } from 'lucide-react';
import { UIcolor } from '../UIcolor';

const formatDuration = (minutes) => {
    if (!minutes) return '0m';
    const h = Math.floor(minutes / 60);
    const m = Math.floor(minutes % 60);
    if (h === 0) return `${m}m`;
    return `${h}h ${m}m`;
};

const Dashboard = ({ stats, timeRange, setTimeRange, t, categories, onSetCategory, contextMenu, setContextMenu, selectedDate, setSelectedDate }) => {
    // 加载显示限制设置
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
    // 根据分类生成颜色映射
    const COLORS = useMemo(() => {
        const map = { Unclassified: '#94a3b8' };
        if (categories && Array.isArray(categories)) {
            categories.forEach(c => map[c.id] = c.color);
        }
        // 如果需要，为旧键名提供后备
        map['Dev'] = map['dev'] || UIcolor.基础色.绿.主;
        map['Work'] = map['work'] || UIcolor.基础色.红.主;
        map['Entertainment'] = map['entertainment'] || UIcolor.基础色.黄.主;
        return map;
    }, [categories]);

    // Helper to get category NAME from ID
    const getCategoryName = (catId) => {
        if (!catId || catId === 'Unclassified') return t.unclassified || '未分类';
        const cat = categories?.find(c => c.id === catId);
        return cat?.name || catId;
    };

    const radarData = useMemo(() => {
        const catsMap = stats.categories || {};
        // 使用自定义分类列表
        const baseCategories = (categories && categories.length > 0)
            ? categories
            : [{ id: 'Unclassified', name: '未分类' }];

        return baseCategories.map(cat => {
            // Use category ID to look up value, but display category NAME
            // Handle case mismatch (e.g. 'work' in categories vs 'Work' in stats)
            let value = catsMap[cat.id];

            if (value === undefined && cat.id) {
                // Try case-insensitive lookup
                const matchKey = Object.keys(catsMap).find(k => k.toLowerCase() === cat.id.toLowerCase());
                if (matchKey) {
                    value = catsMap[matchKey];
                }

                // Fallback: Try mapping common English aliases to Chinese inputs if any
                // (Optional: specifically for Tai migration scenarios)
                if (value === undefined) {
                    if ((cat.id === '工作' || cat.name === '工作') && catsMap['Work']) value = catsMap['Work'];
                    if ((cat.id === '娱乐' || cat.name === '娱乐') && catsMap['Entertainment']) value = catsMap['Entertainment'];
                    if ((cat.id === '开发' || cat.name === '开发') && catsMap['Dev']) value = catsMap['Dev'];
                }
            }

            return {
                subject: cat.name, // Display NAME, not ID
                A: value || 0,
                fullMark: Math.max(...Object.values(catsMap), 1)
            };
        });
    }, [stats.categories, categories]);

    const handleContextMenu = (e, processName) => {
        e.preventDefault();

        // 估算菜单高度: 标题 (~35px) + 项目 (分类数 * ~40px) + 内边距 (~20px)
        const catCount = (categories && categories.length) || 3;
        const estimatedHeight = 35 + (catCount * 42) + 20;

        let x = e.clientX;
        let y = e.clientY;

        // 边界检查 Y: 如果菜单超出屏幕，则向上打开（从光标左下角）
        if (y + estimatedHeight > window.innerHeight) {
            y = e.clientY - estimatedHeight;
        }

        // 边界检查 X: 如果太靠近右边缘，则向左移动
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
            {/* Row 1: Title + Controls 同一行 */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                {/* 左侧：标题 */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <BarChart3 size={28} strokeWidth={2.5} />
                    <h1 style={{ margin: 0, fontSize: '1.8rem', fontWeight: 700, lineHeight: 1 }}>{t.dashboard}</h1>
                </div>

                {/* 右侧：控件 */}
                <div style={{ display: 'flex', gap: '12px', height: '44px' }}>
                    {/* DatePicker Container - Fixed Width */}
                    <div style={{ width: '140px', flexShrink: 0, display: 'flex' }}>
                        <DatePicker
                            mode={timeRange}
                            value={selectedDate}
                            onChange={setSelectedDate}
                            t={t}
                            style={{ width: '100%', height: '100%' }}
                        />
                    </div>

                    {/* TimeTabs Container */}
                    <div className="time-tabs-container" style={{ display: 'flex' }}>
                        <div className="time-tabs" style={{ display: 'flex', height: '100%', borderRadius: 0 }}>
                            {['day', 'week', 'month', 'year'].map(range => (
                                <button
                                    key={range}
                                    style={{ padding: '0 16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                    className={timeRange === range ? 'active' : ''}
                                    onClick={() => setTimeRange(range)}
                                >
                                    {t[range] || range.charAt(0).toUpperCase() + range.slice(1)}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* Main Grid Layout */}
            <div className="dashboard-layout" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.2fr', gap: '20px' }}>

                {/* Row 1: Stats Cards - 三个卡片并排 */}

                {/* Card 1: Focus Time */}
                <div className="stat-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '24px', padding: '0 24px', background: 'var(--基础色-蓝-主)', height: '140px' }}>
                    <h3 style={{ fontSize: '2.2rem', margin: 0, opacity: 1, fontWeight: 500 }}>{t.totalFocus}</h3>
                    <p className="big-num" style={{ fontSize: '2.5rem', margin: 0 }}>
                        {Math.floor((stats.total || 0) / 3600)}<span style={{ fontSize: '1.2rem', margin: '0 4px', fontWeight: 600 }}>h</span>
                        {Math.floor(((stats.total || 0) % 3600) / 60)}<span style={{ fontSize: '1.2rem', marginLeft: '4px', fontWeight: 600 }}>m</span>
                    </p>
                </div>


                {/* Card 2: Counts */}
                <div className="stat-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '24px', background: 'var(--基础色-红-主)', height: '140px' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                        <h3 style={{ fontSize: '2.2rem', margin: 0, opacity: 1, fontWeight: 500 }}>{t.appsCount || '应用'}</h3>
                        <p className="big-num" style={{ fontSize: '2.5rem', margin: 0 }}>{stats.stats?.length || 0}</p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                        <h3 style={{ fontSize: '2.2rem', margin: 0, opacity: 1, fontWeight: 500 }}>{t.webCount || '网站'}</h3>
                        <p className="big-num" style={{ fontSize: '2.5rem', margin: 0 }}>{stats.webCount || 0}</p>
                    </div>
                </div>

                {/* Card 3: Top App Hero */}
                <div className="stat-card" style={{ padding: '0', display: 'flex', overflow: 'hidden', position: 'relative', background: 'var(--基础色-黄-主)', height: '140px' }}>
                    {stats.stats && stats.stats.length > 0 ? (() => {
                        const topApp = stats.stats[0];
                        return (
                            <div style={{ display: 'flex', alignItems: 'center', width: '100%', height: '100%', padding: '0 24px' }}>
                                {/* 图标容器 */}
                                <div style={{
                                    width: '56px', height: '56px', background: '#000', display: 'flex',
                                    alignItems: 'center', justifyContent: 'center', marginRight: '16px',
                                    flexShrink: 0
                                }}>
                                    <AppIcon processName={topApp.process_name} path={topApp.path} category={topApp.category} colors={COLORS} categories={categories} size={32} iconColor="#fff" style={{ filter: 'invert(1)' }} />
                                </div>
                                <div style={{ flex: 1 }}>
                                    <span style={{ fontSize: '1.1rem', fontWeight: 700, display: 'block' }}>{topApp.process_name}</span>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
                                    <span style={{ fontSize: '0.65rem', fontWeight: 800, opacity: 0.6 }}>{t.topActivity || '最长专注'}</span>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <span className="app-tag" style={{ background: COLORS[topApp.category] || COLORS.Unclassified, border: '1px solid #000', fontSize: '0.75rem', padding: '2px 8px' }}>
                                            {getCategoryName(topApp.category)}
                                        </span>
                                        <span style={{
                                            border: '1px solid #000', padding: '2px 8px', fontSize: '0.8rem', fontWeight: 700,
                                            background: 'transparent'
                                        }}>
                                            {formatDuration(Math.floor(topApp.total_duration / 60))}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        );
                    })() : (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', opacity: 0.5, fontWeight: 700 }}>{t.noData || 'No Data'}</div>
                    )}
                </div>
                {/* Row 3: Charts */}
                {/* Chart 1: Time Distribution (Span 2) */}
                <div className="chart-card" style={{ height: '350px', gridColumn: 'span 2', minHeight: '350px', position: 'relative' }}>
                    <h4>{t.timeDist}</h4>
                    <ResponsiveContainer width="100%" height={280}>
                        <BarChart data={stats.trend || []} margin={{ top: 10, right: 10, left: 0, bottom: 20 }}>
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
                                    background: 'var(--bg-secondary)',
                                    borderRadius: '8px',
                                    border: `2px solid ${UIcolor.基础色.纯黑}`,
                                    boxShadow: `4px 4px 0 ${UIcolor.基础色.纯黑}`
                                }}
                                itemStyle={{ fontWeight: 700 }}
                                formatter={(value, name) => {
                                    // Translate category ID to name
                                    const cat = categories?.find(c => c.id === name);
                                    return [value, cat?.name || (name === 'Unclassified' ? '未分类' : name)];
                                }}
                            />
                            {categories && categories.map(cat => (
                                <Bar key={cat.id} dataKey={cat.id} stackId="a" fill={cat.color} stroke="#000" strokeWidth={1} />
                            ))}
                            <Bar dataKey="Unclassified" stackId="a" fill={COLORS.Unclassified || '#94a3b8'} stroke="#000" strokeWidth={1} />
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

                {/* Chart 2: Energy Radar (Span 1 - Aligns with Top App) */}
                <div className="chart-card" style={{ height: '350px', gridColumn: 'span 1', minHeight: '350px', position: 'relative' }}>
                    <h4>{t.energyRadar}</h4>
                    <ResponsiveContainer width="100%" height={280}>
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
            </div>

            <div className="list-card">
                <div className="list-header">
                    <span>{t.activityList}</span>
                    <span style={{ fontSize: '0.7rem', fontWeight: 600, opacity: 0.6 }}>{t.tagHint}</span>
                </div>
                <div className="list-content">
                    {stats.stats && stats.stats.slice(0, settings.general.moreDisplayCount || 10).map((item, idx) => (
                        <div key={idx} className="app-item" onContextMenu={(e) => handleContextMenu(e, item.process_name)}>
                            <div className="app-info">
                                <AppIcon processName={item.process_name} path={item.path} category={item.category} colors={COLORS} categories={categories} size={42} />
                                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                                    <span className="app-name text-ellipsis" style={{ width: '100%' }}>{item.process_name}</span>
                                    <span style={{ display: 'flex', gap: '6px' }}>
                                        <span className="app-tag" style={{ background: COLORS[item.category] || COLORS.Unclassified }}>
                                            {getCategoryName(item.category)}
                                        </span>
                                    </span>
                                </div>
                            </div>
                            <span className="app-duration">{formatDuration(Math.floor(item.total_duration / 60))}</span>
                        </div>
                    ))}
                </div>
            </div>

            {/* 上下文菜单 */}
            {
                contextMenu && (
                    <div
                        className="context-menu"
                        style={{
                            position: 'fixed',
                            top: contextMenu.y,
                            left: contextMenu.x,
                            background: 'var(--bg-secondary)',
                            border: `2px solid ${UIcolor.基础色.纯黑}`,
                            borderRadius: '0px',
                            boxShadow: `5px 5px 0 0 ${UIcolor.基础色.纯黑}`,
                            padding: '8px',
                            zIndex: 9999,
                            minWidth: '150px'
                        }}
                    >
                        <div style={{ fontWeight: 700, fontSize: '0.75rem', padding: '8px', opacity: 0.6 }}>{t.setCategory || 'Set Category'}</div>
                        {/* 默认的"未分类"选项 */}
                        <button
                            onClick={() => onSetCategory(contextMenu.processName, 'Unclassified')}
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
                            <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#94a3b8', border: `2px solid ${UIcolor.基础色.纯黑}` }} />
                            {t.unclassified || '未分类'}
                        </button>
                        {categories && categories.filter(cat => cat.id !== 'Unclassified').map(cat => (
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
                                <div style={{ width: 12, height: 12, borderRadius: '50%', background: cat.color, border: `2px solid ${UIcolor.基础色.纯黑}` }} />
                                {cat.name}
                            </button>
                        ))}
                    </div>
                )
            }
        </div >
    );
};

export default Dashboard;
