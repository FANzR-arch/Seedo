/*
[INPUT]  ：date (String, YYYY-MM-DD), onClose (Function)
[OUTPUT] ：Detailed Activity List Modal/Overlay (Refined Seedo Style)
[POS]    ：Dashboard Sub-component
[DECISION]：Visual weight reduction (1px borders, no item shadows), Compact layout, Smart Grouping Filters.
*/
import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, ExternalLink, Clock, Globe, Video, BookOpen, FileText, MessageCircle, ShoppingCart, Music, Mail, Terminal, Palette, HardDrive, Layout, Coffee, Briefcase, Trophy } from 'lucide-react';
import { UIcolor } from '../UIcolor';
import { tauriAPI } from '../tauriAPI';
import AppIcon from './ui/AppIcon';
import Favicon from './ui/Favicon';

// --- Simplified Classification ---
const getCategoryGroup = (type, isWeb) => {
    return isWeb ? 'web' : 'app';
};

const FILTER_GROUPS = {
    all: { zh: '详情', en: 'Timeline', icon: Layout },
    app: { zh: '应用', en: 'Apps', icon: HardDrive },
    web: { zh: '网页', en: 'Web', icon: Globe },
    stats: { zh: '排行', en: 'Ranking', icon: Trophy } // Renamed to 排行/Ranking with Trophy icon
};

// Page Type Icon Mapping (Visual only)
const getPageTypeIcon = (type) => {
    switch (type?.toLowerCase()) {
        case 'video': return <Video size={14} />;
        case 'course': return <BookOpen size={14} />;
        case 'document': return <FileText size={14} />;
        case 'article': return <FileText size={14} />;
        case 'social': return <MessageCircle size={14} />;
        case 'search': return <Search size={14} />;
        case 'shopping': return <ShoppingCart size={14} />;
        case 'music': return <Music size={14} />;
        case 'email': return <Mail size={14} />;
        case 'coding':
        case 'dev': return <Terminal size={14} />;
        case 'design': return <Palette size={14} />;
        default: return <Globe size={14} />;
    }
};

