/*
[INPUT]  ：stats (统计数据对象), timeRange (时间范围), categories (分类配置), t (翻译字典)
[OUTPUT] ：Dashboard UI 组件，包含统计卡片、时间分布图表、雷达图与活动列表
[POS]    ：主视图组件，由 App.jsx 调用，负责展示用户的时间追踪数据
[DECISION]：使用 Recharts 进行数据可视化，支持自定义分类颜色映射与降级显示逻辑
*/
import React, { useMemo, useState, useEffect } from 'react';
import {
    BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
    Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
    PieChart, Pie, Cell, Sector
} from 'recharts';
import DailyIntentWidget from './DailyIntentWidget';
import AppIcon from './ui/AppIcon';
import DetailedActivityList from './DetailedActivityList';
import DatePicker from './ui/DatePicker';
import { BarChart3, Clock, Users, Globe, TrendingUp, TrendingDown, LayoutGrid, Hourglass, List, Activity } from 'lucide-react';
import { UIcolor } from '../UIcolor';

const formatDuration = (minutes) => {
    if (!minutes) return '0m';
    const h = Math.floor(minutes / 60);
    const m = Math.floor(minutes % 60);
    if (h === 0) return `${m}m`;
    return `${h}h ${m}m`;
};

// Helper to determine if it's a website
const isWeb = (item) => {
    // If it has a path, it's likely a desktop app (e.g. "C:\Program Files...")
    // If path is null OR process_name looks like a domain, it's web.
    // Simple domain check: contains dot, no space, no backslash
    const name = item.process_name || '';
    if (item.path) return false;
    return name.includes('.') && !name.includes(' ') && !name.endsWith('.exe');
};

