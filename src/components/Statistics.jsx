/*
[INPUT]  ：stats (full dataset), t (translations), categories (config)
[OUTPUT] ：Historical analysis view (Heatmap, Trends, Radar)
[POS]    ：New main view component
[DECISION]：Separated from Dashboard to focus on long-term analysis. Implemented GitHub-style Heatmap.
*/
import React, { useMemo, useState, useEffect } from 'react';
import {
    BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
    Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis
} from 'recharts';

const Statistics = ({ stats, categories, t }) => {
    const [heatmapData, setHeatmapData] = useState({});
    const [maxVal, setMaxVal] = useState(0);

    // Color Map
    const COLORS = useMemo(() => {
        const map = { Unclassified: '#94a3b8' };
        if (categories && Array.isArray(categories)) {
            categories.forEach(c => map[c.id] = c.color);
        }
        map['Dev'] = map['dev'] || '#a7f3d0';
        map['Work'] = map['work'] || '#fde68a';
        map['Entertainment'] = map['entertainment'] || '#fbcfe8';
        return map;
    }, [categories]);

    // Radar Data
    const radarData = useMemo(() => {
        const cats = stats.categories || {};
        return Object.keys(cats).map(cat => ({
            subject: t[cat.toLowerCase()] || cat,
            A: cats[cat],
            fullMark: Math.max(...Object.values(cats), 1)
        }));
    }, [stats.categories, t]);

    useEffect(() => {
        const fetchHeatmap = async () => {
            // FIXME: Causing Crash? Temporarily disabled.
            /*
            if (window.electronAPI && window.electronAPI.getHeatmapData) {
                const data = await window.electronAPI.getHeatmapData();
                setHeatmapData(data || {});
                const vals = Object.values(data || {});
                setMaxVal(vals.length ? Math.max(...vals) : 0);
            }
            */
            setHeatmapData({});
        };
        fetchHeatmap();
    }, []);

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
        if (!seconds) return 'var(--bg-tertiary)';
        if (maxVal === 0) return 'var(--bg-tertiary)';

        // Non-linear scale for better visibility of low activity
        const ratio = seconds / maxVal;

        if (ratio < 0.1) return '#d1fae5'; // Mint 100
        if (ratio < 0.3) return '#6ee7b7'; // Mint 300
        if (ratio < 0.6) return '#34d399'; // Mint 400
        if (ratio < 0.8) return '#10b981'; // Mint 500
        return '#059669'; // Mint 600
    };

    const renderHeatmap = () => (
        <div className="brutalist-card" style={{ padding: '24px', overflowX: 'auto' }}>
            <h3 style={{ marginBottom: '16px', fontWeight: 800 }}>Activity Heatmap ({new Date().getFullYear()})</h3>
            <div style={{
                display: 'grid',
                gridTemplateRows: 'repeat(7, 10px)',
                gridAutoFlow: 'column',
                gap: '3px',
                height: '100px' // aprox 7*13 + gaps
            }}>
                {calendarGrid.map((date, idx) => {
                    if (!date) return <div key={idx} style={{ width: '10px', height: '10px' }}></div>;
                    const k = date.toISOString().split('T')[0];
                    const val = heatmapData[k] || 0;
                    const h = Math.floor(val / 3600);
                    const m = Math.floor((val % 3600) / 60);
                    const title = `${k}: ${h}h ${m}m`;

                    return (
                        <div
                            key={k}
                            title={title}
                            style={{
                                width: '10px',
                                height: '10px',
                                background: getColorLevel(val),
                                borderRadius: '2px',
                                border: val > 0 ? '1px solid rgba(0,0,0,0.1)' : 'none'
                            }}
                        />
                    );
                })}
            </div>

            {/* Legend */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', marginTop: '8px', color: 'var(--text-dim)', justifyContent: 'flex-end' }}>
                <span>Less</span>
                <div style={{ width: 10, height: 10, background: 'var(--bg-tertiary)' }} />
                <div style={{ width: 10, height: 10, background: '#d1fae5' }} />
                <div style={{ width: 10, height: 10, background: '#34d399' }} />
                <div style={{ width: 10, height: 10, background: '#059669' }} />
                <span>More</span>
            </div>
        </div>
    );

    return (
        <div className="dashboard-grid">
            <div className="brutalist-card" style={{ padding: '24px', background: 'var(--color-blue)', color: '#000' }}>
                <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '8px' }}>{t.statistics || 'Statistics'}</h2>
                <p style={{ fontWeight: 600, opacity: 0.8 }}>Deep dive into your digital habits.</p>
            </div>

            {renderHeatmap()}

            <div className="charts-row">
                <div className="chart-card" style={{ height: '350px' }}>
                    <h4>{t.trends || 'Trends'}</h4>
                    <ResponsiveContainer width="100%" height="90%">
                        <BarChart
                            data={stats.trend || []}
                            margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                            onClick={(data) => {
                                if (data && data.activePayload) {
                                    console.log('Chart Click:', data.activePayload[0].payload);
                                }
                            }}
                        >
                            <XAxis dataKey="label" stroke="var(--text-main)" fontSize={10} tickLine={false} axisLine={false} fontWeight={700} />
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
                    <h4>{t.radar || 'Radar'}</h4>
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
        </div>
    );
};

export default Statistics;
