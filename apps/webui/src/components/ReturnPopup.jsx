/*
[INPUT]  ：idleData, t, onTagSelect, tags
[OUTPUT] ：AFK回归弹窗 - Neubrutalism风格
[POS]    ：独立Tauri窗口
[DECISION]：完全简化，去掉所有多余wrapper，直接渲染到窗口
*/
import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Clock } from "lucide-react";

const TAGS = [
  { id: "rest", label: "休息", emoji: "🛌", color: "#A7F3D0" },
  { id: "meeting", label: "会议", emoji: "💬", color: "#FBCFE8" },
  { id: "food", label: "吃饭", emoji: "🍽️", color: "#FDE68A" },
  { id: "exercise", label: "健身", emoji: "🏃", color: "#BFDBFE" },
  { id: "phone", label: "手机", emoji: "📱", color: "#FEF3C7" },
  { id: "thinking", label: "思考", emoji: "💡", color: "#E0E7FF" },
  { id: "commute", label: "通勤", emoji: "🚗", color: "#CBD5E1" },
  { id: "study", label: "学习", emoji: "📚", color: "#D8B4FE" },
  { id: "video", label: "刷视频", emoji: "💻", color: "#C4B5FD" },
];

const formatDuration = (secs) => {
  if (secs < 60) return `${secs} sec`;
  const m = Math.floor(secs / 60);
  return m < 60 ? `${m} min` : `${(secs / 3600).toFixed(1)} hr`;
};

const ReturnPopup = ({
  isOpen,
  onClose,
  idleData,
  t,
  onTagSelect,
  isStandalone = false,
}) => {
  const [countdown, setCountdown] = useState(15);

  useEffect(() => {
    if (!isOpen) {
      setCountdown(15);
      return;
    }
    const timer = setInterval(() => {
      setCountdown((p) => {
        if (p <= 1) {
          clearInterval(timer);
          if (isStandalone)
            import("@tauri-apps/api/window").then(({ getCurrentWindow }) =>
              getCurrentWindow().close(),
            );
          onClose();
          return 0;
        }
        return p - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, onClose, isStandalone]);

  // [FIX] Prevent white flash: Show window only after content is ready
  useEffect(() => {
    if (isStandalone) {
      // Use double RAF to ensure paint is done
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          import("@tauri-apps/api/window").then(({ getCurrentWindow }) => {
            const win = getCurrentWindow();
            win.show();
            win.setFocus();
          });
        });
      });
    }
  }, [isStandalone]);

  const handleClick = (tag) => {
    onTagSelect?.(tag, idleData);
    if (isStandalone)
      import("@tauri-apps/api/window").then(({ getCurrentWindow }) =>
        getCurrentWindow().close(),
      );
    onClose();
  };

  if (!isOpen) return null;

  const duration = idleData?.duration_secs || 0;

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.12 }}
        style={{
          position: "fixed",
          inset: 0,
          margin: "16px", // 减小外边距
          display: "flex",
          flexDirection: "column",
          gap: "12px", // 减小元素间距
          padding: "20px", // 减小内边距
          backgroundColor: "#faf8f3",
        }}
      >
        {/* 标题 */}
        <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 700 }}>
          离座记录
        </h1>

        {/* 时长卡片 - 去掉边框 */}
        <div
          style={{
            padding: "14px",
            background: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span style={{ fontWeight: 500, color: "#555" }}>刚才离开了</span>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              fontWeight: 800,
              fontSize: "18px",
            }}
          >
            <Clock size={18} strokeWidth={2.5} />
            <span>{formatDuration(duration)}</span>
          </div>
        </div>

        <div style={{ height: "4px", background: "#ddd" }}>
          {/* [FIX #2] 除以初始倒计时值 15，而非 9999 */}
          <div
            style={{
              height: "100%",
              background: "#999",
              width: `${Math.min(100, (countdown / 15) * 100)}%`,
              transition: "width 1s linear",
            }}
          />
        </div>

        {/* 标签网格 */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: "10px", // 减小卡片间距
            flex: 1,
          }}
        >
          {TAGS.map((tag) => (
            <motion.button
              key={tag.id}
              whileTap={{ scale: 0.96 }}
              onClick={() => handleClick(tag)}
              style={{
                background: tag.color,
                border: "1px solid #000",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "10px 6px", // 减小内边距
                minHeight: "85px", // 减小卡片高度
              }}
            >
              <span
                style={{ fontSize: "34px", lineHeight: 1, marginBottom: "5px" }}
              >
                {tag.emoji}
              </span>
              <span
                style={{ fontSize: "13px", fontWeight: 700, color: "#000" }}
              >
                {tag.label}
              </span>
            </motion.button>
          ))}
        </div>

        {/* 跳过按钮 */}
        <motion.button
          whileTap={{ scale: 0.98 }}
          onClick={onClose}
          style={{
            padding: "14px",
            background: "#f1f1f1",
            border: "1px solid #000", // 细边框
            fontWeight: 700,
            fontSize: "15px",
            cursor: "pointer",
            color: "#333",
          }}
        >
          跳过记录 ({countdown}s)
        </motion.button>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
};

export default ReturnPopup;