const Dashboard = ({ stats, timeRange, setTimeRange, t, lang, categories, onSetCategory, contextMenu, setContextMenu, selectedDate, setSelectedDate }) => {
    // 监听窗口缩放状态，用于动态禁用动画
    const [isResizing, setIsResizing] = useState(false);
    useEffect(() => {
        let timer;
        const handleResize = () => {
            setIsResizing(true);
            clearTimeout(timer);
            timer = setTimeout(() => setIsResizing(false), 200); // 停止缩放 200ms 后恢复动画
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // 加载显示限制设置
    // 加载显示限制设置 (Backend setting sync temporarily disabled in v2)
    const [settings] = useState({ general: { topDisplayCount: 5, moreDisplayCount: 10 } });

    // [Task 2.1] 详细活动列表模态框控制状态
    const [showDetailedList, setShowDetailedList] = useState(false);
    // [Task TimeCard] Toggle for Total Run Time vs Focus Time
    const [showTotalTime, setShowTotalTime] = useState(false);

    // API cleanup: removed dead settings loader

    const dateStr = useMemo(() => {
        if (!selectedDate) return '';
        const d = selectedDate instanceof Date ? selectedDate : new Date(selectedDate);
        const offset = d.getTimezoneOffset() * 60000;
        return (new Date(d.getTime() - offset)).toISOString().split('T')[0];
    }, [selectedDate]);

    // 根据分类生成颜色映射
    const COLORS = useMemo(() => {
        const NEUTRAL_GRAY = 'var(--gray-7)'; // Low-noise 灰色
        const map = { Unclassified: NEUTRAL_GRAY, '未分类': NEUTRAL_GRAY };

        if (categories && Array.isArray(categories)) {
            // 为每个分类创建颜色映射，同时使用 ID 和名称作为 key
            categories.forEach(c => {
                // 使用分类的原色，不再使用 Top 3 降噪策略
                map[c.id] = c.color;
                map[c.name] = c.color; // 同时使用名称作为 key
            });
        }

        // 后备颜色（如果没有自定义分类）
        map['Dev'] = map['Dev'] || UIcolor.基础色.绿.主;
        map['Work'] = map['Work'] || UIcolor.基础色.红.主;
        map['Entertainment'] = map['Entertainment'] || UIcolor.基础色.黄.主;
        map['Offline'] = map['Offline'] || '#9CA3AF'; // Ensure Offline has a color

        return map;
    }, [categories, stats.categories]);

    const processedStats = useMemo(() => {
        if (!stats.stats) return { appCount: 0, webCount: 0 };
        const web = stats.stats.filter(s => isWeb(s));
        const app = stats.stats.filter(s => !isWeb(s));
        return {
            appCount: app.length,
            webCount: web.length
        };
    }, [stats.stats]);

    // Sort stats by duration desc to ensure 'Top Activity' is always the actual longest one
    // Sort stats by duration desc to ensure 'Top Activity' is always the actual longest one
    const sortedStats = useMemo(() => {
        if (!stats.stats || !Array.isArray(stats.stats)) return [];
        // Ensure we calculate using total_duration which is in SECONDS
        return [...stats.stats].sort((a, b) => (b.total_duration || 0) - (a.total_duration || 0));
    }, [stats.stats]);

    // Pre-process trend data to re-format labels based on current language
    const processedTrend = useMemo(() => {
        if (!stats.trend) return [];

        // Weekday names for re-formatting
        const weekdaysEn = [t.monday || 'Mon', t.tue || 'Tue', t.wed || 'Wed', t.thu || 'Thu', t.fri || 'Fri', t.sat || 'Sat', t.sun || 'Sun'];
        const weekdaysZh = [t.mon, t.tue, t.wed, t.thu, t.fri, t.sat, t.sun];
        const monthsEn = [t.jan, t.feb, t.mar, t.apr, t.may, t.jun, t.jul, t.aug, t.sep, t.oct, t.nov, t.dec];
        const monthsZh = [t.jan, t.feb, t.mar, t.apr, t.may, t.jun, t.jul, t.aug, t.sep, t.oct, t.nov, t.dec];

        return stats.trend.map(item => {
            const newItem = { ...item };
            const label = newItem.label || '';

            if (timeRange === 'week') {
                // Backend returns "周一" (Hardcoded Chinese) or YYYY-MM-DD
                const zhWeekIdx = weekdaysZh.indexOf(label);
                if (zhWeekIdx !== -1) {
                    newItem.label = lang === 'zh' ? weekdaysZh[zhWeekIdx] : weekdaysEn[zhWeekIdx];
                }
                // Fallback for raw dates if any
            } else if (timeRange === 'month') {
                // Backend returns "01", "02"
                if (/^\d+$/.test(label)) {
                    newItem.label = lang === 'zh' ? `${parseInt(label)}${t.dayUnit}` : label;
                }
            } else if (timeRange === 'year') {
                // Backend returns "1月"
                const zhMonthMatch = label.match(/^(\d{1,2})月$/);
                if (zhMonthMatch) {
                    const monthNum = parseInt(zhMonthMatch[1]) - 1;
                    newItem.label = lang === 'zh' ? monthsZh[monthNum] : monthsEn[monthNum];
                }
            }

            return newItem;
        });
    }, [stats.trend, lang, timeRange]);

    // Helper to get category NAME from ID
    const getCategoryName = (catId) => {
        if (!catId || catId === 'Unclassified') return t.unclassified || 'Unclassified';
        const cat = categories?.find(c => c.id === catId);
        return cat?.name || catId;
    };

    const radarData = useMemo(() => {
        const catsMap = stats.categories || {};
        // 使用自定义分类列表
        const baseCategories = (categories && categories.length > 0)
            ? categories
            : [{ id: 'Unclassified', name: t.unclassified || 'Unclassified' }];

        // 计算最大值，并设置一个基础偏移量（8% 的最大值），防止 0 值导致图案塌陷
        const rawMax = Math.max(...Object.values(catsMap), 0);
        const max = Math.max(rawMax, 1);
        const baseline = max * 0.08;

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
                if (value === undefined) {
                    if ((cat.id === '工作' || cat.name === '工作') && catsMap['Work']) value = catsMap['Work'];
                    if ((cat.id === '娱乐' || cat.name === '娱乐') && catsMap['Entertainment']) value = catsMap['Entertainment'];
                    if ((cat.id === '开发' || cat.name === '开发') && catsMap['Dev']) value = catsMap['Dev'];
                }
            }

            return {
                subject: cat.id === 'Unclassified' ? (t.unclassified || cat.name) : cat.name,
                A: (value || 0) + baseline,
                fullMark: max + baseline
            };
        });
    }, [stats.categories, categories, t.unclassified]);

    const pieData = useMemo(() => {
        const catDurations = stats.categories || {};
        const total = Object.values(catDurations).reduce((a, b) => a + b, 0);

        // Filter out zero values and map to data format
        const data = Object.entries(catDurations)
            .filter(([, value]) => value > 0)
            .map(([id, value]) => {
                const name = getCategoryName(id);
                // Use the simplified COLORS map (which might have grayed out non-top-3)
                // OR use original category colors for the Pie to be more colorful?
                // Let's stick to the context's COLORS for consistency with the rest of the dashboard
                const color = COLORS[id] || 'var(--gray-4)';
                return { name, value, color };
            })
            .sort((a, b) => b.value - a.value);

        return data;
    }, [stats.categories, COLORS, categories, t]);

    // Pie Chart Active State
    const [activeIndex, setActiveIndex] = useState(-1);
    const onPieEnter = (_, index) => {
        setActiveIndex(index);
    };
    const onPieLeave = () => {
        setActiveIndex(-1);
    };

    // Custom Tooltip Component for Pie Chart
    // 使用鼠标坐标，紧贴扇区外边缘弹出
    const CustomPieTooltip = ({ active, payload, coordinate }) => {
        if (!active || !payload || !payload.length || !coordinate) return null;

        const data = payload[0];
        const { x: mouseX, y: mouseY } = coordinate;

        // 获取图表容器（第三个 chart-card 是饼图）
        const chartCard = document.querySelectorAll('.chart-card')[2];
        if (!chartCard) return null;

        const cardRect = chartCard.getBoundingClientRect();

        // 图表中心坐标 (cx=49%, cy=45%, height=280px)
        const chartHeight = 280;
        const chartWidth = cardRect.width;
        const centerX = chartWidth * 0.49;
        const centerY = chartHeight * 0.45;

        // 计算鼠标相对于饼图中心的方向
        const dx = mouseX - centerX;
        const dy = mouseY - centerY;

        // 判断鼠标在哪个象限（相对于饼图中心）
        const isRight = dx >= 0;
        const isBottom = dy >= 0;

        // tooltip 紧贴鼠标位置，根据象限调整锚点使其向外弹出
        let transformX, transformY;

        if (isRight) {
            // 尝试向右 (W=140, Gap=15)
            if (mouseX + 155 > chartWidth) {
                transformX = 'calc(-100% - 15px)';
            } else {
                transformX = '15px';
            }
        } else {
            // 尝试向左
            if (mouseX - 155 < 0) {
                transformX = '15px';
            } else {
                transformX = 'calc(-100% - 15px)';
            }
        }

        if (isBottom) {
            // 尝试向下 (H=50, Gap=15, ChartH=280)
            if (mouseY + 65 > 280) {
                transformY = 'calc(-100% - 15px)';
            } else {
                transformY = '15px';
            }
        } else {
            // 尝试向上
            if (mouseY - 65 < 0) {
                transformY = '15px';
            } else {
                transformY = 'calc(-100% - 15px)';
            }
        }

        // Tooltip 样式 - 使用鼠标坐标
        const tooltipStyle = {
            position: 'absolute',
            left: `${mouseX}px`,
            top: `${mouseY}px`,
            transform: `translate(${transformX}, ${transformY})`,
            background: 'var(--bg-secondary)',
            borderRadius: '8px',
            border: `2px solid ${UIcolor.基础色.纯黑}`,
            boxShadow: `4px 4px 0 ${UIcolor.基础色.纯黑}`,
            padding: '8px 12px',
            fontWeight: 700,
            fontSize: '0.9rem',
            pointerEvents: 'none',
            zIndex: 1000,
            whiteSpace: 'nowrap'
        };

        return (
            <div style={tooltipStyle}>
                {data.name} : {formatDuration(Math.floor(data.value / 60))}
            </div>
        );
    };

    const renderActiveShape = (props) => {
        const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill } = props;
        return (
            <Sector
                cx={cx}
                cy={cy}
                innerRadius={innerRadius}
                outerRadius={outerRadius + 8}
                startAngle={startAngle}
                endAngle={endAngle}
                fill={fill}
                stroke="var(--bg-secondary)"
                strokeWidth={3}
            />
        );
    };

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

    // --- Chart Configuration ---
    // Pie Chart
    const pieCx = '49%'; // Horizontal Center
    const pieCy = '45%'; // Vertical Center (Slightly lowered to visual center)
    const pieInnerRadius = 55; // Size of hole
    const pieOuterRadius = 110; // Overall size

    // Radar Chart
    const radarCx = '51%';
    const radarCy = '45%';
    const radarRadius = '75%'; // Use percentage for responsive scaling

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

            {/* Daily Intent Widget */}
            <DailyIntentWidget
                date={dateStr} // Keep for daily compatibility
                timeRange={timeRange}
                selectedDate={selectedDate} // Pass full date object for calculation
                t={t}
                lang={lang}
            />

            {/* Row 1: Stats Cards - 三个卡片并排 */}
            <div className="dashboard-layout" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.2fr', gap: '20px' }}>


                {/* Card 1: Focus Time / Total Time Toggle */}
                <div
                    className="stat-card"
                    onClick={() => setShowTotalTime(prev => !prev)}
                    style={{ position: 'relative', overflow: 'hidden', padding: '0 20px', height: '120px', display: 'flex', alignItems: 'center', cursor: 'pointer' }}
                >
                    {/* 背景水印图标 (时钟) */}
                    <Clock size={100} style={{ position: 'absolute', right: '-10px', bottom: '-20px', opacity: 0.1, strokeWidth: 1 }} />

                    <div style={{ display: 'flex', alignItems: 'center', width: '100%', position: 'relative', zIndex: 1 }}>

                        {/* 1. 图标项 */}
                        <div style={{ width: '48px', height: '48px', background: 'var(--icon-box-bg)', border: '2px solid var(--icon-box-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginRight: '20px' }}>
                            {showTotalTime ? <Hourglass size={24} color="var(--icon-box-fg)" strokeWidth={2.5} /> : <Clock size={24} color="var(--icon-box-fg)" strokeWidth={2.5} />}
                        </div>

                        {/* 2. 主时长区 (靠左) */}
                        <div style={{ display: 'flex', flexDirection: 'column', alignSelf: 'flex-end', paddingBottom: '4px' }}>
                            <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px', opacity: 0.7 }}>
                                {showTotalTime ? (t.totalTime || 'Total Time') : (t.totalFocus || 'Focus Time')}
                            </div>
                            <div style={{ fontSize: '2.4rem', fontWeight: 900, fontFamily: 'var(--font-heading)', lineHeight: 0.9 }}>
                                {(() => {
                                    const val = showTotalTime ? (stats.total_run_time || stats.total) : (stats.total || 0);
                                    return (
                                        <>
                                            {Math.floor(val / 3600)}<span style={{ fontSize: '1rem', fontWeight: 600, marginLeft: '2px' }}>h</span>
                                            {' '}{Math.floor((val % 3600) / 60)}<span style={{ fontSize: '1rem', fontWeight: 600, marginLeft: '2px' }}>m</span>
                                        </>
                                    );
                                })()}
                            </div>
                        </div>

                        {/* 3. 副时长区 (居中偏右) */}
                        <div style={{ display: 'flex', flexDirection: 'column', alignSelf: 'flex-end', paddingBottom: '6px', marginLeft: '30px', opacity: 0.5 }}>
                            <div style={{ fontSize: '0.65rem', fontWeight: 700, marginBottom: '4px' }}>
                                {!showTotalTime ? (t.totalTime || 'Total Time') : (t.totalFocus || 'Focus Time')}
                            </div>
                            <div style={{ fontSize: '1.2rem', fontWeight: 800, fontFamily: 'var(--font-heading)', lineHeight: 1 }}>
                                {(() => {
                                    const val = !showTotalTime ? (stats.total_run_time || stats.total) : (stats.total || 0);
                                    return (
                                        <>
                                            {Math.floor(val / 3600)}<span style={{ fontSize: '0.75rem', fontWeight: 600, marginLeft: '1px' }}>h</span>
                                            {' '}{Math.floor((val % 3600) / 60)}<span style={{ fontSize: '0.75rem', fontWeight: 600, marginLeft: '1px' }}>m</span>
                                        </>
                                    );
                                })()}
                            </div>
                        </div>

                        {/* 4. 占比勋章 (靠最右) */}
                        <div style={{ marginLeft: 'auto' }}>
                            {(() => {
                                const totalRun = stats.total_run_time || stats.total || 1;
                                const focus = stats.total || 0;
                                const percentage = Math.round((focus / totalRun) * 100);
                                const displayPercentage = (stats.total_run_time && stats.total_run_time > 0) ? percentage : 100;

                                return (
                                    <div className="trend-badge" title={t.focusRatio || 'Focus Ratio'} style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '4px 8px', border: `2px solid var(--border-color)`, background: 'var(--bg-secondary)', color: 'var(--text-main)', fontSize: '0.75rem', fontWeight: 700 }}>
                                        <Activity size={12} strokeWidth={3} />
                                        {displayPercentage}%
                                    </div>
                                );
                            })()}
                        </div>
                    </div>
                </div>


                {/* Card 2: Counts (Activities) */}
                <div className="stat-card" style={{ position: 'relative', overflow: 'hidden', padding: '0 20px', height: '120px', display: 'flex', alignItems: 'center' }}>
                    {/* 背景水印图标 (LayoutGrid) */}
                    <LayoutGrid size={100} style={{ position: 'absolute', right: '-10px', bottom: '-20px', opacity: 0.1, strokeWidth: 1 }} />

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', position: 'relative', zIndex: 1 }}>
                        <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                            <div style={{ width: '48px', height: '48px', background: 'var(--icon-box-bg)', border: '2px solid var(--icon-box-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                <LayoutGrid size={24} color="var(--icon-box-fg)" strokeWidth={2.5} />
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px', opacity: 0.7 }}>
                                    {t.processStats || 'Activities'}
                                </div>
                                <div style={{ display: 'flex', gap: '16px', alignItems: 'baseline' }}>
                                    <div>
                                        <span style={{ fontSize: '2.2rem', fontWeight: 900, fontFamily: 'var(--font-heading)', lineHeight: 1 }}>{processedStats.appCount}</span>
                                        <span style={{ fontSize: '0.7rem', fontWeight: 700, marginLeft: '4px', opacity: 0.6 }}>{t.appUnit || 'APP'}</span>
                                    </div>
                                    <div style={{ width: '2px', height: '24px', background: UIcolor.基础色.纯黑, opacity: 0.2 }}></div>
                                    <div>
                                        <span style={{ fontSize: '2.2rem', fontWeight: 900, fontFamily: 'var(--font-heading)', lineHeight: 1 }}>{processedStats.webCount}</span>
                                        <span style={{ fontSize: '0.7rem', fontWeight: 700, marginLeft: '4px', opacity: 0.6 }}>{t.webUnit || 'WEB'}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="trend-badge" style={{ padding: '4px 8px', border: `2px solid var(--border-color)`, background: 'var(--bg-secondary)', color: 'var(--text-main)', fontSize: '0.75rem', fontWeight: 700 }}>
                            {t.statLabel || 'STAT'}
                        </div>
                    </div>
                </div>

                {/* Card 3: Top Activity */}
                <div
                    className="stat-card"
                    style={{ position: 'relative', overflow: 'hidden', padding: '0 20px', height: '120px', display: 'flex', alignItems: 'center', cursor: 'context-menu' }}
                    onContextMenu={(e) => {
                        if (sortedStats && sortedStats.length > 0) {
                            handleContextMenu(e, sortedStats[0].process_name);
                        }
                    }}
                >
                    {sortedStats && sortedStats.length > 0 ? (() => {
                        const topApp = sortedStats[0];
                        const percentage = stats.total > 0 ? Math.round((topApp.total_duration / stats.total) * 100) : 0;

                        return (
                            <>
                                {/* 背景水印图标 (改为沙漏) */}
                                <Hourglass size={100} style={{ position: 'absolute', right: '-10px', bottom: '-20px', opacity: 0.1, strokeWidth: 1 }} />

                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', position: 'relative', zIndex: 1 }}>
                                    {/* 左侧：图标 + 名称 */}
                                    <div style={{ display: 'flex', gap: '16px', alignItems: 'center', maxWidth: '65%' }}>
                                        <AppIcon processName={topApp.process_name} path={topApp.path} category={topApp.category} colors={COLORS} categories={categories} size={48} />

                                        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                                            <div style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '2px', opacity: 0.7 }}>
                                                {t.topActivity || 'TOP FOCUS'}
                                            </div>
                                            <div style={{ fontSize: '1.4rem', fontWeight: 900, fontFamily: 'var(--font-heading)', lineHeight: 1.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingBottom: '4px' }} title={topApp.process_name}>
                                                {topApp.process_name}
                                            </div>
                                        </div>
                                    </div>

                                    {/* 右侧：百分比 + 标签 (移到右侧) */}
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
                                        <div className="trend-badge" style={{ padding: '4px 8px', border: `2px solid var(--border-color)`, background: 'var(--bg-secondary)', color: 'var(--text-main)', fontSize: '0.75rem', fontWeight: 700 }}>
                                            {percentage}%
                                        </div>
                                        <div style={{ display: 'flex', gap: '4px' }}>
                                            <span style={{ fontSize: '0.65rem', fontWeight: 800, background: COLORS[topApp.category] || 'var(--gray-8)', color: 'var(--text-main)', padding: '2px 6px', border: `1px solid var(--border-color)`, whiteSpace: 'nowrap' }}>
                                                {getCategoryName(topApp.category)}
                                            </span>
                                            <span style={{ fontSize: '0.65rem', fontWeight: 800, padding: '2px 6px', border: `1px solid var(--border-color)`, background: 'var(--bg-secondary)', color: 'var(--text-main)', whiteSpace: 'nowrap' }}>
                                                {formatDuration(Math.floor(topApp.total_duration / 60))}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </>
                        );
                    })() : (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', opacity: 0.5, fontWeight: 700 }}>{t.noData || 'No Data'}</div>
                    )}
                </div>
            </div>

            {/* Row 3: Charts - Now 3 columns */}
            <div className="dashboard-layout" style={{ display: 'grid', gridTemplateColumns: '1.8fr 1fr 1fr', gap: '20px', marginTop: '20px' }}>
                {/* Chart 1: Time Distribution */}
                <div className="chart-card" style={{ height: '350px', position: 'relative' }}>
                    <h4>{t.timeDist}</h4>
                    <ResponsiveContainer width="100%" height={280}>
                        <BarChart data={processedTrend} margin={{ top: 10, right: 10, left: 0, bottom: 20 }} barSize={32}>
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
                                    background: 'var(--bg-secondary)',
                                    borderRadius: '8px',
                                    border: `2px solid ${UIcolor.基础色.纯黑}`,
                                    boxShadow: `4px 4px 0 ${UIcolor.基础色.纯黑}`
                                }}
                                itemStyle={{ fontWeight: 700 }}
                                formatter={(value, name) => {
                                    const cat = categories?.find(c => c.id === name);
                                    return [formatDuration(Math.floor(value / 60)), cat?.name || (name === 'Unclassified' ? (t.unclassified || 'Unclassified') : name)];
                                }}
                            />
                            {/* Render bars for user categories */}
                            {categories && categories.map(cat => (
                                <Bar key={cat.id} dataKey={cat.id} stackId="a" fill={cat.color} stroke="none" isAnimationActive={!isResizing} animationDuration={300} animationEasing="ease-out" />
                            ))}
                            {/* Always render Unclassified and Offline bars */}
                            <Bar dataKey="Offline" stackId="a" fill={COLORS.Offline || '#9CA3AF'} stroke="none" isAnimationActive={!isResizing} animationDuration={300} animationEasing="ease-out" />
                            <Bar dataKey="Unclassified" stackId="a" fill={COLORS.Unclassified || 'var(--gray-4)'} stroke="none" isAnimationActive={!isResizing} animationDuration={300} animationEasing="ease-out" />
                            {/* Legacy Fallbacks if no categories - Keeping minimal for safety but generally unused now */}
                            {!categories || categories.length === 0 && (
                                <>
                                    <Bar dataKey="Dev" stackId="a" fill={COLORS.Dev} stroke="none" />
                                    <Bar dataKey="Work" stackId="a" fill={COLORS.Work} stroke="none" />
                                    <Bar dataKey="Entertainment" stackId="a" fill={COLORS.Entertainment} stroke="none" />
                                </>
                            )}
                        </BarChart>
                    </ResponsiveContainer>
                </div>

                {/* Chart 2: Energy Radar */}
                <div className="chart-card" style={{ height: '350px', position: 'relative' }}>
                    <h4>{t.energyRadar}</h4>
                    <ResponsiveContainer width="100%" height={280}>
                        <RadarChart outerRadius={radarRadius} cx={radarCx} cy={radarCy} data={radarData}>
                            {/* 强化网格线：主网格实线 + 次网格虚线感 */}
                            <PolarGrid stroke="var(--text-main)" strokeWidth={1} opacity={0.1} gridType="polygon" />
                            <PolarGrid stroke="var(--text-main)" strokeWidth={0.5} opacity={0.05} gridType="circle" />

                            {/* 坐标轴文字：极致清晰的黑体 */}
                            <PolarAngleAxis
                                dataKey="subject"
                                tick={{ fill: 'var(--text-main)', fontSize: 10, fontWeight: 900, letterSpacing: '0.02em' }}
                            />

                            <PolarRadiusAxis
                                angle={90}
                                domain={[0, 'auto']}
                                tick={false}
                                axisLine={{ stroke: 'var(--text-main)', strokeOpacity: 0.1, strokeWidth: 1 }}
                            />

                            {/* 背景外廓：虚线描边，代表“潜力”或“基准” */}
                            <Radar
                                name="Reference"
                                dataKey="fullMark"
                                stroke="var(--text-main)"
                                strokeWidth={1}
                                strokeDasharray="4 4"
                                fill="var(--text-main)"
                                fillOpacity={0.02}
                                isAnimationActive={false}
                            />

                            {/* 主数据：半透明蒂芙尼绿 + 锐利外黑框 */}
                            <Radar
                                name="Actual"
                                dataKey="A"
                                stroke="none"
                                fill="var(--color-mint)"
                                fillOpacity={0.65}
                                isAnimationActive={!isResizing}
                                animationDuration={300}
                                animationEasing="ease-out"
                            />
                        </RadarChart>
                    </ResponsiveContainer>
                </div>

                {/* Chart 3: Pie Chart (New) */}
                <div className="chart-card" style={{ height: '350px', position: 'relative' }}>
                    <h4>{t.pieChart || 'Distribution'}</h4>
                    <ResponsiveContainer width="100%" height={280}>
                        <PieChart>
                            <Pie
                                data={pieData}
                                cx={pieCx}
                                cy={pieCy}
                                innerRadius={pieInnerRadius}
                                outerRadius={pieOuterRadius}
                                dataKey="value"
                                stroke="var(--bg-secondary)"
                                strokeWidth={3}
                                activeIndex={activeIndex}
                                activeShape={renderActiveShape}
                                onMouseEnter={onPieEnter}
                                onMouseLeave={onPieLeave}
                                isAnimationActive={!isResizing}
                                animationBegin={0}
                                animationDuration={300}
                                animationEasing="ease-out"
                            >
                                {pieData.map((entry, index) => (
                                    <Cell
                                        key={`cell-${index}`}
                                        fill={entry.fill || entry.color}
                                        style={{ transition: 'opacity 0.3s' }}
                                    />
                                ))}
                            </Pie>
                            <Tooltip content={<CustomPieTooltip />} />
                            {/* Center Text */}
                            <text x={pieCx} y={pieCy} textAnchor="middle" dominantBaseline="middle">
                                {(() => {
                                    const totalSeconds = activeIndex !== -1 && pieData[activeIndex]
                                        ? pieData[activeIndex].value
                                        : stats.total;
                                    const totalMinutes = Math.floor(totalSeconds / 60);
                                    const hours = Math.floor(totalMinutes / 60);
                                    const minutes = totalMinutes % 60;

                                    if (hours > 0) {
                                        return (
                                            <>
                                                <tspan x={pieCx} dy="-8" fontSize="18" fontWeight="900" fill="var(--text-main)" fontFamily="var(--font-heading)">
                                                    {hours}h {minutes}m
                                                </tspan>
                                                <tspan x={pieCx} dy="22" fontSize="11" fontWeight="700" fill="var(--text-dim)">
                                                    {activeIndex !== -1 && pieData[activeIndex]
                                                        ? pieData[activeIndex].name
                                                        : (t.total || 'Total')
                                                    }
                                                </tspan>
                                            </>
                                        );
                                    } else {
                                        return (
                                            <>
                                                <tspan x={pieCx} dy="-10" fontSize="24" fontWeight="900" fill="var(--text-main)" fontFamily="var(--font-heading)">
                                                    {minutes}
                                                </tspan>
                                                <tspan x={pieCx} dy="25" fontSize="12" fontWeight="700" fill="var(--text-dim)">
                                                    {activeIndex !== -1 && pieData[activeIndex]
                                                        ? pieData[activeIndex].name
                                                        : (t.minutes || 'min')
                                                    }
                                                </tspan>
                                            </>
                                        );
                                    }
                                })()}
                            </text>
                        </PieChart>
                    </ResponsiveContainer>
                </div>
            </div>

            <div className="list-card" style={{ marginTop: '20px' }}>
                <div className="list-header" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>{t.activityList}</span>
                    <span style={{ fontSize: '0.7rem', fontWeight: 600, opacity: 0.6 }}>{t.tagHint}</span>
                    <button
                        onMouseDown={(e) => e.stopPropagation()} // [FIX] 阻止鼠标按下事件冒泡，防止触发窗口拖拽
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            console.log('[Dashboard] Details button clicked');
                            setShowDetailedList(true);
                        }}
                        style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', opacity: 0.6, fontSize: '0.75rem', fontWeight: 600, position: 'relative', zIndex: 10, color: 'var(--text-main)' }} // Added color
                        title={t.viewDetailsTooltip || 'View detailed activity log'}
                    >
                        <List size={14} />
                        {t.moreDetails || 'Details'}
                    </button>
                </div>
                <div className="list-content">
                    {sortedStats && sortedStats.slice(0, settings.general.moreDisplayCount || 10).map((item, idx) => (
                        <div key={item.process_name} className="app-item" onContextMenu={(e) => handleContextMenu(e, item.process_name)}>
                            <div className="app-info" style={{ flex: 1, minWidth: 0 }}>
                                <AppIcon processName={item.process_name} path={item.path} category={item.category} colors={COLORS} categories={categories} size={42} />
                                <span className="app-name text-ellipsis">{item.process_name === 'Offline Activity' ? (t.offlineActivities || 'Offline Activity') : item.process_name}</span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexShrink: 0, width: '185px', justifyContent: 'flex-end' }}>
                                {/* Category Tag */}
                                <span className="app-tag" style={{
                                    background: COLORS[item.category] || COLORS.Unclassified,
                                    color: UIcolor.基础色.纯黑,
                                    margin: 0,
                                    width: '85px',
                                    height: '26px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '0.75rem',
                                    fontWeight: 900,
                                    border: `1px solid ${UIcolor.基础色.纯黑}`,
                                    boxShadow: '2px 2px 0 rgba(0,0,0,0.1)',
                                    borderRadius: '0px',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis'
                                }}>
                                    {getCategoryName(item.category)}
                                </span>

                                {/* Duration Tag (Premium Styling) */}
                                <span style={{
                                    background: '#F2E7C3', // Pale Gold Premium
                                    color: '#714e1a', // Darker brown for contrast
                                    width: '75px',
                                    height: '26px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '0.85rem',
                                    fontWeight: 900,
                                    fontFamily: 'var(--font-main)',
                                    border: `1px solid ${UIcolor.基础色.纯黑}`,
                                    boxShadow: '2px 2px 0 rgba(0,0,0,0.1)',
                                    borderRadius: '0px'
                                }}>
                                    {formatDuration(Math.floor(item.total_duration / 60))}
                                </span>
                            </div>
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
                            background: 'rgba(255, 255, 255, 0.95)',
                            backdropFilter: 'blur(10px)',
                            border: `2px solid ${UIcolor.基础色.纯黑}`,
                            borderRadius: '12px',
                            boxShadow: `8px 8px 0 0 rgba(0,0,0,0.15)`,
                            padding: '8px',
                            zIndex: 9999,
                            minWidth: '180px',
                            animation: 'fadeIn 0.1s ease-out'
                        }}
                    >
                        <div style={{ fontWeight: 700, fontSize: '0.75rem', padding: '8px', opacity: 0.6 }}>{t.setCategory || 'Set Category'}</div>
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
                            <div style={{ width: 12, height: 12, borderRadius: '50%', background: 'var(--gray-4)', border: `2px solid ${UIcolor.基础色.纯黑}` }} />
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
            {/* 详细活动列表模态框 */}
            {showDetailedList && (
                <DetailedActivityList
                    date={dateStr}
                    onClose={() => setShowDetailedList(false)}
                    t={t}
                    lang={lang}
                    categories={categories}
                />
            )}
        </div >
    );
};

export default Dashboard;
