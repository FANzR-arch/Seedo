/*
[INPUT]  ：idleData, t, onTagSelect (=> Promise<boolean>), tags, onClose
[OUTPUT] ：AFK回归弹窗 - Neubrutalism风格
[POS]    ：独立Tauri窗口 / 主窗口内嵌弹层
[DECISION]：标签来源于用户配置的离线标签（tags），仅在为空时回退到内置列表。
            副作用（关闭窗口）不放在 setState updater 中；onClose 存在 ref 里，
            避免父组件每次重渲染都重置 15s 倒计时。
*/
import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Clock } from "lucide-react";
import { MOTION_DURATION_FAST, MOTION_EASE } from "../styles/motion";
import { addPendingAway } from "../utils/pendingAway";

const COUNTDOWN_SECS = 15;

// Fallback only — ids match the builtin seed tags in the backend
const FALLBACK_TAGS = [
  { id: "rest", label: "休息", emoji: "🛌", color: "#A7F3D0" },
  { id: "meeting", label: "会议", emoji: "💬", color: "#FBCFE8" },
  { id: "food", label: "吃饭", emoji: "🍽️", color: "#FDE68A" },
  { id: "exercise", label: "健身", emoji: "🏃", color: "#BFDBFE" },
  { id: "phone", label: "手机", emoji: "📱", color: "#FEF3C7" },
  { id: "thinking", label: "思考", emoji: "💡", color: "#E0E7FF" },
  { id: "commute", label: "通勤", emoji: "🚗", color: "#CBD5E1" },
  { id: "study", label: "学习", emoji: "📚", color: "#D8B4FE" },
];

const formatDuration = (secs, t = {}) => {
  const s = Math.max(0, Math.round(Number(secs) || 0));
  if (s < 60) return `${s} ${t.unitSec || "秒"}`;
  const m = Math.floor(s / 60);
  return m < 60
    ? `${m} ${t.unitMin || "分钟"}`
    : `${(s / 3600).toFixed(1)} ${t.unitHour || "小时"}`;
};

const closeStandaloneWindow = () =>
  import("@tauri-apps/api/window")
    .then(({ getCurrentWindow }) => getCurrentWindow().close())
    .catch(() => {});

