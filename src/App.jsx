/*
[INPUT]  ：React, Lucide-React, index.css
[OUTPUT] ：Cyber-style Dashboard UI
[POS]    ：渲染进程主组件，适配 M.O.N.K.Y 工业风布局
*/
import React, { useState, useEffect } from 'react';
import { Layout, Activity, Settings, BarChart3, User, Clock as ClockIcon, Bell } from 'lucide-react';

function App() {
    const [activeTab, setActiveTab] = useState('dashboard');
    const [stats, setStats] = useState({ stats: [], total: 0 });
    const [currentTime, setCurrentTime] = useState(new Date());

    useEffect(() => {
        // 数据更新逻辑
        const fetchData = async () => {
            if (window.electronAPI) {
                try {
                    const data = await window.electronAPI.getTodayStats();
                    setStats(data);
                } catch (err) {
                    console.error('Failed to fetch stats:', err);
                }
            }
        };

        fetchData();
        const interval = setInterval(fetchData, 10000);

        // 时间更新逻辑
        const timeInterval = setInterval(() => setCurrentTime(new Date()), 1000);

        return () => {
            clearInterval(interval);
            clearInterval(timeInterval);
        };
    }, []);

    const formatDuration = (seconds) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        return `${h}h ${m}m`;
    };

    const formatDate = (date) => {
        return date.toLocaleDateString('zh-CN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    };

    return (
        <div className="app-container">
            {/* 1. 侧边栏 */}
            <aside className="sidebar">
                <div className="sidebar-top">
                    <div className="logo">
                        <Activity size={24} color="#3b82f6" />
                        <span>Seedo</span>
                    </div>
                    <nav>
                        <button
                            className={activeTab === 'dashboard' ? 'active' : ''}
                            onClick={() => setActiveTab('dashboard')}
                        >
                            <BarChart3 size={18} />
                            Overview
                        </button>
                        <button
                            className={activeTab === 'settings' ? 'active' : ''}
                            onClick={() => setActiveTab('settings')}
                        >
                            <Settings size={18} />
                            Settings
                        </button>
                    </nav>
                </div>

                <div className="sidebar-footer">
                    <div className="user-profile">
                        <div className="avatar"></div>
                        <div className="info">
                            <span style={{ display: 'block', fontSize: '0.8rem', fontWeight: '800' }}>REBEL_01</span>
                            <span style={{ fontSize: '0.65rem', color: '#64748b' }}>SYSTEM ACTIVE</span>
                        </div>
                    </div>
                </div>
            </aside>

            {/* 2. 主内容区 */}
            <main className="content">
                <header className="view-header">
                    <h1>{activeTab === 'dashboard' ? 'Overview' : 'Configuration'}</h1>
                    <div className="last-updated">
                        LAST UPDATED: {currentTime.toLocaleTimeString()}
                    </div>
                </header>

                {activeTab === 'dashboard' ? (
                    <div className="dashboard">
                        <div className="stats-grid">
                            <div className="stat-card">
                                <h3>Total Focus Time</h3>
                                <p className="big-num">{formatDuration(stats.total)}</p>
                            </div>
                            <div className="stat-card" style={{ borderLeftColor: '#22c55e' }}>
                                <h3>Active Processes</h3>
                                <p className="big-num">{stats.stats.length}</p>
                            </div>
                        </div>

                        <div className="chart-container">
                            <div style={{ marginBottom: '20px', fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b', textTransform: 'uppercase' }}>
                                Activity Distribution
                            </div>
                            <div className="mock-bar-chart">
                                {stats.stats.length > 0 ? (
                                    stats.stats.map((item, index) => (
                                        <div
                                            key={index}
                                            className="bar"
                                            style={{
                                                height: `${Math.min(100, (item.total_duration / (stats.total || 1)) * 100)}%`,
                                                background: `linear-gradient(to top, #3b82f6, #60a5fa)`
                                            }}
                                        >
                                            <span>{item.process_name}</span>
                                        </div>
                                    ))
                                ) : (
                                    <p className="dim" style={{ alignSelf: 'center', width: '100%', textAlign: 'center' }}>Awaiting initial data seeds...</p>
                                )}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="settings">
                        <section>
                            <h2>Blacklist Management</h2>
                            <p className="dim" style={{ marginBottom: '15px', fontSize: '0.85rem' }}>Processes listed here will be ignored by the seed collector.</p>
                            <textarea placeholder="Enter process names (e.g., explorer, chrome), one per line..."></textarea>
                        </section>
                    </div>
                )}
            </main>

            {/* 3. 右侧面板 (实时状态) */}
            <aside className="right-panel">
                <div className="clock-card">
                    <span className="date">{formatDate(currentTime)}</span>
                    <span className="time">{currentTime.toLocaleTimeString()}</span>
                </div>

                <div className="panel-section">
                    <h4>
                        <span><Bell size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} /> Notifications</span>
                        <span style={{ fontSize: '0.6rem', opacity: 0.5 }}>CLEAR ALL</span>
                    </h4>

                    <div className="entry-card">
                        <strong>SYSTEM_INIT</strong>
                        <span className="time">Successfully established data link.</span>
                    </div>

                    <div className="entry-card" style={{ borderLeftColor: '#3b82f6' }}>
                        <strong>PERSISTENCE_ACTIVE</strong>
                        <span className="time">Database tracking enabled at project root/data.</span>
                    </div>
                </div>

                <div className="panel-section" style={{ marginTop: 'auto' }}>
                    <div className="entry-card" style={{ borderColor: '#22c55e', background: 'rgba(34, 197, 94, 0.05)' }}>
                        <span style={{ color: '#22c55e', fontSize: '0.7rem', fontWeight: '800' }}>● SYSTEM STATUS: ONLINE</span>
                    </div>
                </div>
            </aside>
        </div>
    );
}

export default App;
