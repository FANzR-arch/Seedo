/*
[INPUT]  ：processName, category, colors (分类颜色映射), categories (全部分类对象列表)
[OUTPUT] ：应用图标组件（24x24 固定尺寸）
[POS]    ：Dashboard、统计页的可视化列表元素
[DECISION]：四级fallback: 0.自定义分类Logo 1.本地提取 2.网络图标库 3.首字母
*/
import React, { useState, useEffect, memo } from 'react';
import iconMap from '../../assets/icon_map.json';
import { THEME_COLORS } from '../../theme';


const iconCache = new Map(); // Global cache for base64 icons

const AppIcon = memo(({ processName, path, category, colors, categories, size = 24 }) => {
    const [iconSrc, setIconSrc] = useState(null);
    const [useNetworkIcon, setUseNetworkIcon] = useState(false);
    const [imageError, setImageError] = useState(false);

    // Reset error state when processName changes
    useEffect(() => {
        setImageError(false);
        setIconSrc(null);
        setUseNetworkIcon(false);
    }, [processName, category]);

    // Check for custom category icon
    const customCategoryIcon = categories && categories.find(c => c.id === category)?.iconImage;

    useEffect(() => {
        const loadIcon = async () => {
            if (!processName) return;
            // Reset states
            setImageError(false);

            // 1. 从 Electron API 获取本地图标 (Base64)
            if (window.electronAPI && window.electronAPI.getAppIcon) {
                try {
                    // Check Cache First
                    if (iconCache.has(processName)) {
                        setIconSrc(iconCache.get(processName));
                        setUseNetworkIcon(false);
                        return;
                    }

                    // Use path if available, otherwise fallback to processName (which usually fails for full path reqs)
                    const target = path || processName;
                    const base64Icon = await window.electronAPI.getAppIcon(target);
                    if (base64Icon) {
                        iconCache.set(processName, base64Icon); // Cache it
                        setIconSrc(base64Icon);
                        setUseNetworkIcon(false);
                        return;
                    }
                } catch (e) {
                    console.warn('Local icon fetch failed:', e);
                }
            }

            // 2. 查找网络图标库映射
            const normalizedName = processName.toLowerCase().replace(/\.exe$/i, '');
            if (iconMap[normalizedName]) {
                setIconSrc(iconMap[normalizedName]);
                setUseNetworkIcon(true);
                return;
            }

            // 3. 最终回退：设为空
            setIconSrc(null);
            setUseNetworkIcon(false);
        };

        loadIcon();
    }, [processName]);

    // Render Logic

    // Fallback 0: 如果没有 App 图标但有自定义分类图标，显示分类图标
    if (customCategoryIcon && !iconSrc && !useNetworkIcon && !imageError) {
        return (
            <div className="app-icon" style={{
                width: size, height: size, flexShrink: 0,
                background: 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                overflow: 'hidden', border: '1px solid var(--border-color)',
                borderRadius: '0px' // Sharp corners
            }}>
                <img
                    src={customCategoryIcon}
                    alt={category}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={() => setImageError(true)}
                />
            </div>
        );
    }

    // Normal: 显示 App 图标
    if (iconSrc && !imageError) {
        return (
            <div className="app-icon-frame" style={{ width: size, height: size, flexShrink: 0 }}>
                <img
                    src={iconSrc}
                    alt={processName}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    onError={() => {
                        if (useNetworkIcon) {
                            setImageError(true);
                        } else {
                            setImageError(true);
                        }
                    }}
                />
            </div>
        );
    }

    // Fallback: 首字母
    return (
        <div className="app-icon-frame" style={{
            width: size,
            height: size,
            flexShrink: 0,
            background: (colors && colors[category]) || THEME_COLORS.Social,
            color: '#000',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: `${size * 0.5}px`, // Dynamic font size
            fontWeight: 800,
            borderRadius: '0px'
        }}>
            {processName ? processName.substring(0, 1).toUpperCase() : '?'}
        </div>
    );
});

export default AppIcon;
