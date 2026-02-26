/*
[INPUT]  ：Listen to window CustomEvents ('ai_generation_complete')
[OUTPUT] ：Floating Toast Notification array at bottom right
[POS]    ：Global Application UI layer (rendered anywhere, usually App.jsx)
[DECISION]：Implementing a standalone, self-managing toast component to catch AI fulfillment events globally. Uses pure React state and simple CSS animations to keep footprint small. Fully matching Neubrutalism design specs.
*/
import React, { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";

export default function AIToast() {
    const [toasts, setToasts] = useState([]);

    useEffect(() => {
        const handleComplete = (e) => {
            const key = e.detail?.key || "今日";
            const newToast = {
                id: Date.now(),
                key,
                message: `🌱 [${key}] 的日志已解析并生成复盘，快去看看吧！`,
            };
            setToasts((prev) => [...prev, newToast]);

            // Auto dismiss after 6 seconds
            setTimeout(() => {
                setToasts((prev) => prev.filter((t) => t.id !== newToast.id));
            }, 6000);
        };

        const handleError = (e) => {
            const key = e.detail?.key || "今日";
            const newToast = {
                id: Date.now(),
                key,
                isError: true,
                message: `⚠️ [${key}] 的复盘因网络或 API 错误生成失败。`,
            };
            setToasts((prev) => [...prev, newToast]);

            setTimeout(() => {
                setToasts((prev) => prev.filter((t) => t.id !== newToast.id));
            }, 6000);
        };

        window.addEventListener("ai_generation_complete", handleComplete);
        window.addEventListener("ai_generation_error", handleError);

        return () => {
            window.removeEventListener("ai_generation_complete", handleComplete);
            window.removeEventListener("ai_generation_error", handleError);
        };
    }, []);

    if (toasts.length === 0) return null;

    return (
        <div className="ai-toast-container">
            {toasts.map((t) => (
                <div key={t.id} className="brutalist-toast">
                    <div className="toast-icon">
                        {t.isError ? (
                            <X size={16} strokeWidth={3} style={{ color: "var(--red-main)" }} />
                        ) : (
                            <Sparkles size={16} strokeWidth={2.5} style={{ color: "var(--color-mint)" }} />
                        )}
                    </div>
                    <div className="toast-content">
                        <span className="toast-text">{t.message}</span>
                    </div>
                    <button
                        className="toast-close"
                        onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                        title="Dismiss"
                    >
                        <X size={14} strokeWidth={3} />
                    </button>
                </div>
            ))}
            <style>{`
        .ai-toast-container {
          position: fixed;
          bottom: 32px;
          right: 32px;
          display: flex;
          flex-direction: column;
          gap: 16px;
          z-index: 1000000;
          pointer-events: none;
        }
        .ai-toast-container .brutalist-toast {
          background-color: var(--bg-primary);
          border: 2px solid var(--border-color);
          box-shadow: 4px 4px 0px 0px var(--border-color);
          padding: 14px 20px;
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 280px;
          max-width: 400px;
          pointer-events: auto;
          animation: ai-toast-slide-in-right 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards;
        }
        .ai-toast-container .toast-icon {
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .ai-toast-container .toast-content {
          flex: 1;
        }
        .ai-toast-container .toast-text {
          font-size: 13px;
          font-weight: 800;
          line-height: 1.5;
          color: var(--text-main);
          font-family: "Noto Sans SC", "JetBrains Mono", sans-serif;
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
          transition: all 0.2s;
        }
        .ai-toast-container .toast-close:hover {
          color: var(--color-white);
          background: var(--red-main);
          border-color: var(--border-color);
        }
        @keyframes ai-toast-slide-in-right {
          from { opacity: 0; transform: translateX(40px); }
          to { opacity: 1; transform: translateX(0); }
        }
      `}</style>
        </div>
    );
}
