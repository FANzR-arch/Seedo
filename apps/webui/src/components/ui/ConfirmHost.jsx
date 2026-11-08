/*
[INPUT]  ：window 'seedo_confirm' events (from utils/toast.js confirmDialog)
[OUTPUT] ：Themed confirm dialog
[POS]    ：Global UI layer, mounted once in App.jsx
[DECISION]：One shared confirm dialog instead of window.confirm() scattered across components.
*/
import React, { useEffect, useRef, useState } from "react";
import Modal from "./Modal";

export default function ConfirmHost({ t = {} }) {
  const [queue, setQueue] = useState([]);
  const current = queue[0] || null;
  const confirmBtnRef = useRef(null);

  useEffect(() => {
    const onConfirm = (e) => {
      e.detail.__accepted = true;
      setQueue((q) => [...q, e.detail]);
    };
    window.addEventListener("seedo_confirm", onConfirm);
    return () => window.removeEventListener("seedo_confirm", onConfirm);
  }, []);

  useEffect(() => {
    if (current) {
      const id = requestAnimationFrame(() => confirmBtnRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [current]);

  const settle = (value) => {
    if (!current) return;
    current.resolve(value);
    setQueue((q) => q.slice(1));
  };

  return (
    <Modal
      isOpen={Boolean(current)}
      onClose={() => settle(false)}
      title={current?.title || t.confirmTitle || "确认操作"}
      style={{ width: "420px", maxWidth: "92vw" }}
      zIndex={1000001}
    >
      {current?.message && (
        <p
          style={{
            margin: "0 0 24px",
            lineHeight: 1.6,
            color: "var(--text-main)",
            whiteSpace: "pre-wrap",
          }}
        >
          {current.message}
        </p>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
        <button
          type="button"
          className="brutalist-btn"
          style={{ background: "var(--bg-secondary)", color: "var(--text-main)" }}
          onClick={() => settle(false)}
        >
          {current?.cancelText || t.cancel || "取消"}
        </button>
        <button
          type="button"
          ref={confirmBtnRef}
          className="brutalist-btn"
          style={
            current?.danger
              ? { background: "var(--red-main)", color: "var(--text-on-accent, #fff)" }
              : undefined
          }
          onClick={() => settle(true)}
        >
          {current?.confirmText || t.confirm || "确认"}
        </button>
      </div>
    </Modal>
  );
}
