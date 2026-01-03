/*
[INPUT]  ：processName (进程名), category (分类), colors (颜色映射对象)
[OUTPUT] ：应用图标显示组件，支持图标图片或降级文字显示
[POS]    ：UI 基础组件，被 Dashboard 等组件调用，提供统一的图标展示能力
[DECISION]：采用三级降级策略（缓存图标 → 手动图标 → 文字首字母），使用全局缓存 Map 避免重复加载
*/
import React, { useState, useEffect, memo } from 'react';

const globalIconCache = new Map();

const AppIcon = memo(({ processName, category, colors }) => {
    const [iconSrc, setIconSrc] = useState(globalIconCache.get(processName) || null);

    useEffect(() => {
        if (iconSrc || !processName) return;

        const timer = setTimeout(() => {
            // Strategy: Try Cache (Auto-Extracted) -> Manual Icon -> Fallback
            const cacheUrl = `/icons/cache/${processName}.png`;
            const manualUrl = `/icons/${processName}.png`; // Legacy/Manual override

            const tryLoad = (url, onSuccess, onError) => {
                const img = new Image();
                img.src = url;
                img.onload = onSuccess;
                img.onerror = onError;
            };

            tryLoad(cacheUrl,
                () => { // Cache Hit
                    setIconSrc(cacheUrl);
                    globalIconCache.set(processName, cacheUrl);
                },
                () => { // Cache Miss -> Try Manual
                    tryLoad(manualUrl,
                        () => {
                            setIconSrc(manualUrl);
                            globalIconCache.set(processName, manualUrl);
                        },
                        () => { /* No icon found, keep null */ }
                    );
                }
            );
        }, 50); // 延迟加载，避免阻塞主渲染

        return () => clearTimeout(timer);
    }, [processName, iconSrc]);

    // Default colors if not provided
    const COLORS = colors || {
        Dev: '#a7f3d0', Work: '#fde68a', Entertainment: '#fbcfe8', Unclassified: '#94a3b8'
    };

    if (iconSrc) {
        return (
            <div className="app-icon-frame" style={{ width: 24, height: 24, flexShrink: 0 }}>
                <img src={iconSrc} alt={processName} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            </div>
        );
    }

    return (
        <div className="app-icon-frame" style={{
            width: 24,
            height: 24,
            flexShrink: 0,
            background: COLORS[category] || '#cbd5e1',
            color: '#000', // Dark text for contrast
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '12px',
            fontWeight: 800
        }}>
            {processName ? processName.substring(0, 1).toUpperCase() : '?'}
        </div>
    );
});

export default AppIcon;
