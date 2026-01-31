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
                background: '#FFFDF7'
            }}
        >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Clock size={24} />
                    <span style={{ fontWeight: 800, fontSize: '1.1rem' }}>
                        {t.whereWereYou || '🕐 刚才去哪儿了？'}
                    </span>
                </div>
                <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.9rem', opacity: 0.6 }}>
                    {countdown}s
                </span>
            </div>

            {/* Progress Bar */}
            <div style={{ height: '4px', background: '#e0e0e0', marginBottom: '16px', borderRadius: '2px' }}>
                <div style={{
                    height: '100%',
                    width: `${(countdown / 15) * 100}%`,
                    background: UIcolor.基础色.绿.主,
                    transition: 'width 0.5s linear',
                    borderRadius: '2px'
                }} />
            </div>

            {/* Duration Display */}
            <div style={{
                padding: '12px',
                background: 'rgba(0,0,0,0.03)',
                borderRadius: '8px',
                marginBottom: '16px',
                fontWeight: 600
            }}>
                {t.youWereAway || '你离开了'} <strong>{formatDuration(durationSecs)}</strong>
            </div>

            {/* Tags Grid */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '10px',
                marginBottom: '16px'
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
                            padding: '14px 8px',
                            border: `2px solid ${UIcolor.基础色.纯黑}`,
                            background: tag.color,
                            cursor: 'pointer',
                            fontSize: '0.85rem',
                            fontWeight: 700,
                            transition: 'all 0.1s ease'
                        }}
                        className="brutalist-btn"
                    >
                        <span style={{ fontSize: '1.5rem', marginBottom: '4px' }}>{tag.emoji}</span>
                        <span>{tag.label}</span>
                    </button>
                ))}
            </div>

            {/* Skip Button */}
            <button
                onClick={onClose}
                style={{
                    width: '100%',
                    padding: '10px',
                    background: 'transparent',
                    border: `1px solid ${UIcolor.基础色.纯黑}`,
                    color: '#666',
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                    fontWeight: 600
                }}
            >
                {t.skipThis || '跳过本次'}
            </button>
        </Modal>
    );
};

export default ReturnPopup;
