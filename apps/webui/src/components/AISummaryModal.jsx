/*
[INPUT]  ：isOpen (模态框状态), date (日期), timeRange (时间范围), intention (用户意图), lang (语言), anchorDate (锚定日期)
[OUTPUT] ：AI 日报复盘模态框，展示 AI 生成的专注分数、关键词与复盘内容
[POS]    ：Dashboard 的子组件，通过 Portal 渲染到 body 层级
[DECISION]：采用 Neubrutalism 设计风格，集成 AIService 调用后端 AI API，支持自动保存与重新生成
*/
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, X, Brain, Quote, RotateCcw, Target, Zap, Hash } from 'lucide-react';
import { tauriAPI } from '../tauriAPI';
import { AIService } from '../utils/ai'; // [Task 3.1] Import AIService

export default function AISummaryModal({ isOpen, onClose, date, timeRange = 'day', intention, lang, onSummarySaved, anchorDate }) {
    const [status, setStatus] = useState('idle'); // idle, loading, success, error
    const [summary, setSummary] = useState(null);
    const [errorMsg, setErrorMsg] = useState('');
    const [hoveredBtn, setHoveredBtn] = useState(null); // 'close', 'generate', 'regenerate', 'cancel', 'tryAgain'

    const i18n = {
        zh: {
            title: 'AI 日报复盘',
            subtitle: 'INTENTION VS REALITY',
            readyTitle: '准备好面对真相了吗？',
            readyDesc: 'AI 将分析你的 ',
            dailyIntention: '每日意图',
            against: ' 与实际 ',
            activityData: '活动数据',
            toGenerate: '，生成一份犀利但有用的复盘报告。',
            generateBtn: '立刻生成复盘',
            analyzing: '正在解析数据...',
            connecting: '连接 AI 大脑中...',
            failed: '分析任务失败',
            cancel: '取消',
            tryAgain: '重试',
            focusScore: '专注分数',
            keywords: '关键词',
            regenerate: '重新生成'
        },
        en: {
            title: 'AI Daily Review',
            subtitle: 'INTENTION VS REALITY',
            readyTitle: 'Ready for the truth?',
            readyDesc: 'AI will analyze your ',
            dailyIntention: 'Daily Intention',
            against: ' against your actual ',
            activityData: 'Activity Data',
            toGenerate: ' to generate a brutal but helpful review.',
            generateBtn: 'GENERATE REVIEW',
            analyzing: 'Analyzing your day...',
            connecting: 'Connecting to AI...',
            failed: 'Generation Failed',
            cancel: 'Cancel',
            tryAgain: 'Try Again',
            focusScore: 'Focus Score',
            keywords: 'Keywords',
            regenerate: 'Regenerate'
        }
    };

    const t = i18n[lang] || i18n.en;

    useEffect(() => {
        if (isOpen && date) {
            checkExistingSummary();
        }
    }, [isOpen, date]);

    const checkExistingSummary = async () => {
        try {
            const existing = await tauriAPI.getDailySummary(date);
            if (existing) {
                setSummary(existing);
                setStatus('success');
            } else {
                setStatus('idle');
                setSummary(null);
            }
        } catch (e) {
            console.error(e);
        }
    };

    const handleGenerate = async () => {
        setStatus('loading');
        setErrorMsg('');
        try {
            const configStr = localStorage.getItem('seedo_ai_config');
            if (!configStr) throw new Error(lang === 'zh' ? "请先在设置中配置 AI API Key" : "Please configure AI API Key in Settings first");
            const config = JSON.parse(configStr);

            let stats;
            let aiData = null; // [Task 3.1] Detailed Data

            if (timeRange === 'day') {
                // [Task 3.1] Parallel fetch for better performance & detailed data
                const [statsRes, aiRes] = await Promise.all([
                    tauriAPI.getStatsWithAttribution(date),
                    tauriAPI.getActivitiesForAI(date)
                ]);
                stats = statsRes;
                aiData = aiRes;
            } else {
                // Use anchorDate if provided, otherwise fallback to date (key)
                const anchor = anchorDate || date;
                stats = await tauriAPI.getStatsByRange(timeRange, anchor);
            }

            // [Task 3.1] Pass aiData and timeRange
            const result = await AIService.generateSummary(intention, stats, config, lang, aiData, timeRange);
            await tauriAPI.saveDailySummary(date, result.content, result.score, result.keywords);
            setSummary(result);
            setStatus('success');
            if (onSummarySaved) onSummarySaved();
        } catch (err) {
            console.error(err);
            setStatus('error');
            setErrorMsg(err.message || (lang === 'zh' ? "生成失败，请检查网络或配置" : "Generation failed, check network/config"));
        }
    };

    // Helper to format content (simple markdown + auto-highlighting)
    const formatContent = (text) => {
        if (!text) return null;

        // RegEx breakdown:
        // 1. **bold**
        // 2. `code`
        // 3. filename.exe (auto-detect)
        // 4. Time durations like 2.5小时, 45分钟 (auto-detect)
        // 5. Percentages like 85% (auto-detect)
        const regex = /(\*\*.*?\*\*|`.*?`|\b[\w-]+\.exe\b|\d+(?:\.\d+)?[小时分钟]+|\d+(?:\.\d+)?%)/g;

        const parts = text.split(regex);

        return parts.map((part, index) => {
            if (!part) return null;

            // Handle **bold**
            if (part.startsWith('**') && part.endsWith('**')) {
                return (
                    <strong key={index} style={styles.boldText}>
                        {part.slice(2, -2)}
                    </strong>
                );
            }

            // Handle `code`
            if (part.startsWith('`') && part.endsWith('`')) {
                return (
                    <span key={index} style={styles.codeText}>
                        {part.slice(1, -1)}
                    </span>
                );
            }

            // Handle .exe auto-highlight
            if (part.match(/\.exe$/)) {
                return (
                    <span key={index} style={styles.codeText}>
                        {part}
                    </span>
                );
            }

            // Handle numbers/stats auto-highlight
            if (part.match(/^\d+(?:\.\d+)?[小时分钟%]+$/)) {
                return (
                    <strong key={index} style={styles.highlightText}>
                        {part}
                    </strong>
                );
            }

            return part;
        });
    };

    // --- Styles ---
    const styles = {
        overlay: {
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(0,0,0,0.4)',
            backdropFilter: 'blur(2px)',
        },
        card: {
            backgroundColor: 'var(--bg-primary, #FFF8E7)',
            border: '2px solid #000',
            boxShadow: '6px 6px 0px 0px #000',
            padding: 0,
            width: '640px',
            maxWidth: '95vw',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            position: 'relative',
        },
        header: {
            padding: '16px',
            borderBottom: '2px solid #000',
            backgroundColor: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
        },
        headerIconBox: {
            width: '40px',
            height: '40px',
            backgroundColor: '#FFD93D',
            border: '2px solid #000',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '2px 2px 0px 0px #000',
        },
        closeBtn: {
            padding: '6px',
            backgroundColor: hoveredBtn === 'close' ? '#EF4444' : '#fff',
            color: hoveredBtn === 'close' ? '#fff' : '#000',
            border: '2px solid #000',
            boxShadow: hoveredBtn === 'close' ? 'none' : '4px 4px 0px 0px #000',
            transform: hoveredBtn === 'close' ? 'translate(2px, 2px)' : 'none',
            transition: 'all 0.1s ease',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
        },
        contentArea: {
            padding: '32px',
            overflowY: 'auto',
            flex: 1,
            minHeight: 0,
        },
        // State: Idle
        readyIconBox: {
            display: 'inline-block',
            marginBottom: '24px',
            backgroundColor: '#6BCB77',
            border: '2px solid #000',
            padding: '24px',
            boxShadow: '6px 6px 0px 0px #000',
            borderRadius: 0,
        },
        highlightBlue: {
            backgroundColor: '#4D96FF',
            color: '#fff',
            padding: '0 4px',
            marginLeft: '4px',
        },
        highlightRed: {
            backgroundColor: '#FF6B6B',
            color: '#fff',
            padding: '0 4px',
        },
        mainBtn: {
            padding: '16px 32px',
            backgroundColor: '#CCFF00',
            border: '2px solid #000',
            boxShadow: hoveredBtn === 'generate' ? 'none' : '4px 4px 0px 0px #000',
            transform: hoveredBtn === 'generate' ? 'translate(2px, 2px)' : 'none',
            fontSize: '18px',
            fontWeight: 900,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            margin: '0 auto',
            transition: 'all 0.1s ease',
            cursor: 'pointer',
        },
        // State: Loading
        loader: {
            width: '64px',
            height: '64px',
            border: '8px solid #000',
            borderTopColor: 'transparent',
            borderRadius: '50%',
            marginBottom: '32px',
        },
        // State: Error
        errorBox: {
            width: '80px',
            height: '80px',
            backgroundColor: '#EF4444',
            border: '2px solid #000',
            boxShadow: '6px 6px 0px 0px #000',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 32px auto',
            color: '#fff',
        },
        errorMsg: {
            backgroundColor: '#F3F4F6',
            border: '2px solid #000',
            padding: '16px',
            fontFamily: 'monospace',
            fontSize: '12px',
            marginBottom: '32px',
            textAlign: 'left',
            boxShadow: 'inset 0 2px 4px 0 rgba(0,0,0,0.06)',
            maxWidth: '90%',
            margin: '0 auto 32px auto',
            wordBreak: 'break-all',
        },
        cancelBtn: {
            padding: '8px 24px',
            backgroundColor: '#fff',
            border: '2px solid #000',
            boxShadow: hoveredBtn === 'cancel' ? 'none' : '4px 4px 0px 0px #000',
            transform: hoveredBtn === 'cancel' ? 'translate(2px, 2px)' : 'none',
            fontSize: '14px',
            fontWeight: 900,
            cursor: 'pointer',
            textTransform: 'uppercase',
            transition: 'all 0.1s',
        },
        tryAgainBtn: {
            padding: '8px 24px',
            backgroundColor: '#CCFF00',
            border: '2px solid #000',
            boxShadow: hoveredBtn === 'tryAgain' ? 'none' : '4px 4px 0px 0px #000',
            transform: hoveredBtn === 'tryAgain' ? 'translate(2px, 2px)' : 'none',
            fontSize: '14px',
            fontWeight: 900,
            cursor: 'pointer',
            textTransform: 'uppercase',
            transition: 'all 0.1s',
        },
        // State: Success
        scoreCard: {
            backgroundColor: '#4D96FF',
            border: '2px solid #000',
            boxShadow: '6px 6px 0px 0px #000',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
        },
        keywordsCard: {
            backgroundColor: '#fff',
            border: '2px solid #000',
            boxShadow: '6px 6px 0px 0px #000',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
        },
        keywordTag: {
            padding: '4px 8px',
            backgroundColor: '#FFD93D',
            border: '2px solid #000',
            fontSize: '11px',
            fontWeight: 900,
            boxShadow: '2px 2px 0px 0px #000',
            textTransform: 'uppercase',
        },
        contentCard: {
            backgroundColor: '#F5F5F5',
            border: '2px solid #000',
            boxShadow: '6px 6px 0px 0px #000',
            padding: '32px',
            position: 'relative',
            marginTop: '32px', // Increased from 16px to 32px
        },
        contentLabel: {
            position: 'absolute',
            top: '-16px',
            left: '24px',
            padding: '4px 16px',
            backgroundColor: '#000',
            color: '#fff',
            border: '2px solid #000',
            fontSize: '10px',
            fontWeight: 900,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
        },
        // Markdown Styles
        boldText: {
            fontWeight: 900,
            color: '#000',
        },
        highlightText: {
            fontWeight: 900,
            color: '#000',
            textDecoration: 'underline',
            textDecorationColor: '#CCFF00',
            textDecorationThickness: '3px',
        },
        codeText: {
            fontFamily: '"JetBrains Mono", monospace',
            backgroundColor: '#e5e7eb',
            border: '1px solid #000',
            padding: '1px 4px',
            fontSize: '0.9em',
            fontWeight: 500,
            color: '#000',
            margin: '0 2px',
        },
        regenerateBtn: {
            backgroundColor: hoveredBtn === 'regenerate' ? '#CCFF00' : '#fff',
            border: '2px solid #000',
            boxShadow: hoveredBtn === 'regenerate' ? 'none' : '4px 4px 0px 0px #000',
            transform: hoveredBtn === 'regenerate' ? 'translate(2px, 2px)' : 'none',
            padding: '8px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            cursor: 'pointer',
            transition: 'all 0.1s',
        }
    };

    // Use Portal to escape parent stacking contexts
    return createPortal(
        <AnimatePresence>
            {isOpen && (
                <div style={styles.overlay} onClick={onClose}>
                    <motion.div
                        key="modal-card"
                        initial={{ scale: 0.9, opacity: 0, y: 20 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        exit={{ scale: 0.9, opacity: 0, y: 20 }}
                        transition={{ type: "spring", stiffness: 300, damping: 30 }}
                        style={styles.card}
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Header Bar */}
                        <div style={styles.header}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <div style={styles.headerIconBox}>
                                    <Brain size={24} color="black" strokeWidth={2.5} />
                                </div>
                                <div>
                                    <h2 style={{ fontSize: '20px', fontWeight: 900, textTransform: 'uppercase', margin: 0, lineHeight: 1.2 }}>{t.title}</h2>
                                    <p style={{ fontSize: '10px', fontWeight: 700, color: '#6B7280', letterSpacing: '0.2em', margin: 0 }}>{t.subtitle}</p>
                                </div>
                            </div>
                            <button
                                onClick={onClose}
                                onMouseEnter={() => setHoveredBtn('close')}
                                onMouseLeave={() => setHoveredBtn(null)}
                                style={styles.closeBtn}
                            >
                                <X size={20} strokeWidth={3} />
                            </button>
                        </div>

                        {/* Scrollable Content */}
                        <div style={styles.contentArea} className="custom-scrollbar">
                            {status === 'idle' && (
                                <div style={{ textAlign: 'center', padding: '16px 0' }}>
                                    <div style={styles.readyIconBox}>
                                        <Target size={48} strokeWidth={2.5} />
                                    </div>
                                    <h3 style={{ fontSize: '24px', fontWeight: 900, marginBottom: '16px', textTransform: 'uppercase' }}>{t.readyTitle}</h3>
                                    <p style={{ color: '#374151', marginBottom: '40px', fontWeight: 700, lineHeight: 1.6, maxWidth: '85%', margin: '0 auto 40px auto' }}>
                                        {t.readyDesc}
                                        <span style={styles.highlightBlue}>{t.dailyIntention}</span>
                                        {t.against}
                                        <span style={styles.highlightRed}>{t.activityData}</span>
                                        {t.toGenerate}
                                    </p>
                                    <button
                                        onClick={handleGenerate}
                                        onMouseEnter={() => setHoveredBtn('generate')}
                                        onMouseLeave={() => setHoveredBtn(null)}
                                        style={styles.mainBtn}
                                    >
                                        <Sparkles size={24} strokeWidth={3} />
                                        {t.generateBtn}
                                    </button>
                                </div>
                            )}

                            {status === 'loading' && (
                                <div style={{ textAlign: 'center', padding: '80px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                                    <motion.div
                                        animate={{ rotate: 360 }}
                                        transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                                        style={styles.loader}
                                    />
                                    <p style={{ fontWeight: 900, fontSize: '20px', letterSpacing: '0.1em', textTransform: 'uppercase', animation: 'pulse 2s infinite' }}>{t.analyzing}</p>
                                    <p style={{ fontSize: '12px', fontWeight: 700, color: '#6B7280', marginTop: '16px', fontFamily: 'monospace' }}>{t.connecting}</p>
                                </div>
                            )}

                            {status === 'error' && (
                                <div style={{ textAlign: 'center', padding: '24px 0', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                                    <div style={styles.errorBox}>
                                        <Zap size={40} fill="currentColor" />
                                    </div>
                                    <h3 style={{ fontSize: '24px', fontWeight: 900, color: '#DC2626', marginBottom: '16px', textTransform: 'uppercase' }}>{t.failed}</h3>
                                    <p style={styles.errorMsg}>
                                        {errorMsg}
                                    </p>
                                    <div style={{ display: 'flex', gap: '16px', justifyContent: 'center' }}>
                                        <button
                                            onClick={onClose}
                                            onMouseEnter={() => setHoveredBtn('cancel')}
                                            onMouseLeave={() => setHoveredBtn(null)}
                                            style={styles.cancelBtn}
                                        >
                                            {t.cancel}
                                        </button>
                                        <button
                                            onClick={handleGenerate}
                                            onMouseEnter={() => setHoveredBtn('tryAgain')}
                                            onMouseLeave={() => setHoveredBtn(null)}
                                            style={styles.tryAgainBtn}
                                        >
                                            {t.tryAgain}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {status === 'success' && summary && (
                                <div style={{ paddingBottom: '16px' }}>
                                    {/* Score & Keywords Row */}
                                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 3fr', gap: '24px' }}>
                                        <div style={styles.scoreCard}>
                                            <div style={{ fontSize: '10px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.8)', marginBottom: '4px' }}>{t.focusScore}</div>
                                            <div style={{ fontSize: '60px', fontWeight: 900, color: '#fff', fontStyle: 'italic', lineHeight: 1 }}>
                                                {summary.score}
                                            </div>
                                        </div>
                                        <div style={styles.keywordsCard}>
                                            <div style={{ fontSize: '10px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#9CA3AF', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                <Hash size={12} /> {t.keywords}
                                            </div>
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignContent: 'flex-start' }}>
                                                {summary.keywords && summary.keywords.split(/[,，]/).map((k, i) => (
                                                    <span key={i} style={styles.keywordTag}>
                                                        {k.trim()}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    </div>

                                    {/* AI Content Card */}
                                    <div style={styles.contentCard}>
                                        {/* Label Tab */}
                                        <div style={styles.contentLabel}>
                                            AI ANALYSIS REPORT
                                        </div>
                                        <Quote size={40} style={{ position: 'absolute', top: '-24px', right: '24px', color: 'rgba(0,0,0,0.05)', fill: '#000' }} />

                                        <div style={{ position: 'relative', zIndex: 10 }}>
                                            <p style={{
                                                fontSize: '15px',
                                                fontWeight: 500, // Reduced from 700
                                                color: '#111827',
                                                lineHeight: '1.75', // Adjusted from 2
                                                letterSpacing: '0.05em', // Added spacing
                                                fontFamily: '"JetBrains Mono", "Microsoft YaHei", "Segoe UI", sans-serif', // Better font stack
                                                whiteSpace: 'pre-wrap',
                                                margin: 0
                                            }}>
                                                {summary.content}
                                            </p>
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', marginTop: '16px' }}>
                                        <div style={{ fontSize: '10px', fontWeight: 700, color: '#9CA3AF', fontFamily: 'monospace', fontStyle: 'italic' }}>
                                            SYSTEM READY // DATA PERSISTED
                                        </div>
                                        <button
                                            onClick={handleGenerate}
                                            onMouseEnter={() => setHoveredBtn('regenerate')}
                                            onMouseLeave={() => setHoveredBtn(null)}
                                            style={styles.regenerateBtn}
                                        >
                                            <RotateCcw size={16} strokeWidth={2.5} />
                                            <span style={{ fontSize: '12px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em' }}>{t.regenerate}</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>,
        document.body
    );
};


