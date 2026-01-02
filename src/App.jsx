/*
[INPUT]  ：React, Recharts, Lucide-React, translations
[OUTPUT] ：Optimized Premium Natural Theme UI
[POS]    ：渲染进程主组件（性能优化版）
*/
import React, { useState, useEffect, useMemo, useCallback, memo } from 'react';
import {
    BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
    Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis
} from 'recharts';
import { Activity, Settings, BarChart3, Moon, Sun, Languages, Leaf, Tag, Minus, Square, X, ChevronRight } from 'lucide-react';
import { translations } from './locales';

const globalIconCache = new Map();

// Memoized Icon Component
const AppIcon = memo(({ processName, category }) => {
    const [iconSrc, setIconSrc] = useState(globalIconCache.get(processName) || null);

    useEffect(() => {
        if (iconSrc || !processName) return;

        const timer = setTimeout(() => {
            // Strategy: Try Cache (Auto-Extracted) -> Manual Icon -> Fallback
            const cacheUrl = `/icons/cache/${processName}.png`;
            const manualUrl = `/icons/${processName}.png`; // Legacy/Manual override

            const tryLoad = (url, onSuccess, onError) => {
                const img = new Image();
                img.src = url;
                img.onload = onSuccess;
                img.onerror = onError;
            };

            tryLoad(cacheUrl,
                () => { // Cache Hit
                    setIconSrc(cacheUrl);
                    globalIconCache.set(processName, cacheUrl);
                },
                () => { // Cache Miss -> Try Manual
                    tryLoad(manualUrl,
                        () => {
                            setIconSrc(manualUrl);
                            globalIconCache.set(processName, manualUrl);
                        },
                        () => { /* No icon found, keep null */ }
                    );
                }
            );
        }, 50); // 延迟加载，避免阻塞主渲染

        return () => clearTimeout(timer);
    }, [processName, iconSrc]);

    const COLORS = {
        Dev: '#3b82f6', Work: '#fbbf24', Entertainment: '#f472b6', Unclassified: '#94a3b8'
    };

    if (iconSrc) {
        return <img src={iconSrc} alt={processName} style={{ width: 28, height: 28, borderRadius: 6, objectFit: 'contain' }} />;
    }

    return (
        <div style={{
            width: 28, height: 28, borderRadius: 8,
            background: `${COLORS[category] || '#94a3b8'}20`,
            color: COLORS[category] || '#94a3b8',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '0.8rem', fontWeight: '800', border: `1px solid ${COLORS[category] || '#94a3b8'}40`
        }}>
            {processName ? processName.substring(0, 1).toUpperCase() : '?'}
        </div>
    );
});

