/*
[INPUT]  ：idleData (离线时间信息), t (翻译字典), categories (分类列表)
[OUTPUT] ：回归弹窗组件，用户可选择离线期间的活动标签
[POS]    ：App.jsx 内嵌的模态组件
[DECISION]：使用 Modal 组件实现，快速选择预设标签后关闭
*/
import React, { useState, useEffect } from 'react';
import Modal from './ui/Modal';
import { Clock } from 'lucide-react';
import { UIcolor } from '../UIcolor';

const DEFAULT_TAGS = [
    { id: 'rest', label: '休息', emoji: '🛌', color: '#a7f3d0' },
    { id: 'meeting', label: '会议', emoji: '💬', color: '#fbcfe8' },
    { id: 'food', label: '吃饭', emoji: '🍽️', color: '#fde68a' },
    { id: 'exercise', label: '健身', emoji: '🏃', color: '#bfdbfe' },
    { id: 'phone', label: '手机', emoji: '📱', color: '#fef3c7' },
    { id: 'thinking', label: '思考', emoji: '💡', color: '#e0e7ff' },
];

const formatDuration = (seconds) => {
    if (seconds < 60) return `${seconds} 秒`;
    const mins = Math.floor(seconds / 60);
    if (mins < 60) return `${mins} 分钟`;
    const hours = Math.floor(mins / 60);
    const remainMins = mins % 60;
    return `${hours} 小时 ${remainMins} 分钟`;
};

const ReturnPopup = ({ isOpen, onClose, idleData, t, onTagSelect, tags }) => {
    const [countdown, setCountdown] = useState(15);

    useEffect(() => {
        if (!isOpen) {
            setCountdown(15);
            return;
        }

        const timer = setInterval(() => {
            setCountdown(prev => {
                if (prev <= 1) {
                    clearInterval(timer);
                    onClose(); // Auto-close after countdown
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(timer);
    }, [isOpen, onClose]);

    const handleTagClick = (tag) => {
        onTagSelect && onTagSelect(tag, idleData);
        onClose();
    };

    const durationSecs = idleData?.duration_secs || 0;
    const displayTags = tags && tags.length > 0 ? tags : DEFAULT_TAGS;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            showCloseIcon={false}
            style={{
                width: '360px',
                textAlign: 'center',
                background: '#fff', // Pure white for freshness
                boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)', // Soft shadow
                borderRadius: '16px', // More rounded
                border: '1px solid rgba(0,0,0,0.05)' // Subtle border
            }}
        >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Clock size={24} color="#333" />
                    <span style={{ fontWeight: 700, fontSize: '1.1rem', color: '#1f2937' }}>
                        {t.whereWereYou || '🕐 刚才去哪儿了？'}
                    </span>
                </div>
                <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.9rem', opacity: 0.4, fontWeight: 500 }}>
                    {countdown}s
                </span>
            </div>

            {/* Progress Bar - Thinner, softer */}
            <div style={{ height: '3px', background: '#f3f4f6', marginBottom: '20px', borderRadius: '2px' }}>
                <div style={{
                    height: '100%',
                    width: `${(countdown / 15) * 100}%`,
                    background: UIcolor.基础色.绿.主,
                    transition: 'width 1s linear',
                    borderRadius: '2px'
                }} />
            </div>

            {/* Duration Display - Clean card */}
            <div style={{
                padding: '16px',
                background: '#f9fafb',
                borderRadius: '12px',
                marginBottom: '20px',
                color: '#374151',
                fontSize: '0.95rem',
                border: '1px solid #f3f4f6'
            }}>
                {t.youWereAway || '你离开了'} <strong style={{ color: '#111', fontSize: '1.1rem' }}>{formatDuration(durationSecs)}</strong>
            </div>

            {/* Tags Grid */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '12px',
                marginBottom: '20px'
            }}>
                {displayTags.map(tag => (
                    <button
                        key={tag.id}
                        onClick={() => handleTagClick(tag)}
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '16px 8px',
                            border: 'none',
                            background: tag.color,
                            cursor: 'pointer',
                            fontSize: '0.9rem',
                            fontWeight: 600,
                            borderRadius: '12px', // Soft rounded
                            boxShadow: '0 2px 5px rgba(0,0,0,0.05)', // Very light shadow
                            color: '#1f2937',
                            transition: 'transform 0.1s ease, box-shadow 0.1s ease'
                        }}
                        onMouseEnter={e => {
                            e.currentTarget.style.transform = 'translateY(-2px)';
                            e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)';
                        }}
                        onMouseLeave={e => {
                            e.currentTarget.style.transform = 'translateY(0)';
                            e.currentTarget.style.boxShadow = '0 2px 5px rgba(0,0,0,0.05)';
                        }}
                    >
                        <span style={{ fontSize: '1.6rem', marginBottom: '6px' }}>{tag.emoji}</span>
                        <span>{tag.label}</span>
                    </button>
                ))}
            </div>

            {/* Skip Button - Minimalist */}
            <button
                onClick={onClose}
                style={{
                    width: '100%',
                    padding: '12px',
                    background: 'transparent',
                    border: '1px solid #e5e7eb',
                    borderRadius: '10px',
                    color: '#6b7280',
                    cursor: 'pointer',
                    fontSize: '0.9rem',
                    fontWeight: 500,
                    transition: 'all 0.1s ease'
                }}
                onMouseEnter={e => {
                    e.currentTarget.style.background = '#f9fafb';
                    e.currentTarget.style.color = '#374151';
                }}
                onMouseLeave={e => {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.color = '#6b7280';
                }}
            >
                {t.skipThis || '跳过本次'}
            </button>
        </Modal>
    );
};

export default ReturnPopup;
