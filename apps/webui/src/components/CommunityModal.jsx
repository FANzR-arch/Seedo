import React, { useState } from 'react';
import Modal from './ui/Modal';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

const CommunityModal = ({ isOpen, onClose, t }) => {
    const [showXhs, setShowXhs] = useState(true);
    const [isHovered, setIsHovered] = useState(false);

    if (!isOpen) return null;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            showCloseIcon={false}
            style={{
                width: '720px',
                padding: 0,
                borderRadius: '0px',
                overflow: 'hidden',
                background: 'var(--bg-primary)',
                color: 'var(--text-main)',
                margin: 'auto', // 让 Modal 在全屏内居中
                display: 'flex',
                height: '560px' // 根据图片比例固定高度
            }}
        >
            <div style={{ display: 'flex', flexDirection: 'row', width: '100%', height: '100%' }}>

                {/* Left Side (Image Toggle) */}
                <div
                    onClick={() => setShowXhs(!showXhs)}
                    onMouseEnter={() => setIsHovered(true)}
                    onMouseLeave={() => setIsHovered(false)}
                    style={{
                        width: '50%',
                        cursor: 'pointer',
                        position: 'relative',
                        display: 'flex',
                        background: '#ffffff', // 不再依赖底色，用 cover 充满
                        overflow: 'hidden'
                    }}
                >
                    <img
                        src={showXhs ? "/xhs-card.jpg" : "/wechat-card.jpg"}
                        alt="Community QR"
                        style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover', // 关键修复：强制填充容器，彻底干掉白边/黑边
                            imageRendering: '-webkit-optimize-contrast',
                            transform: 'translateZ(0)'
                        }}
                    />

                    {/* Hover Arrows */}
                    <div style={{
                        position: 'absolute',
                        top: '50%',
                        left: '12px',
                        transform: 'translateY(-50%)',
                        opacity: isHovered ? 1 : 0,
                        transition: 'opacity 0.2s ease-in-out',
                        background: 'rgba(0,0,0,0.5)',
                        color: 'white',
                        borderRadius: '50%',
                        padding: '6px',
                        zIndex: 10,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                    }}>
                        <ChevronLeft size={20} />
                    </div>
                    <div style={{
                        position: 'absolute',
                        top: '50%',
                        right: '12px',
                        transform: 'translateY(-50%)',
                        opacity: isHovered ? 1 : 0,
                        transition: 'opacity 0.2s ease-in-out',
                        background: 'rgba(0,0,0,0.5)',
                        color: 'white',
                        borderRadius: '50%',
                        padding: '6px',
                        zIndex: 10,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                    }}>
                        <ChevronRight size={20} />
                    </div>
                </div>

                {/* Right Side (Text & Actions) */}
                <div style={{
                    width: '50%',
                    padding: '40px 32px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    position: 'relative'
                }}>
                    {/* Close Button Inside Right Pane */}
                    <button
                        onClick={onClose}
                        style={{
                            position: 'absolute',
                            top: '16px',
                            right: '16px',
                            background: 'var(--bg-secondary)',
                            border: 'none',
                            borderRadius: '50%',
                            width: '32px',
                            height: '32px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            color: 'var(--text-main)'
                        }}
                    >
                        <X size={18} />
                    </button>

                    <h2 style={{ fontSize: '26px', fontWeight: 800, margin: '40px 0 10px 0' }}>
                        {t.communityTitle}
                    </h2>
                    <div style={{ width: '40px', height: '4px', background: showXhs ? '#FF2442' : '#07C160', marginBottom: '40px', borderRadius: '2px', transition: 'background 0.3s' }}></div>

                    <p style={{ fontSize: '15px', color: 'var(--text-muted)', textAlign: 'center', marginBottom: '24px', fontWeight: 500 }}>
                        {t.communityDesc}
                    </p>
                    <p style={{ fontSize: '14px', color: 'var(--text-muted)', textAlign: 'center', whiteSpace: 'pre-line', marginBottom: '24px', lineHeight: 1.6 }}>
                        {t.communityHelp}
                    </p>

                    <button
                        onClick={onClose}
                        className="brutalist-btn"
                        style={{
                            width: '100%',
                            background: '#E9544E',
                            color: 'white',
                            fontSize: '16px',
                            fontWeight: 'bold',
                            padding: '14px',
                            marginTop: 'auto'
                        }}
                    >
                        {t.gotIt}
                    </button>

                    <p style={{ marginTop: '12px', fontSize: '12px', opacity: 0.5, cursor: 'pointer' }} onClick={() => setShowXhs(!showXhs)}>
                        点击左侧图片切换群聊 / 小红书
                    </p>
                </div>
            </div>
        </Modal>
    );
};

export default CommunityModal;
