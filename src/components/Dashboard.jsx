import React, { useMemo } from 'react';
import {
    BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
    Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis
} from 'recharts';
import AppIcon from './ui/AppIcon';

const Dashboard = ({ stats, timeRange, setTimeRange, t, categories }) => {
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
        const cats = stats.categories || {};
        return Object.keys(cats).map(cat => ({
            subject: t[cat.toLowerCase()] || cat,
            A: cats[cat],
            fullMark: Math.max(...Object.values(cats), 1)
        }));
    }, [stats.categories, t]);

    return (
        <div className="dashboard-grid">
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
                <div className="stat-card">
                    <h3>{t.topActivity}</h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
                        {stats.stats && stats.stats[0] ? (
                            <>
                                <AppIcon processName={stats.stats[0].process_name} category={stats.stats[0].category} colors={COLORS} />
                                <p style={{ fontWeight: 800, fontSize: '0.95rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {stats.stats[0].process_name}
                                </p>
                            </>
                        ) : <p>-</p>}
                    </div>
                </div>
            </div>

            <div className="charts-row">
                <div className="chart-card">
                    <h4>{t.timeDist}</h4>
                    <ResponsiveContainer width="100%" height="90%">
                        <BarChart data={stats.trend || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                            <XAxis dataKey="label" stroke="#000" fontSize={10} tickLine={false} axisLine={false} fontWeight={700} />
                            <YAxis stroke="#000" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `${Math.floor(v / 60)}m`} fontWeight={700} />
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
                                <Bar key={cat.id} dataKey={cat.name} stackId="a" fill={cat.color} stroke="#000" strokeWidth={1} />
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
                <div className="chart-card">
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
                <div style={{ paddingBottom: '16px' }}>
                    {stats.stats && stats.stats.map((item, idx) => (
                        <div key={idx} className="app-item">
                            <div className="app-info">
                                <AppIcon processName={item.process_name} category={item.category} colors={COLORS} />
                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                    <span className="app-name">{item.process_name}</span>
                                    <span style={{ display: 'flex', gap: '6px' }}>
                                        <span className="app-tag" style={{ background: COLORS[item.category] || COLORS.Unclassified }}>
                                            {t[item.category?.toLowerCase()] || item.category || t.unclassified}
                                        </span>
                                    </span>
                                </div>
                            </div>
                            <span className="app-duration">{Math.floor(item.total_duration / 60)}m</span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