const ReturnPopup = ({
  isOpen,
  onClose,
  idleData,
  t = {},
  tags,
  onTagSelect,
  isStandalone = false,
}) => {
  const [countdown, setCountdown] = useState(COUNTDOWN_SECS);
  const [submittingId, setSubmittingId] = useState(null);
  const [error, setError] = useState("");
  const onCloseRef = useRef(onClose);
  const closedRef = useRef(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const idleDataRef = useRef(idleData);
  idleDataRef.current = idleData;

  // `recorded` = the period was saved with a tag. Otherwise (skip, Esc,
  // timeout) keep it in the backfill queue shown on the 离座 page.
  const closeOnce = useCallback(
    (recorded = false) => {
      if (closedRef.current) return;
      closedRef.current = true;
      if (!recorded) {
        const d = idleDataRef.current;
        if (d) addPendingAway(d.start_ts, d.duration_secs);
      }
      if (isStandalone) closeStandaloneWindow();
      onCloseRef.current?.();
    },
    [isStandalone],
  );

  // Reset state whenever the popup opens or a new idle period arrives
  const idleKey = `${idleData?.start_ts ?? ""}|${idleData?.duration_secs ?? ""}`;
  useEffect(() => {
    closedRef.current = false;
    setCountdown(COUNTDOWN_SECS);
    setError("");
    setSubmittingId(null);
  }, [isOpen, idleKey]);

  // Countdown: pure updater, side effects handled below
  const paused = submittingId !== null || Boolean(error);
  useEffect(() => {
    if (!isOpen || paused) return undefined;
    const timer = setInterval(() => {
      setCountdown((p) => (p <= 1 ? 0 : p - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, paused, idleKey]);

  useEffect(() => {
    if (isOpen && countdown === 0) closeOnce();
  }, [isOpen, countdown, closeOnce]);

  // [FIX] Prevent white flash: Show window only after content is ready
  useEffect(() => {
    if (!isStandalone) return;
    let raf2;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        import("@tauri-apps/api/window")
          .then(({ getCurrentWindow }) => {
            const win = getCurrentWindow();
            win.show();
            win.setFocus();
          })
          .catch(() => {});
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [isStandalone]);

  // Esc = skip
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") closeOnce();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, closeOnce]);

  const handleClick = async (tag) => {
    if (submittingId !== null) return;
    setSubmittingId(tag.id);
    setError("");
    let ok = false;
    try {
      ok = (await onTagSelect?.(tag, idleData)) !== false;
    } catch (e) {
      console.error("[ReturnPopup] onTagSelect failed:", e);
      ok = false;
    }
    if (ok) {
      closeOnce(true);
    } else {
      setSubmittingId(null);
      setError(t.offlineSaveFailed || "记录失败，请重试");
    }
  };

  const visibleTags = Array.isArray(tags) && tags.length > 0 ? tags : FALLBACK_TAGS;
  const duration = idleData?.duration_secs || 0;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="return-popup"
          role="dialog"
          aria-modal="true"
          aria-labelledby="return-popup-title"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: MOTION_DURATION_FAST, ease: MOTION_EASE }}
          style={{
            position: "fixed",
            inset: 0,
            margin: isStandalone ? "16px" : "auto",
            width: isStandalone ? "auto" : "min(480px, calc(100vw - 32px))",
            height: isStandalone ? "auto" : "fit-content",
            maxHeight: "calc(100vh - 32px)",
            overflowY: "auto",
            zIndex: 5000,
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            padding: "20px",
            backgroundColor: "var(--bg-primary)",
            color: "var(--text-main)",
            border: isStandalone ? "none" : "var(--border-width) solid var(--border-color)",
            boxShadow: isStandalone ? "none" : "var(--shadow-hard)",
          }}
        >
          {/* 标题 */}
          <h1
            id="return-popup-title"
            style={{ margin: 0, fontSize: "20px", fontWeight: 700, color: "var(--text-main)" }}
          >
            {t.awayRecordTitle || "离座记录"}
          </h1>

          {/* 时长卡片 */}
          <div
            style={{
              padding: "14px",
              background: "var(--bg-secondary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span style={{ fontWeight: 500, color: "var(--text-secondary)" }}>
              {t.awayJustNow || "刚才离开了"}
            </span>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontWeight: 800,
                fontSize: "18px",
                color: "var(--text-main)",
              }}
            >
              <Clock size={18} strokeWidth={2.5} />
              <span>{formatDuration(duration, t)}</span>
            </div>
          </div>

          {/* 倒计时进度条：用 transform 代替 width 动画 */}
          <div
            style={{ height: "4px", background: "var(--divider)", overflow: "hidden" }}
            aria-hidden="true"
          >
            <div
              style={{
                height: "100%",
                width: "100%",
                background: "var(--text-dim)",
                transformOrigin: "left center",
                transform: `scaleX(${Math.min(1, countdown / COUNTDOWN_SECS)})`,
                transition: paused ? "none" : "transform 1s linear",
              }}
            />
          </div>

          {/* 标签网格 */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: "10px",
              flex: 1,
            }}
          >
            {visibleTags.map((tag) => {
              const isBusy = submittingId === tag.id;
              return (
                <motion.button
                  type="button"
                  key={tag.id}
                  whileTap={{ scale: 0.96 }}
                  disabled={submittingId !== null}
                  aria-busy={isBusy}
                  onClick={() => handleClick(tag)}
                  style={{
                    background: tag.color || "var(--bg-secondary)",
                    border: "1px solid var(--border-color)",
                    cursor: submittingId !== null ? "wait" : "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "10px 6px",
                    minHeight: "85px",
                    opacity: submittingId !== null && !isBusy ? 0.5 : 1,
                    transition: "opacity 0.15s ease",
                  }}
                >
                  <span style={{ fontSize: "34px", lineHeight: 1, marginBottom: "5px" }}>
                    {tag.emoji}
                  </span>
                  <span
                    style={{
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "var(--text-on-accent)",
                      maxWidth: "100%",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {tag.label}
                  </span>
                </motion.button>
              );
            })}
          </div>

          {error && (
            <div
              role="alert"
              style={{
                padding: "10px 12px",
                border: "1px solid var(--red-main)",
                background: "var(--red-muted)",
                color: "var(--text-main)",
                fontWeight: 700,
                fontSize: "13px",
              }}
            >
              {error}
            </div>
          )}

          {/* 跳过按钮 */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => closeOnce(false)}
            title={t.skipRecordHint || "可稍后在「离座」页补录"}
            style={{
              padding: "14px",
              background: "var(--bg-tertiary)",
              border: "1px solid var(--border-color)",
              fontWeight: 700,
              fontSize: "15px",
              cursor: "pointer",
              color: "var(--text-main)",
            }}
          >
            {t.skipRecord || "跳过记录"}
            {!paused && ` (${countdown}s)`}
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default ReturnPopup;
