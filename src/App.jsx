/*
[INPUT]  ：React, Components, IPC
[OUTPUT] ：Main Application Shell with Neubrutalism UI
[POS]    ：渲染进程主入口
*/
import React, { useState, useEffect, useCallback } from 'react';
import { Activity, Settings, BarChart3, Moon, Sun, Languages, Leaf, Minus, Square, X, Database, Download, Upload, LayoutGrid } from 'lucide-react';
import { translations } from './locales';
import Dashboard from './components/Dashboard';
import CategoryManager from './components/CategoryManager';
import OfflineTagManager from './components/OfflineTagManager';

function App() {
    const [activeTab, setActiveTab] = useState('dashboard');
    const [timeRange, setTimeRange] = useState('day');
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
        // 优化：减少轮询频率，避免频繁触发数据库查询（数据库已有缓存机制）
        const intervalMs = timeRange === 'day' ? 30000 : 120000; // 30秒 / 2分钟
        const timer = setInterval(fetchData, intervalMs);
        return () => clearInterval(timer);
    }, [fetchData, timeRange]);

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
                <div className="logo-icon">
                    <Activity size={32} strokeWidth={2.5} />
                </div>
                <nav>
                    <button className={activeTab === 'dashboard' ? 'active' : ''} onClick={() => setActiveTab('dashboard')}>
                        <BarChart3 size={24} />
                    </button>
                    <button className={activeTab === 'categories' ? 'active' : ''} onClick={() => setActiveTab('categories')}>
                        <LayoutGrid size={24} />
                    </button>
                    <button className={activeTab === 'settings' ? 'active' : ''} onClick={() => setActiveTab('settings')}>
                        <Settings size={24} />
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
            <div className="title-bar">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', opacity: 1 }}>
                    <Leaf size={16} fill="var(--color-mint)" color="#000" />
                    <span style={{ fontWeight: 800 }}>SEEDO</span>
                </div>
                <div className="window-controls">
                    <button onClick={() => window.electronAPI?.minimize()} className="win-btn"><Minus size={16} strokeWidth={3} /></button>
                    <button onClick={() => window.electronAPI?.maximize()} className="win-btn"><Square size={14} strokeWidth={3} /></button>
                    <button onClick={() => window.electronAPI?.close()} className="win-btn close"><X size={16} strokeWidth={3} /></button>
                </div>
            </div>

            {/* Main Layout */}
            <div className="app-container" onClick={() => setContextMenu(null)}>
                {renderSidebar()}

                <main className="content">
                    <header className="view-header">
                        <h1>
                            {activeTab === 'dashboard' && t.dashboard}
                            {activeTab === 'categories' && t.categories}
                            {activeTab === 'settings' && t.settings}
                        </h1>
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

                    {activeTab === 'dashboard' && (
                        <Dashboard
                            stats={stats}
                            timeRange={timeRange}
                            setTimeRange={setTimeRange}
                            t={t}
                            categories={customCategories}
                            onSetCategory={handleSetCategory}
                            contextMenu={contextMenu}
                            setContextMenu={setContextMenu}
                        />
                    )}

                    {activeTab === 'categories' && (
                        <CategoryManager t={t} onUpdate={fetchCategories} />
                    )}

                    {activeTab === 'settings' && (
                        <div style={{ maxWidth: '800px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '32px' }}>
                            {/* Data Management Card */}
                            <div className="brutalist-card" style={{ padding: '24px', background: 'var(--bg-secondary)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
                                    <Database size={24} />
                                    <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>{t.dataManagement}</h3>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                                    <button className="brutalist-btn" style={{ background: 'var(--color-blue)', display: 'flex', justifyContent: 'center', gap: '8px' }} onClick={() => handleExport('xlsx')} disabled={exporting}>
                                        <Download size={18} /> {exporting ? t.exporting : t.exportExcel}
                                    </button>
                                    <button className="brutalist-btn" style={{ background: 'var(--bg-tertiary)' }} onClick={() => handleExport('csv')} disabled={exporting}>
                                        {t.exportCSV}
                                    </button>
                                    <button className="brutalist-btn" style={{ background: 'var(--bg-tertiary)', display: 'flex', justifyContent: 'center', gap: '8px' }} onClick={handleImport} disabled={importing}>
                                        <Upload size={18} /> {importing ? t.importing : t.importData}
                                    </button>
                                    <button className="brutalist-btn" style={{ background: 'var(--bg-tertiary)' }} onClick={handleBackup}>
                                        {t.createBackup}
                                    </button>
                                </div>
                            </div>

                            {/* Offline Tags Manager */}
                            <OfflineTagManager t={t} />
                        </div>
                    )}
                </main>
            </div>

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
