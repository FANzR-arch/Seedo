/*
[INPUT]  ：React, Lucide-React, index.css
[OUTPUT] ：数据仪表盘 UI, 设置界面
[POS]    ：渲染进程主组件，用户交互的核心界面
*/
import React, { useState, useEffect } from 'react';
import { Layout, Activity, Settings, BarChart3 } from 'lucide-react';

function App() {
    const [activeTab, setActiveTab] = useState('dashboard');
    const [stats, setStats] = useState({ stats: [], total: 0 });

    useEffect(() => {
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
        const interval = setInterval(fetchData, 10000); // 每 10 秒刷新一次
        return () => clearInterval(interval);
    }, []);

    const formatDuration = (seconds) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        return `${h}h ${m}m`;
    };

    return (
        <div className="app-container">
            <aside className="sidebar">
                <div className="logo">
                    <Activity size={24} color="#4ade80" />
                    <span>Seedo</span>
                </div>
                <nav>
                    <button
                        className={activeTab === 'dashboard' ? 'active' : ''}
                        onClick={() => setActiveTab('dashboard')}
                    >
                        <BarChart3 size={20} />
                        今日活跃
                    </button>
                    <button
                        className={activeTab === 'settings' ? 'active' : ''}
                        onClick={() => setActiveTab('settings')}
                    >
                        <Settings size={20} />
                        设置
                    </button>
                </nav>
            </aside>

            <main className="content">
                {activeTab === 'dashboard' ? (
                    <div className="dashboard">
                        <h1>我的时间种子</h1>
                        <div className="stats-grid">
                            <div className="stat-card">
                                <h3>今日总计</h3>
                                <p className="big-num">{formatDuration(stats.total)}</p>
                            </div>
                            <div className="stat-card">
                                <h3>活跃应用数</h3>
                                <p className="big-num">{stats.stats.length}</p>
                            </div>
                        </div>
                        <div className="chart-placeholder">
                            {stats.stats.length > 0 ? (
                                <div className="mock-bar-chart">
                                    {stats.stats.map((item, index) => (
                                        <div
                                            key={index}
                                            className="bar"
                                            style={{ height: `${Math.min(100, (item.total_duration / (stats.total || 1)) * 200)}%` }}
                                        >
                                            <span>{item.process_name}</span>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="mock-bar-chart">
                                    <div className="bar" style={{ height: '60%' }}><span>示例-Chrome</span></div>
                                    <div className="bar" style={{ height: '40%' }}><span>示例-VS Code</span></div>
                                    <div className="bar" style={{ height: '20%' }}><span>示例-BiliBili</span></div>
                                </div>
                            )}
                            <p className="tip">
                                {stats.stats.length > 0 ? '数据实时刷新中 (每 10s)' : '这是样板数据，产生记录后将显示真实数据'}
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className="settings">
                        <h1>设置</h1>
                        <section>
                            <h2>黑名单管理</h2>
                            <p>被列入的项目将不会被记录。</p>
                            <textarea placeholder="输入名称，每行一个..."></textarea>
                        </section>
                    </div>
                )}
            </main>
        </div>
    );
}

export default App;
