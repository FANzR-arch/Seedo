import React, { useState, useEffect } from 'react';
import { tauriAPI } from '../tauriAPI';

export default function DailyIntentWidget({ date, t }) {
    const [content, setContent] = useState('');

    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        // Load plan for date
        if (date) {
            tauriAPI.getDailyPlan(date).then(plan => {
                if (plan) {
                    setContent(plan.content);
                } else {
                    setContent('');
                }
            });
        }
    }, [date]);

    const handleSave = async (newContent) => {
        setIsSaving(true);
        await tauriAPI.saveDailyPlan(date, newContent);
        setIsSaving(false);
    };

    const handleBlur = () => {
        handleSave(content);
    };

    // Auto-save on Stop Typing (1s debounce)
    useEffect(() => {
        const timer = setTimeout(() => {
            if (date) {
                handleSave(content);
            }
        }, 1000);
        return () => clearTimeout(timer);
    }, [content, date]);

    return (
        <div style={{
            marginBottom: '20px',
            border: '2px solid #546e7a', // E-Ink style border
            padding: '15px',
            borderRadius: '0px', // Strict square
            backgroundColor: '#ffffff',
            boxShadow: '4px 4px 0px rgba(0,0,0,0.1)'
        }}>
            <h3 style={{
                margin: '0 0 10px 0',
                fontSize: '0.9rem',
                textTransform: 'uppercase',
                color: '#546e7a',
                letterSpacing: '1px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
            }}>
                <span>{t?.dailyIntent_title || 'DAILY INTENT'}</span>
                {isSaving && <span style={{ fontSize: '0.7rem', opacity: 0.6 }}>Saving...</span>}
            </h3>
            <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onBlur={handleBlur}
                placeholder={t?.dailyIntent_placeholder || 'What is your main focus today?'}
                style={{
                    width: '100%',
                    minHeight: '60px',
                    border: 'none',
                    resize: 'none',
                    outline: 'none',
                    fontFamily: '"JetBrains Mono", monospace',
                    fontSize: '0.95rem',
                    lineHeight: '1.5',
                    color: '#333'
                }}
            />
        </div>
    );
}