const DetailedActivityList = ({ date, onClose, t, lang, categories }) => {
    const [activities, setActivities] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [activeGroup, setActiveGroup] = useState('all');

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                const data = await tauriAPI.getActivitiesByDate(date);

                // [Smart Aggregation] Merge identical items
                const aggregatedMap = new Map();
                (data || []).forEach(item => {
                    const key = item.url ? item.url : `${item.app_or_domain}|${item.title}`;
                    const duration = item.end_ts - item.start_ts;

                    if (!aggregatedMap.has(key)) {
                        aggregatedMap.set(key, {
                            ...item,
                            mergedDuration: duration,
                            mergedCount: 1,
                            latestTs: item.start_ts
                        });
                    } else {
                        const existing = aggregatedMap.get(key);
                        existing.mergedDuration += duration;
                        existing.mergedCount += 1;
                        if (item.start_ts > existing.latestTs) {
                            existing.latestTs = item.start_ts;
                            existing.start_ts = item.start_ts;
                        }
                    }
                });

                const sorted = Array.from(aggregatedMap.values()).sort((a, b) => b.latestTs - a.latestTs);
                setActivities(sorted);
            } catch (e) {
                console.error("Failed to fetch", e);
            }
            setLoading(false);
        };
        fetchData();
    }, [date]);

    // Enhanced Filtering
    const filteredActivities = useMemo(() => {
        // [Stats Mode] Aggregate by App/Domain
        if (activeGroup === 'stats') {
            const statsMap = new Map();
            activities.forEach(item => {
                const key = item.app_or_domain;
                const duration = item.mergedDuration || (item.end_ts - item.start_ts);

                if (!statsMap.has(key)) {
                    statsMap.set(key, {
                        ...item,
                        title: '', // No title in stats mode
                        isStatsRow: true,
                        mergedDuration: duration
                    });
                } else {
                    const existing = statsMap.get(key);
                    existing.mergedDuration += duration;
                }
            });
            // Sort by TOTAL Duration (Desc)
            const list = Array.from(statsMap.values()).sort((a, b) => b.mergedDuration - a.mergedDuration);

            if (searchTerm) {
                const term = searchTerm.toLowerCase();
                return list.filter(item => item.app_or_domain.toLowerCase().includes(term));
            }
            return list;
        }

        // [Timeline Mode]
        return activities.filter(item => {
            const isWeb = !!item.url;
            // Simplified group logic: web vs app
            const group = isWeb ? 'web' : 'app';

            // 1. Group Filter
            if (activeGroup !== 'all' && group !== activeGroup) return false;

            // 2. Search Filter
            if (searchTerm) {
                const term = searchTerm.toLowerCase();
                return (item.title?.toLowerCase().includes(term) ||
                    item.url?.toLowerCase().includes(term) ||
                    item.app_or_domain?.toLowerCase().includes(term));
            }
            return true;
        });
    }, [activities, activeGroup, searchTerm]);

    const formatTime = (ts) => new Date(ts).toLocaleTimeString(lang === 'zh' ? 'zh-CN' : 'en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });

    const formatDuration = (ms) => {
        const sec = Math.floor(ms / 1000);
        if (sec < 60) return `${sec}s`;
        const min = Math.floor(sec / 60);
        return `${min}m`;
    };

    // --- Refined Styles ---
    const styles = {
        overlay: {
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(0,0,0,0.3)',
            backdropFilter: 'blur(3px)',
        },
        card: {
            backgroundColor: '#FFFCF5',
            color: '#000',
            width: '100%',
            maxWidth: '900px',
            height: '80vh', // [FIX] Fixed height instead of min/max
            display: 'flex',
            flexDirection: 'column',
            border: '2px solid #000',
            boxShadow: '6px 6px 0px 0px #000', // Reduced shadow
            fontFamily: '"Intter", "Microsoft YaHei", sans-serif',
            overflow: 'hidden'
        },
        header: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '2px solid #000',
            backgroundColor: '#FFD93D'
        },
        toolbar: {
            padding: '12px 20px',
            borderBottom: '1px solid #000',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            backgroundColor: '#fff',
        },
        searchInputWrapper: {
            position: 'relative',
            flex: 1,
            maxWidth: '300px'
        },
        searchInput: {
            width: '100%',
            padding: '8px 12px 8px 32px',
            border: '1px solid #000',
            fontSize: '13px',
            fontWeight: 500,
            outline: 'none',
            backgroundColor: '#fff',
            borderRadius: 0
        },
        filterRow: {
            display: 'flex',
            gap: '0px', // Attached tabs
            border: '1px solid #000',
            backgroundColor: '#fff'
        },
        filterBtn: (isActive) => ({
            padding: '6px 16px',
            fontSize: '12px',
            fontWeight: 'bold',
            border: 'none',
            borderRight: '1px solid #000',
            backgroundColor: isActive ? '#000' : '#fff',
            color: isActive ? '#fff' : '#000',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
        }),
        listContainer: {
            flex: 1,
            overflowY: 'auto',
            backgroundColor: '#fff', // Cleaner background
            padding: '0' // Full width items
        },
        listItem: (isLast) => ({
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '10px 20px',
            borderBottom: isLast ? 'none' : '1px solid #eee', // Very subtle separator
            transition: 'background 0.1s',
            cursor: 'default',
            ':hover': { backgroundColor: '#f9fafb' } // Need real css for hover, but this is inline.
        }),

        timeBadge: {
            fontSize: '12px',
            fontFamily: 'monospace',
            opacity: 0.5,
            minWidth: '45px',
            textAlign: 'right'
        },
        durationBadge: {
            fontSize: '11px',
            fontWeight: 'bold',
            padding: '2px 6px',
            backgroundColor: '#eee',
            borderRadius: '2px',
            minWidth: '36px',
            textAlign: 'center'
        },
        appIconBox: (isWeb) => ({
            width: '24px',
            height: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            opacity: isWeb ? 1 : 0.7
        }),
        tag: (type) => {
            const colors = {
                video: '#FECACA',
                course: '#BBF7D0',
                social: '#BFDBFE',
                coding: '#E9D5FF'
            };
            const bg = colors[type] || '#f3f4f6';
            return {
                fontSize: '10px',
                fontWeight: '700',
                padding: '1px 6px',
                backgroundColor: bg,
                border: '1px solid #00000020',
                marginLeft: '8px',
                textTransform: 'uppercase'
            };
        },
        footer: {
            padding: '10px',
            backgroundColor: '#fafafa',
            borderTop: '1px solid #000',
            fontSize: '11px',
            textAlign: 'center',
            color: '#666',
            fontWeight: 500
        }
    };

    return createPortal(
        <div style={styles.overlay} onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
        }}>
            <div style={styles.card}>
                {/* Header */}
                <div style={styles.header}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <Clock size={20} strokeWidth={2.5} />
                        <div>
                            <h2 style={{ fontSize: '16px', fontWeight: '900', margin: 0, textTransform: 'uppercase' }}>
                                {t?.detailedActivity || (lang === 'zh' ? '详细活动' : 'Activity Log')}
                            </h2>
                            <span style={{ fontSize: '11px', fontWeight: '600', opacity: 0.6 }}>{date}</span>
                        </div>
                    </div>
                    <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                        <X size={20} />
                    </button>
                </div>

                {/* Toolbar */}
                <div style={styles.toolbar}>
                    {/* Filters */}
                    <div style={styles.filterRow}>
                        {Object.entries(FILTER_GROUPS).map(([key, config]) => {
                            const Icon = config.icon;
                            return (
                                <button
                                    key={key}
                                    onClick={() => setActiveGroup(key)}
                                    style={styles.filterBtn(activeGroup === key)}
                                    title={config[lang] || config.en}
                                >
                                    {key === activeGroup && <Icon size={12} />}
                                    <span>{config[lang] || config.en}</span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Search */}
                    <div style={styles.searchInputWrapper}>
                        <Search style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', opacity: 0.4, width: '14px', height: '14px' }} />
                        <input
                            type="text"
                            placeholder={lang === 'zh' ? "搜索..." : "Search..."}
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            style={styles.searchInput}
                        />
                    </div>
                </div>

                {/* List Content */}
                <div style={styles.listContainer}>
                    {loading ? (
                        <div style={styles.loadingBox}>Loading...</div>
                    ) : filteredActivities.length === 0 ? (
                        <div style={{ padding: '40px', textAlign: 'center', opacity: 0.5, fontSize: '12px' }}>
                            没有找到相关记录
                        </div>
                    ) : (
                        <div>
                            {filteredActivities.map((item, idx) => {
                                const isWeb = !!item.url;
                                const duration = item.mergedDuration || (item.end_ts - item.start_ts);
                                const isLast = idx === filteredActivities.length - 1;
                                const isStats = activeGroup === 'stats';

                                return (
                                    <div
                                        key={idx}
                                        style={styles.listItem(isLast)}
                                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f3f4f6'}
                                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#fff'}
                                    >
                                        {/* Time (Hide in Stats Mode, display Rank instead?) */}
                                        <span style={{ ...styles.timeBadge, minWidth: isStats ? '30px' : '45px', fontWeight: isStats ? 'bold' : 'normal', opacity: isStats ? 1 : 0.5 }}>
                                            {isStats ? `#${idx + 1}` : formatTime(item.start_ts || item.latestTs)}
                                        </span>

                                        {/* Duration Box */}
                                        <span style={{ ...styles.durationBadge, backgroundColor: isStats ? '#000' : '#eee', color: isStats ? '#fff' : '#000' }}>
                                            {formatDuration(duration)}
                                        </span>

                                        {/* Icon */}
                                        <div style={styles.appIconBox(isWeb)}>
                                            {isWeb ? (
                                                <Favicon url={item.url} size={16} />
                                            ) : (
                                                item.path ? <AppIcon processName={item.app_or_domain} path={item.path} size={20} onlyIcon={true} /> : <HardDrive size={16} />
                                            )}
                                        </div>

                                        {/* Title & Info */}
                                        <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: '12px' }}>
                                            {/* App/Domain Name (Black & Bold) */}
                                            <span style={{ fontSize: '13px', fontWeight: '800', color: '#000', whiteSpace: 'nowrap', fontFamily: '"JetBrains Mono", monospace', letterSpacing: '-0.3px' }}>
                                                {item.app_or_domain}
                                            </span>

                                            {/* In Stats mode, hide useless info */}
                                            {!isStats && (
                                                <>
                                                    {/* Main Title (Gray & Smaller) */}
                                                    <a
                                                        href={item.url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        style={{
                                                            fontSize: '12px',
                                                            fontWeight: '500',
                                                            color: '#6b7280', // Gray-500
                                                            textDecoration: 'none',
                                                            whiteSpace: 'nowrap',
                                                            overflow: 'hidden',
                                                            textOverflow: 'ellipsis',
                                                            flex: 1,
                                                            display: 'block',
                                                            cursor: isWeb ? 'pointer' : 'default',
                                                            opacity: 0.9
                                                        }}
                                                        onClick={(e) => {
                                                            if (!isWeb) e.preventDefault();
                                                            else {
                                                                e.preventDefault();
                                                                window.open(item.url, '_blank');
                                                            }
                                                        }}
                                                        title={item.title || item.app_or_domain}
                                                    >
                                                        {item.title || item.app_or_domain}
                                                    </a>

                                                    {/* Tag (At the end) */}
                                                    {isWeb && item.page_type && (
                                                        <span style={styles.tag(item.page_type)}>
                                                            {item.page_type}
                                                        </span>
                                                    )}
                                                </>
                                            )}

                                            {/* Progress Bar for Stats? Optional but nice. */}
                                            {isStats && idx === 0 && (
                                                <span style={{ fontSize: '10px', color: '#aaa', marginLeft: 'auto' }}>Top 1</span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div style={styles.footer}>
                    {activeGroup === 'stats'
                        ? `${filteredActivities.length} Apps/Websites • Total ${formatDuration(filteredActivities.reduce((acc, curr) => acc + curr.mergedDuration, 0))}`
                        : `${formatDuration(filteredActivities.reduce((acc, curr) => acc + (curr.mergedDuration || (curr.end_ts - curr.start_ts)), 0))} • ${filteredActivities.length} Items`
                    }
                </div>
            </div>
        </div>,
        document.body
    );
};

export default DetailedActivityList;
