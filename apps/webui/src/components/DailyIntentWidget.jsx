import React, { useState, useEffect } from 'react';
import { tauriAPI } from '../tauriAPI';
import { ArrowUpRight } from 'lucide-react';
import AISummaryModal from './AISummaryModal';
import { UIcolor } from '../UIcolor';

// Helper to generate summary ID key
const getSummaryKey = (dateObj, range) => {
    if (!dateObj) return '';
    const d = new Date(dateObj);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');

    if (range === 'week') {
        const date = new Date(d.getTime());
        date.setHours(0, 0, 0, 0);
        date.setDate(date.getDate() + 3 - (date.getDay() + 6) % 7);
        const week1 = new Date(date.getFullYear(), 0, 4);
        const weekNum = 1 + Math.round(((date.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
        return `${year}-W${weekNum}`;
    }
    if (range === 'month') return `${year}-${month}_month`;
    if (range === 'year') return `${year}_year`;

    return `${year}-${month}-${day}`;
};

// Neubrutalist Daily Intent Widget (Refactored for i18n & Theme)
export default function DailyIntentWidget({ date, timeRange = 'day', selectedDate, t, lang }) {
    const [content, setContent] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [btnHover, setBtnHover] = useState(false);
    const [btnActive, setBtnActive] = useState(false);

    // Derived State
    const summaryKey = getSummaryKey(selectedDate || new Date(), timeRange);

    // Text Fallbacks
    const text = t || {};

    const getLabels = () => {
        if (timeRange === 'week') return { title: text.weeklyIntent_title, placeholder: text.weeklyIntent_placeholder, btn: text.aiReviewBtn };
        if (timeRange === 'month') return { title: text.monthlyIntent_title, placeholder: text.monthlyIntent_placeholder, btn: text.aiReviewBtn };
        if (timeRange === 'year') return { title: text.yearlyIntent_title, placeholder: text.yearlyIntent_placeholder, btn: text.aiReviewBtn };
        return { title: text.dailyIntent_title || 'DAILY INTENT', placeholder: text.dailyIntent_placeholder || 'What is your main focus today?', btn: text.aiReviewBtn || 'AI Review' };
    };
    const labels = getLabels();

    useEffect(() => {
        if (summaryKey) {
            tauriAPI.getDailyPlan(summaryKey).then(plan => {
                setContent(plan ? plan.content : '');
            });
        }
    }, [summaryKey]);

    const handleSave = async (newContent) => {
        setIsSaving(true);
        await tauriAPI.saveDailyPlan(summaryKey, newContent);
        setIsSaving(false);
    };

    const handleBlur = () => handleSave(content);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (summaryKey) handleSave(content);
        }, 1000);
        return () => clearTimeout(timer);
    }, [content, summaryKey]);

    // --- Styles ---
    const styles = {
        container: {
            display: 'flex',
            gap: '16px',
            height: '160px',
            marginBottom: '24px',
            fontFamily: '"JetBrains Mono", monospace',
        },
        // Left: Input Area
        inputWrapper: {
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            border: '2px solid var(--border-color)', // Replaced #000
            backgroundColor: 'var(--bg-primary)', // Replaced #FFF8E7
            boxShadow: 'var(--shadow-active)', // Replaced hardcoded shadow
            position: 'relative',
        },
        header: {
            height: '32px',
            borderBottom: '2px solid var(--border-color)',
            backgroundColor: 'var(--bg-secondary)', // Replaced #fff
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 12px',
        },
        headerTitle: {
            fontSize: '12px',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '1px',
            color: 'var(--text-main)', // Replaced #000
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
        },
        dot: {
            width: '8px',
            height: '8px',
            backgroundColor: 'currentColor',
            borderRadius: '50%',
        },
        textarea: {
            flex: 1,
            width: '100%',
            background: 'transparent',
            border: 'none',
            padding: '16px',
            fontSize: '1rem',
            fontWeight: 700,
            fontFamily: 'inherit',
            resize: 'none',
            outline: 'none',
            color: 'var(--text-main)', // Replaced #111
            lineHeight: '1.6',
            transition: 'background-color 0.1s ease',
        },
        textareaFocus: {
            backgroundColor: 'var(--bg-highlight)',
        },
        textareaPlaceholder: {
            color: 'var(--text-dim)',
        },
        // Right: Button Area
        button: {
            width: '140px',
            backgroundColor: 'var(--green-main)', // Replaced #CCFF00 (Lime) with global green
            border: '2px solid var(--border-color)',
            boxShadow: btnActive ? '0 0 0 var(--border-color)' : (btnHover ? '8px 8px 0 var(--border-color)' : '6px 6px 0 var(--border-color)'),
            transform: btnActive ? 'translate(6px, 6px)' : (btnHover ? 'translate(-2px, -2px)' : 'none'),
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            position: 'relative',
            overflow: 'hidden',
            transition: 'all 0.1s ease',
            color: 'var(--color-black)', // Ensure high contrast
        },
        btnPattern: {
            position: 'absolute',
            inset: 0,
            backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)',
            backgroundSize: '8px 8px',
            opacity: 0.1,
            pointerEvents: 'none',
        },
        iconCircle: {
            backgroundColor: 'var(--icon-box-bg)',
            border: '2px solid currentColor',
            borderRadius: '50%',
            width: '48px',
            height: '48px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1,
            boxShadow: '2px 2px 0 currentColor',
            color: 'var(--icon-box-fg)', // Icon color
        },
        btnText: {
            zIndex: 1,
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
        },
        btnTitle: {
            fontSize: '14px',
            fontWeight: 900,
            textTransform: 'uppercase',
            color: 'currentColor',
            lineHeight: 1,
        },
        btnSub: {
            fontSize: '10px',
            fontFamily: '"JetBrains Mono", monospace',
            fontWeight: 700,
            color: 'currentColor',
            opacity: 0.6,
        },
        arrow: {
            position: 'absolute',
            top: '8px',
            right: '8px',
            zIndex: 1,
        }
    };

    const [isTextareaFocused, setIsTextareaFocused] = useState(false);

    return (
        <div style={styles.container}>
            {/* Input Card */}
            <div style={styles.inputWrapper}>
                <div style={styles.header}>
                    <span style={styles.headerTitle}>
                        <span style={styles.dot}></span>
                        {labels.title}
                    </span>
                    {isSaving && <span style={{ fontSize: '10px', fontWeight: 'bold', fontFamily: 'inherit', color: 'var(--text-dim)', animation: 'pulse 1.5s infinite' }}>SAVING...</span>}
                    <style>
                        {`
                            @keyframes pulse {
                                0%, 100% { opacity: 1; }
                                50% { opacity: 0.5; }
                            }
                        `}
                    </style>
                </div>

                <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    onBlur={() => { handleBlur(); setIsTextareaFocused(false); }}
                    onFocus={() => setIsTextareaFocused(true)}
                    placeholder={labels.placeholder}
                    style={{
                        ...styles.textarea,
                        ...(isTextareaFocused ? styles.textareaFocus : {}),
                        ...(content === '' && !isTextareaFocused ? styles.textareaPlaceholder : {}),
                    }}
                />
            </div>

            {/* AI Review Button Card */}
            <button
                onClick={() => setIsModalOpen(true)}
                onMouseEnter={() => setBtnHover(true)}
                onMouseLeave={() => { setBtnHover(false); setBtnActive(false); }}
                onMouseDown={() => setBtnActive(true)}
                onMouseUp={() => setBtnActive(false)}
                style={styles.button}
            >
                <div style={styles.btnPattern} />

                <div style={styles.iconCircle}>
                    <svg width="24" height="24" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M24 42V26" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M41.9417 10.0068C41.1662 23.0313 32.8114 27.2431 25.9958 27.9029C24.8963 28.0093 24 27.1041 24 25.9995V17.6276C24 17.3953 24.0408 17.1604 24.1245 16.9438C27.1175 9.19883 34.283 8.15499 40.0013 8.01953C41.1056 7.99337 42.0073 8.90411 41.9417 10.0068Z" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M7.99844 6.07206C17.3266 6.75658 22.1952 12.1631 23.834 15.6298C23.9486 15.8722 24.0001 16.1382 24.0001 16.4063V23.9101C24.0001 25.0491 23.0393 25.9645 21.9059 25.8504C7.33707 24.3838 6.11103 14.7864 6.00913 7.9987C5.99255 6.89426 6.89684 5.99122 7.99844 6.07206Z" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </div>

                <div style={styles.btnText}>
                    <span style={styles.btnTitle}>{labels.btn}</span>
                    <span style={styles.btnSub}>CLICK TO VIEW</span>
                </div>

                <div style={styles.arrow}>
                    <ArrowUpRight size={16} color="currentColor" strokeWidth={2.5} />
                </div>
            </button>

            <AISummaryModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                date={summaryKey} // Ensure Modal uses the computed Key
                timeRange={timeRange} // Pass range so modal knows how to fetch stats
                anchorDate={date} // Pass the raw YYYY-MM-DD date as anchor
                intention={content}
                lang={lang}
                t={t} // [FIX] Passed t prop correctly
            />
        </div>
    );
}
