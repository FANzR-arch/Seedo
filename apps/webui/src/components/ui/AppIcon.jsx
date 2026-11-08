/*
[INPUT]  ：processName, category, colors (分类颜色映射), categories (全部分类对象列表)
[OUTPUT] ：应用图标组件（24x24 固定尺寸）
[POS]    ：Dashboard、统计页的可视化列表元素
[DECISION]：四级fallback: 0.自定义分类Logo 1.本地提取 2.网络图标库 3.首字母
*/
import React, { useState, useEffect, memo } from "react";
import iconMap from "../../assets/icon_map.json";

const iconCache = new Map(); // Global cache for base64 icons
// [FIX #10] 缓存最大容量，超出时清除最旧的一半
const ICON_CACHE_MAX = 200;
const pruneIconCache = () => {
  if (iconCache.size >= ICON_CACHE_MAX) {
    const keysToDelete = [...iconCache.keys()].slice(
      0,
      Math.floor(ICON_CACHE_MAX / 2),
    );
    keysToDelete.forEach((k) => iconCache.delete(k));
  }
};

const AppIcon = memo(
  ({ processName, path, category, colors, categories, size = 24 }) => {
    // Seed from the cache so remounts (e.g. tab switches) don't flash the
    // letter tile before the cached icon is applied.
    const [iconSrc, setIconSrc] = useState(
      () => (path && iconCache.get(path)) || null,
    );
    const [useNetworkIcon, setUseNetworkIcon] = useState(false);
    const [imageError, setImageError] = useState(false);

    // Check for custom category icon (image stored as iconImage, or as icon when iconType is image)
    const categoryObj = categories && categories.find((c) => c.id === category);
    const customCategoryIcon =
      categoryObj?.iconImage ||
      (categoryObj?.iconType === "image" &&
      typeof categoryObj?.icon === "string" &&
      /^(data:|https?:|asset:|blob:)/.test(categoryObj.icon)
        ? categoryObj.icon
        : null);

    useEffect(() => {
      setImageError(false);
    }, [processName, path, customCategoryIcon]);

    useEffect(() => {
      // Ignore late responses after processName/path changed or unmount, so a
      // slow lookup for a previous item can't overwrite the current icon.
      let cancelled = false;
      const loadIcon = async () => {
        if (!processName) {
          setIconSrc(null);
          setUseNetworkIcon(false);
          return;
        }
        // Reset states
        setImageError(false);
        const cachedNow = path && iconCache.get(path);
        if (!cachedNow) {
          setIconSrc(null);
          setUseNetworkIcon(false);
        }

        // 1. 从 Tauri API 获取本地图标 (Base64)
        // 只有当 path 存在且看起来像完整路径时才尝试
        if (path && (path.includes("\\") || path.includes("/"))) {
          try {
            // Check Cache First
            if (iconCache.has(path)) {
              const cachedIcon = iconCache.get(path);
              if (cachedIcon) {
                // 只使用成功缓存的图标
                setIconSrc(cachedIcon);
                setUseNetworkIcon(false);
                return;
              }
            }

            const api = window.tauriAPI;
            if (api && api.getAppIcon) {
              const base64Icon = await api.getAppIcon(path);
              if (cancelled) return;
              if (base64Icon) {
                pruneIconCache(); // 超出容量时修剪
                iconCache.set(path, base64Icon); // Cache it
                setIconSrc(base64Icon);
                setUseNetworkIcon(false);
                return;
              }
            }
          } catch (e) {
            console.warn("Local icon fetch failed for path:", path, e);
            // 不缓存失败结果，继续尝试其他方法
          }
        }

        // 2. 查找网络图标库映射
        const normalizedName = processName.toLowerCase().replace(/\.exe$/i, "");
        if (iconMap[normalizedName]) {
          setIconSrc(iconMap[normalizedName]);
          setUseNetworkIcon(true);
          return;
        }

        // 3. 网站 Favicon (DuckDuckGo Service)
        // 如果 processName 看起来像域名 (有 . 且没空格 且没 .exe) 或者是已知的 Web App
        if (
          !path &&
          processName.includes(".") &&
          !processName.includes(" ") &&
          !processName.endsWith(".exe")
        ) {
          // Remove www. if exists (though backend should handle it)
          const domain = processName.replace(/^www\./, "");
          // Use a high-quality favicon service
          setIconSrc(`https://icons.duckduckgo.com/ip3/${domain}.ico`);
          setUseNetworkIcon(true);
          return;
        }

        // 4. 最终回退：设为空
        setIconSrc(null);
        setUseNetworkIcon(false);
      };

      loadIcon();
      return () => {
        cancelled = true;
      };
    }, [processName, path]);

    // Render Logic

    // Fallback 0: 如果没有 App 图标但有自定义分类图标，显示分类图标
    if (customCategoryIcon && !iconSrc && !useNetworkIcon && !imageError) {
      return (
        <div
          className="app-icon"
          style={{
            width: size,
            height: size,
            flexShrink: 0,
            background: "transparent",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
            borderRadius: "0px", // Sharp corners
          }}
        >
          <img
            src={customCategoryIcon}
            alt={category}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
            onError={() => setImageError(true)}
          />
        </div>
      );
    }

    // Normal: 显示 App 图标
    if (iconSrc && !imageError) {
      return (
        <div
          className="app-icon-frame"
          style={{ width: size, height: size, flexShrink: 0 }}
        >
          <img
            src={iconSrc}
            alt={processName}
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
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
      <div
        className="app-icon-frame"
        style={{
          width: size,
          height: size,
          flexShrink: 0,
          background: (colors && colors[category]) || "#b7b7a4",
          color: "var(--text-on-accent)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: `${size * 0.5}px`, // Dynamic font size
          fontWeight: 800,
          borderRadius: "0px",
        }}
      >
        {processName ? processName.substring(0, 1).toUpperCase() : "?"}
      </div>
    );
  },
);

export default AppIcon;