function App() {
    const [activeTab, setActiveTab] = useState('dashboard');
    const [timeRange, setTimeRange] = useState('day');
    const [stats, setStats] = useState({ stats: [], total: 0, hourly: [], trend: [], categories: {} });
    const [currentTime, setCurrentTime] = useState(new Date());

    const [theme, setTheme] = useState(localStorage.getItem('seedo-theme') || 'light');
    const [lang, setLang] = useState(localStorage.getItem('seedo-lang') || 'zh');
    const [contextMenu, setContextMenu] = useState(null);

    const t = translations[lang];

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('seedo-theme', theme);
    }, [theme]);

    useEffect(() => {
        localStorage.setItem('seedo-lang', lang);
    }, [lang]);

    const fetchData = useCallback(async () => {
        if (!window.electronAPI) return;
        try {
            let data;
            if (timeRange === 'day') {
                data = await window.electronAPI.getTodayStats();
                data.trend = (data.hourly || []).map(h => ({
                    label: h.hour.toString().padStart(2, '0'),
                    ...h
                }));
            } else {
                data = await window.electronAPI.getStatsByRange(timeRange);
            }
            setStats(data);
        } catch (err) {
            console.error('Data fetch error:', err);
        }
    }, [timeRange]);

    useEffect(() => {
        fetchData();
        const intervalMs = timeRange === 'day' ? 10000 : 60000; // 今日视图10秒，其他1分钟
        const timer = setInterval(fetchData, intervalMs);
        const clock = setInterval(() => setCurrentTime(new Date()), 60000); // 时钟改为1分钟更新
        return () => { clearInterval(timer); clearInterval(clock); };
    }, [fetchData, timeRange]);

    const COLORS = { Dev: '#3b82f6', Work: '#fbbf24', Entertainment: '#f472b6', Unclassified: '#94a3b8' };

    const radarData = useMemo(() => {
        return Object.keys(stats.categories || {}).map(cat => ({
            subject: t[cat.toLowerCase()] || cat,
            A: stats.categories[cat],
            fullMark: Math.max(...Object.values(stats.categories || {}), 1)
        }));
    }, [stats.categories, lang, t]);

    const handleSetCategory = async (processName, category) => {
        if (window.electronAPI) {
            await window.electronAPI.setCategory(processName, category);
            setContextMenu(null);
            fetchData();
        }
    };

    const handleContextMenu = (e, item) => {
        e.preventDefault();
        setContextMenu({ mouseX: e.clientX, mouseY: e.clientY, processName: item.process_name });
    };

    return (
        <>
            <div className="title-bar">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', opacity: 0.8 }}>
                    <Leaf size={14} color="var(--accent-primary)" />
                    <span style={{ fontWeight: 700 }}>SEEDO</span>
                </div>
                <div className="window-controls">
                    <button onClick={() => window.electronAPI?.minimize()} className="win-btn"><Minus size={14} /></button>
                    <button onClick={() => window.electronAPI?.maximize()} className="win-btn"><Square size={12} /></button>
                    <button onClick={() => window.electronAPI?.close()} className="win-btn close"><X size={14} /></button>
                </div>
            </div>

            <div className="app-container" onClick={() => setContextMenu(null)}>
                <aside className="sidebar">
                    <div className="sidebar-top">
                        <div className="logo-icon">
                            <Activity size={32} strokeWidth={2.5} />
                        </div>
                        <nav>
                            <button className={activeTab === 'dashboard' ? 'active' : ''} onClick={() => setActiveTab('dashboard')}>
                                <BarChart3 size={22} />
                            </button>
                            <button className={activeTab === 'settings' ? 'active' : ''} onClick={() => setActiveTab('settings')}>
                                <Settings size={22} />
                            </button>
                        </nav>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} style={{ opacity: 0.7 }}>
                            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
                        </button>
                        <button onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')} style={{ opacity: 0.7 }}>
                            <Languages size={18} />
                        </button>
                    </div>
                </aside>

                <main className="content">
                    <header className="view-header">
                        <h1>{activeTab === 'dashboard' ? t.dashboard : t.settings}</h1>
                        {activeTab === 'dashboard' && (
                            <div className="time-tabs">
                                {['day', 'week', 'month', 'year'].map(r => (
                                    <button
                                        key={r}
                                        onClick={() => setTimeRange(r)}
                                        className={timeRange === r ? 'active' : ''}
                                    >
                                        {t[r]}
                                    </button>
                                ))}
                            </div>
                        )}
                    </header>

                    {activeTab === 'dashboard' ? (
                        <div className="dashboard-grid">
                            <div className="stats-grid">
                                <div className="stat-card">
                                    <h3>{t.totalFocus}</h3>
                                    <p className="big-num">
                                        {Math.floor((stats.total || 0) / 3600)}h {Math.floor(((stats.total || 0) % 3600) / 60)}m
                                    </p>
                                </div>
                                <div className="stat-card">
                                    <h3>{t.appsActive}</h3>
                                    <p className="big-num">{stats.stats?.length || 0}</p>
                                </div>
                                <div className="stat-card">
                                    <h3>{t.topActivity}</h3>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
                                        {stats.stats && stats.stats[0] && (
                                            <>
                                                <AppIcon processName={stats.stats[0].process_name} category={stats.stats[0].category} />
                                                <p style={{ fontWeight: 700, fontSize: '0.95rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {stats.stats[0].process_name}
                                                </p>
                                            </>
                                        )}
                                        {(!stats.stats || stats.stats.length === 0) && <p>-</p>}
                                    </div>
                                </div>
                            </div>

                            <div className="charts-row">
                                <div className="chart-card">
                                    <h4>{t.timeDist}</h4>
                                    <ResponsiveContainer width="100%" height="90%">
                                        <BarChart data={stats.trend || []} margin={{ top: 0, right: 0, left: -25, bottom: 0 }}>
                                            <XAxis dataKey="label" stroke="var(--text-dim)" fontSize={10} tickLine={false} axisLine={false} />
                                            <YAxis stroke="var(--text-dim)" fontSize={9} tickLine={false} axisLine={false} tickFormatter={(v) => `${Math.floor(v / 60)}m`} />
                                            <Tooltip contentStyle={{ background: 'var(--bg-secondary)', borderRadius: '12px', border: '1px solid var(--border-soft)' }} />
                                            <Bar dataKey="Dev" stackId="z" fill={COLORS.Dev} radius={[4, 4, 0, 0]} />
                                            <Bar dataKey="Work" stackId="z" fill={COLORS.Work} />
                                            <Bar dataKey="Entertainment" stackId="z" fill={COLORS.Entertainment} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                                <div className="chart-card">
                                    <h4>{t.energyRadar}</h4>
                                    <ResponsiveContainer width="100%" height="90%">
                                        <RadarChart outerRadius="65%" data={radarData}>
                                            <PolarGrid stroke="var(--border-soft)" />
                                            <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--text-dim)', fontSize: 10, fontWeight: 600 }} />
                                            <Radar dataKey="A" stroke="var(--accent-primary)" fill="var(--accent-primary)" fillOpacity={0.4} />
                                        </RadarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>

                            <div className="list-card">
                                <div className="list-header">
                                    <span>{t.activityList}</span>
                                    <span style={{ fontSize: '0.7rem', fontWeight: 400, opacity: 0.6 }}>{t.tagHint}</span>
                                </div>
                                <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
                                    {stats.stats && stats.stats.map((item, idx) => (
                                        <div key={idx} className="app-item" onContextMenu={(e) => handleContextMenu(e, item)}>
                                            <div className="app-info">
                                                <AppIcon processName={item.process_name} category={item.category} />
                                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                    <span className="app-name">{item.process_name}</span>
                                                    <span className="app-tag" style={{ background: `${COLORS[item.category] || COLORS.Unclassified}15`, color: COLORS[item.category] || COLORS.Unclassified }}>
                                                        {t[item.category?.toLowerCase()] || item.category || t.unclassified}
                                                    </span>
                                                </div>
                                            </div>
                                            <span className="app-duration">{Math.floor(item.total_duration / 60)}m</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="settings-page" style={{ padding: '40px', textAlign: 'center' }}>
                            <div style={{ padding: '60px', borderRadius: '32px', background: 'var(--bg-secondary)' }}>
                                <Settings size={48} style={{ color: 'var(--accent-primary)', marginBottom: '24px' }} />
                                <h2>{t.systemConfig}</h2>
                                <p style={{ color: 'var(--text-dim)', marginTop: '12px' }}>{t.comingSoon}</p>
                            </div>
                        </div>
                    )}
                </main>
            </div>

            {contextMenu && (
                <div className="context-menu" style={{ position: 'fixed', top: contextMenu.mouseY, left: contextMenu.mouseX, zIndex: 9999 }}>
                    {['Dev', 'Work', 'Entertainment'].map(cat => (
                        <div key={cat} className="menu-item" onClick={() => handleSetCategory(contextMenu.processName, cat)}>
                            <div style={{ width: 8, height: 8, borderRadius: '50%', background: COLORS[cat] }} />
                            {t[cat.toLowerCase()] || cat}
                        </div>
                    ))}
                </div>
            )}
        </>
    );
}

export default App;
