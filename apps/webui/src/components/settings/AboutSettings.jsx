/*
[INPUT]  ：t (翻译字典)
[OUTPUT] ：展示应用名称、版本号及 GitHub 源码仓库链接
[POS]    ：设置页 (Settings.jsx) 的"关于"子组件
[DECISION]：使用 t 翻译字典实现中英文切换，版本号升至 3.9.1。
*/
import React, { useState } from "react";
import { Copy, CheckCircle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const AboutSettings = ({ t }) => {
  const [showContact, setShowContact] = useState(false);
  const [copied, setCopied] = useState(false);

  const xhsLink = "https://xhslink.com/m/9prwPCA7jsG";

  const handleCopy = () => {
    navigator.clipboard.writeText(xhsLink).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <>
      <div
        className="brutalist-card"
        style={{ padding: "24px", textAlign: "center" }}
      >
        <h2 style={{ fontSize: "2rem", fontWeight: 800, marginBottom: "8px" }}>
          SEEDO
        </h2>
        <p style={{ color: "var(--text-dim)", marginBottom: "24px" }}>
          {t.appSlogan}
        </p>
        <p style={{ marginBottom: "8px" }}>{t.version} v4.3.2 (Phase 9)</p>
        <div
          style={{
            marginTop: "24px",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            alignItems: "center",
          }}
        >
          <button
            onClick={() => {
              import("../../tauriAPI").then((m) => m.tauriAPI.openLogsDir());
            }}
            className="brutalist-btn"
            style={{
              fontSize: "0.85rem",
              padding: "8px 16px",
              backgroundColor: "var(--bg-secondary)",
            }}
          >
            📂 {t.openLogs || "查看运行日志"}
          </button>

          <button
            onClick={() => setShowContact(true)}
            style={{
              background: "none",
              border: "none",
              color: "var(--accent-primary)",
              fontWeight: 700,
              cursor: "pointer",
              fontSize: "1rem",
              textDecoration: "underline",
            }}
          >
            {t.openSource}
          </button>
        </div>
      </div>

      {/* Contact Modal */}
      <AnimatePresence>
        {showContact && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "transparent",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 9999,
              padding: "20px",
              pointerEvents: "auto",
            }}
            onClick={() => setShowContact(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              style={{
                backgroundColor: "var(--bg-primary)",
                border: "2px solid var(--border-color)",
                padding: "12px",
                boxShadow: "5px 5px 0px 0px var(--border-color)",
                width: "100%",
                maxWidth: "380px",
                textAlign: "center",
                position: "relative",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  width: "100%",
                  borderRadius: "2px",
                  overflow: "hidden",
                }}
              >
                <img
                  src="/xhs_qr.jpg"
                  alt="QR Code"
                  style={{ width: "100%", height: "auto", display: "block" }}
                />
              </div>

              <button
                onClick={handleCopy}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  backgroundColor: copied
                    ? "var(--green-main)"
                    : "var(--red-main)",
                  color: "white",
                  padding: "12px",
                  fontWeight: 900,
                  fontSize: "0.95rem",
                  border: "2px solid var(--border-color)",
                  boxShadow: "3px 3px 0px 0px var(--border-color)",
                  cursor: "pointer",
                  transition: "all 0.2s",
                }}
              >
                {copied ? <CheckCircle size={18} /> : <Copy size={18} />}
                {copied ? "已复制到剪贴板" : "复制小红书链接"}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default AboutSettings;
