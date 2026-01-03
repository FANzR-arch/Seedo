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
            <div className="app-icon-frame">
                <img src={iconSrc} alt={processName} style={{ width: 24, height: 24, objectFit: 'contain' }} />
            </div>
        );
    }

    return (
        <div className="app-icon-frame" style={{
            background: COLORS[category] || '#fff',
            color: '#000' // Dark text for contrast
        }}>
            {processName ? processName.substring(0, 1).toUpperCase() : '?'}
        </div>
    );
});

export default AppIcon;
