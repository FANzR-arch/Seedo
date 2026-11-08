/*
[INPUT]  ：window CustomEvents ('ai_generation_complete', 'ai_generation_error', 'seedo_toast')
[OUTPUT] ：Floating toast stack at bottom right
[POS]    ：Global Application UI layer (rendered once in App.jsx)
[DECISION]：Single self-managing toast host for AI results and general app
            feedback (see utils/toast.js). Framer Motion handles enter/exit
            and re-flow so toasts don't pop in/out abruptly.
*/
import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, Sparkles, X } from "lucide-react";

let seq = 0;
const nextId = () => `ai${Date.now()}_${++seq}`;

const TOAST_MOTION = {
  initial: { opacity: 0, x: 40, scale: 0.98 },
  animate: { opacity: 1, x: 0, scale: 1 },
  exit: { opacity: 0, x: 40, transition: { duration: 0.15, ease: "easeIn" } },
};

export default function AIToast({ t = {} }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());
  const tRef = useRef(t);
  tRef.current = t;

  const dismiss = (id) => {
    const timer = timersRef.current.get(id);
    if (timer) clearTimeout(timer);
    timersRef.current.delete(id);
    setToasts((prev) => prev.filter((item) => item.id !== id));
  };

  const push = (toast) => {
    setToasts((prev) => [...prev.slice(-4), toast]);
    const timer = setTimeout(() => dismiss(toast.id), toast.duration ?? 6000);
    timersRef.current.set(toast.id, timer);
  };

  useEffect(() => {
    const fmt = (template, key, extra = "") =>
      String(template || "")
        .replace("{key}", key)
        .replace("{error}", extra);

    const handleComplete = (e) => {
      const tt = tRef.current;
      const key = e.detail?.key || tt.today || "今日";
      push({
        id: nextId(),
        type: "ai",
        message: fmt(
          tt.aiToastDone || "🌱 [{key}] 的日志已解析并生成复盘，快去看看吧！",
          key,
        ),
        duration: 6000,
      });
    };

    const handleError = (e) => {
      const tt = tRef.current;
      const key = e.detail?.key || tt.today || "今日";
      const detail = e.detail?.error ? String(e.detail.error) : "";
      push({
        id: nextId(),
        type: "error",
        message: fmt(
          tt.aiToastFailed || "⚠️ [{key}] 的复盘生成失败：{error}",
          key,
          detail.length > 160 ? `${detail.slice(0, 160)}…` : detail,
        ),
        duration: 8000,
      });
    };

    const handleGeneric = (e) => {
      const d = e.detail || {};
      if (!d.message) return;
      push({
        id: d.id || nextId(),
        type: d.type || "info",
        message: d.message,
        duration: d.duration ?? 4000,
      });
    };

    window.addEventListener("ai_generation_complete", handleComplete);
    window.addEventListener("ai_generation_error", handleError);
    window.addEventListener("seedo_toast", handleGeneric);

    const timers = timersRef.current;
    return () => {
      window.removeEventListener("ai_generation_complete", handleComplete);
      window.removeEventListener("ai_generation_error", handleError);
      window.removeEventListener("seedo_toast", handleGeneric);
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderIcon = (type) => {
    if (type === "error")
      return (
        <X size={16} strokeWidth={3} style={{ color: "var(--red-main)" }} />
      );
    if (type === "success")
      return (
        <CheckCircle2
          size={16}
          strokeWidth={2.5}
          style={{ color: "var(--green-main)" }}
        />
      );
    if (type === "info")
      return (
        <Info size={16} strokeWidth={2.5} style={{ color: "var(--blue-main)" }} />
      );
    return (
      <Sparkles
        size={16}
        strokeWidth={2.5}
        style={{ color: "var(--color-mint)" }}
      />
    );
  };

  return (
    <div className="ai-toast-container" aria-live="polite" role="status">
      <AnimatePresence initial={false}>
        {toasts.map((item) => (
          <motion.div
            key={item.id}
            layout
            variants={TOAST_MOTION}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ type: "spring", stiffness: 500, damping: 34 }}
            className={`brutalist-toast${item.type === "error" ? " is-error" : ""}`}
            role={item.type === "error" ? "alert" : undefined}
          >
            <div className="toast-icon">{renderIcon(item.type)}</div>
            <div className="toast-content">
              <span className="toast-text">{item.message}</span>
            </div>
            <button
              type="button"
              className="toast-close"
              onClick={() => dismiss(item.id)}
              title={t.dismiss || "关闭"}
              aria-label={t.dismiss || "关闭"}
            >
              <X size={14} strokeWidth={3} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
      <style>{`
        .ai-toast-container {
          position: fixed;
          bottom: 32px;
          right: 32px;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 16px;
          z-index: 1000000;
          pointer-events: none;
        }
        .ai-toast-container .brutalist-toast {
          background-color: var(--bg-primary);
          border: 2px solid var(--border-color);
          box-shadow: 4px 4px 0px 0px var(--shadow-color);
          padding: 14px 20px;
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 280px;
          max-width: 400px;
          pointer-events: auto;
        }
        .ai-toast-container .brutalist-toast.is-error {
          border-left: 6px solid var(--red-main);
        }
        .ai-toast-container .toast-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .ai-toast-container .toast-content {
          flex: 1;
          min-width: 0;
        }
        .ai-toast-container .toast-text {
          font-size: 13px;
          font-weight: 800;
          line-height: 1.5;
          color: var(--text-main);
          font-family: "Noto Sans SC", "JetBrains Mono", sans-serif;
          overflow-wrap: anywhere;
        }
        .ai-toast-container .toast-close {
          background: transparent;
          border: 2px solid transparent;
          cursor: pointer;
          color: var(--text-dim);
          padding: 4px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: color 0.15s ease, background-color 0.15s ease, border-color 0.15s ease;
        }
        .ai-toast-container .toast-close:hover {
          color: var(--text-on-accent);
          background: var(--red-main);
          border-color: var(--border-color);
        }
      `}</style>
    </div>
  );
}
