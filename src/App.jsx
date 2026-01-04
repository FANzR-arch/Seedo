/*
[INPUT]  ：React, Components, IPC, locales.js
[OUTPUT] ：Seedo Web 渲染容器，全局状态中心
[POS]    ：渲染进程主入口 (Renderer Process Root)
[DECISION]：状态上抬至 App 层以维持 Dashboard 与侧边栏的联动同步；采用传统的 Tab 切换架构确保低配机器上的渲染流畅度。
*/
import React, { useState, useEffect, useCallback } from 'react';
import { Activity, Settings as SettingsIcon, BarChart3, Moon, Sun, Languages, Leaf, Minus, Square, X, Database, Download, Upload, LayoutGrid, PieChart } from 'lucide-react';
import { translations } from './locales';
import Dashboard from './components/Dashboard';
import Statistics from './components/Statistics';
import CategoryManager from './components/CategoryManager';
import Settings from './components/Settings';
import OfflineTagManager from './components/OfflineTagManager';
// DatePicker moved to Dashboard.jsx

function App() {
    const [activeTab, setActiveTab] = useState('dashboard');
    const [timeRange, setTimeRange] = useState('day');
    const [heatmapMode, setHeatmapMode] = useState('year'); // Lifted state for Statistics view
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [stats, setStats] = useState({ stats: [], total: 0, hourly: [], trend: [], categories: {} });
    const [customCategories, setCustomCategories] = useState([]);
    const [contextMenu, setContextMenu] = useState(null);

    // Persistent Settings
    const [theme, setTheme] = useState(localStorage.getItem('seedo-theme') || 'light');
    const [lang, setLang] = useState(localStorage.getItem('seedo-lang') || 'zh');
    const t = translations[lang];

    const [exporting, setExporting] = useState(false);
    const [importing, setImporting] = useState(false);

    // --- Effects ---
    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('seedo-theme', theme);
    }, [theme]);

    useEffect(() => {
        localStorage.setItem('seedo-lang', lang);
    }, [lang]);

    useEffect(() => {
        fetchCategories();
    }, []);

    const fetchCategories = async () => {
        if (window.electronAPI) {
            const cats = await window.electronAPI.getCategories();
            setCustomCategories(cats || []);
        }
    };

    const fetchData = useCallback(async () => {
        if (!window.electronAPI) return;
        try {
            let data;
            if (timeRange === 'day') {
                // 如果是按天，使用选中的日期
                const dateStr = selectedDate.toISOString().split('T')[0];
                data = await window.electronAPI.getStatsByDate(dateStr);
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
    }, [timeRange, selectedDate]);

    useEffect(() => {
        fetchData();

        // High frequency polling only when visible and "today" selected
        const startPolling = () => {
            if (document.hidden) return null;

            const isToday = selectedDate.toISOString().split('T')[0] === new Date().toISOString().split('T')[0];
            if (isToday && timeRange === 'day') {
                return setInterval(fetchData, 30000);
            }
            return null;
        };

        let timer = startPolling();

        const handleVisibilityChange = () => {
            if (document.hidden) {
                if (timer) clearInterval(timer);
            } else {
                fetchData(); // Immediate update on wake
                if (timer) clearInterval(timer);
                timer = startPolling();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            if (timer) clearInterval(timer);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [fetchData, timeRange, selectedDate]);

    // --- Handlers ---
    const handleSetCategory = async (processName, categoryId) => {
        if (window.electronAPI) {
            await window.electronAPI.setCategory(processName, categoryId);
            setContextMenu(null);
            fetchData();
        }
    };

    const handleExport = async (format = 'xlsx') => {
        if (!window.electronAPI) return;
        setExporting(true);
        try {
            const result = await window.electronAPI.exportData(format);
            if (result.success) alert(`${t.exportSuccess}!`);
            else if (!result.canceled) alert(`${t.exportFailed}: ${result.error}`);
        } catch (e) { alert(e.message); }
        finally { setExporting(false); }
    };

    const handleImport = async () => {
        if (!window.electronAPI) return;
        if (!confirm(t.importConfirm)) return;
        setImporting(true);
        try {
            const result = await window.electronAPI.importData();
            if (result.success) { alert(`${t.importSuccess}!`); fetchData(); }
            else if (!result.canceled) alert(`${t.importFailed}: ${result.error}`);
        } catch (e) { alert(e.message); }
        finally { setImporting(false); }
    };

    const handleBackup = async () => {
        if (!window.electronAPI) return;
        const result = await window.electronAPI.createBackup();
        alert(result.success ? t.backupSuccess : t.backupFailed);
    };

    // --- Render Helpers ---
    const renderSidebar = () => (
        <aside className="sidebar">
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '24px' }}>
                <div className="logo-container">
                    <Leaf size={32} />
                </div>
                <nav>
                    <button className={activeTab === 'dashboard' ? 'active' : ''} onClick={() => { setActiveTab('dashboard'); setTimeRange('day'); }}>
                        <BarChart3 size={24} />
                    </button>
                    <button className={activeTab === 'statistics' ? 'active' : ''} onClick={() => { setActiveTab('statistics'); setTimeRange('week'); }}>
                        <PieChart size={24} />
                    </button>
                    <button className={activeTab === 'categories' ? 'active' : ''} onClick={() => setActiveTab('categories')}>
                        <LayoutGrid size={24} />
                    </button>
                    <button className={activeTab === 'settings' ? 'active' : ''} onClick={() => setActiveTab('settings')}>
                        <SettingsIcon size={24} />
                    </button>
                </nav>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center' }}>
                <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
                    {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
                </button>
                <button onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>
                    <Languages size={20} />
                </button>
            </div>
        </aside>
    );

    return (
        <>
            {/* Title Bar */}
            {/* Window Controls - Floating Top Right */}
            <div className="window-controls" style={{
                position: 'fixed',
                top: 0,
                right: 0,
                zIndex: 9999,
                background: 'var(--bg-primary)',
                borderBottom: '2px solid #000',
                borderLeft: '2px solid #000',
                display: 'flex',
                height: '32px'
            }}>
                <button onClick={() => window.electronAPI?.minimize()} className="win-btn" style={{ width: '40px', borderLeft: 'none' }}><Minus size={16} strokeWidth={3} /></button>
                <button onClick={() => window.electronAPI?.maximize()} className="win-btn" style={{ width: '40px' }}><Square size={12} strokeWidth={3} /></button>
                <button onClick={() => window.electronAPI?.close()} className="win-btn close" style={{ width: '40px' }}><X size={16} strokeWidth={3} /></button>
            </div>

            {/* Title Bar - Simplified */}
            <div className="title-bar" style={{
                borderBottom: 'none',
                height: '32px',
                paddingTop: '8px'
            }}>
                {/* Logo or Title if needed, currently sidebar has logo. Let's keep it clean or just show title if sidebar collapsed. Sidebar is always visible so maybe empty title bar area for drag?
                    Actually, we need the drag region.
                */}
            </div>

            {/* Main Layout */}
            <div className="app-container" onClick={() => setContextMenu(null)}>
                {renderSidebar()}

                <main className="content">
                    {activeTab !== 'dashboard' && (
                        <header className="view-header" style={{ position: 'relative', marginBottom: '24px', alignItems: 'flex-start' }}>
                            <div className="view-title-group" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                {activeTab === 'dashboard' && <BarChart3 size={28} strokeWidth={2.5} />}
                                {activeTab === 'statistics' && <PieChart size={28} strokeWidth={2.5} />}
                                {activeTab === 'categories' && <LayoutGrid size={28} strokeWidth={2.5} />}
                                {activeTab === 'settings' && <SettingsIcon size={28} strokeWidth={2.5} />}
                                <h1 style={{ lineHeight: 1 }}>
                                    {activeTab === 'dashboard' && t.dashboard}
                                    {activeTab === 'statistics' && t.statistics}
                                    {activeTab === 'categories' && t.categories}
                                    {activeTab === 'settings' && t.settings}
                                </h1>
                            </div>
                        </header>
                    )}



                    <div key={activeTab} className="fade-slide-enter">
                        {activeTab === 'dashboard' && (
                            <Dashboard
                                stats={stats}
                                timeRange={timeRange}
                                setTimeRange={setTimeRange}
                                selectedDate={selectedDate}
                                setSelectedDate={setSelectedDate}
                                t={t}
                                categories={customCategories}
                                onSetCategory={handleSetCategory}
                                contextMenu={contextMenu}
                                setContextMenu={setContextMenu}
                            />
                        )}

                        {activeTab === 'statistics' && (
                            <Statistics
                                stats={stats}
                                categories={customCategories}
                                t={t}
                                lang={lang}
                                heatmapMode={heatmapMode}
                            />
                        )}

                        {activeTab === 'categories' && (
                            <CategoryManager t={t} onUpdate={fetchCategories} />
                        )}

                        {activeTab === 'settings' && (
                            <Settings t={t} onExport={handleExport} onImport={handleImport} onBackup={handleBackup} />
                        )}
                    </div>
                </main>
            </div >


            {/* Context Menu Override */}
            {/* Note: In Dashboard, onContextMenu logic needs to pass up or be handled there.
                Currently Dashboard handles rendering logic but context menu state is here?
                Actually, simpler to pass setContextMenu down to Dashboard or handle it there.
                For now, let's assume we need to pass context menu handling down.
                But wait, I removed context menu handling props from Dashboard usage above.
                Let's fix that.
            */}
        </>
    );
}

export default App;
