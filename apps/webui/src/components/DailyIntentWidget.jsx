import React, { useState, useEffect } from 'react';
import { tauriAPI } from '../tauriAPI';
import { Sparkles, ArrowUpRight } from 'lucide-react';
import AISummaryModal from './AISummaryModal';
import { UIcolor } from '../UIcolor';

// Neubrutalist Daily Intent Widget (Inline Styles Version)
export default function DailyIntentWidget({ date, t, lang }) {
    const [content, setContent] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [btnHover, setBtnHover] = useState(false);
    const [btnActive, setBtnActive] = useState(false);

    useEffect(() => {
        if (date) {
            tauriAPI.getDailyPlan(date).then(plan => {
                setContent(plan ? plan.content : '');
            });
        }
    }, [date]);

    const handleSave = async (newContent) => {
        setIsSaving(true);
        await tauriAPI.saveDailyPlan(date, newContent);
        setIsSaving(false);
    };

    const handleBlur = () => handleSave(content);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (date) handleSave(content);
        }, 1000);
        return () => clearTimeout(timer);
    }, [content, date]);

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
            border: '2px solid #000',
            backgroundColor: '#FFF8E7', // Paper color
            boxShadow: '6px 6px 0 #000', // Adjusted from 4px to 6px to match button's initial shadow
            position: 'relative',
        },
        header: {
            height: '32px',
            borderBottom: '2px solid #000',
            backgroundColor: '#fff',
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
            color: '#000',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
        },
        dot: {
            width: '8px',
            height: '8px',
            backgroundColor: '#000',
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
            color: '#111',
            lineHeight: '1.6',
            transition: 'background-color 0.1s ease',
        },
        textareaFocus: {
            backgroundColor: 'rgba(255, 255, 255, 0.5)',
        },
        textareaPlaceholder: {
            color: 'rgba(128, 128, 128, 0.5)',
        },
        // Right: Button Area
        button: {
            width: '140px',
            backgroundColor: '#CCFF00', // Lime
            border: '2px solid #000',
            boxShadow: btnActive ? '0 0 0 #000' : (btnHover ? '8px 8px 0 #000' : '6px 6px 0 #000'),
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
        },
        btnPattern: {
            position: 'absolute',
            inset: 0,
            backgroundImage: 'radial-gradient(#000 1px, transparent 1px)',
            backgroundSize: '8px 8px',
            opacity: 0.1,
            pointerEvents: 'none',
        },
        iconCircle: {
            backgroundColor: '#fff',
            border: '2px solid #000',
            borderRadius: '50%',
            width: '48px',
            height: '48px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1,
            boxShadow: '2px 2px 0 #000',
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
            color: '#000',
            lineHeight: 1,
        },
        btnSub: {
            fontSize: '10px',
            fontFamily: '"JetBrains Mono", monospace',
            fontWeight: 700,
            color: '#000',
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
                        {t?.dailyIntent_title || 'DAILY INTENT'}
                    </span>
                    {isSaving && <span style={{ fontSize: '10px', fontWeight: 'bold', fontFamily: 'inherit', color: '#888', animation: 'pulse 1.5s infinite' }}>SAVING...</span>}
                    {/* Keyframe for pulse animation, typically defined globally or in a style tag */}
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
                    placeholder={t?.dailyIntent_placeholder || 'What is your main focus today?'}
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
                    <Sparkles size={24} color="#000" strokeWidth={2.5} />
                </div>

                <div style={styles.btnText}>
                    <span style={styles.btnTitle}>AI 复盘</span>
                    <span style={styles.btnSub}>CLICK TO VIEW</span>
                </div>

                <div style={styles.arrow}>
                    <ArrowUpRight size={16} color="#000" strokeWidth={2.5} />
                </div>
            </button>

            <AISummaryModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                date={date}
                intention={content}
                lang={lang}
            />
        </div>
    );
}
