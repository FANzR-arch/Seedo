/*
[INPUT]  ：t (翻译字典)
[OUTPUT] ：展示应用名称、版本号及 GitHub 源码仓库链接
[POS]    ：设置页 (Settings.jsx) 的"关于"子组件
[DECISION]：使用 t 翻译字典实现中英文切换，版本号升至 3.9.1。
*/
import React, { useState } from "react";
import { X, ExternalLink } from "lucide-react";

const AboutSettings = ({ t }) => {
  const [showContact, setShowContact] = useState(false);

  return (
    <div
      className="brutalist-card"
      style={{ padding: "24px", textAlign: "center", position: "relative" }}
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

      {/* Contact Modal */}
      {showContact && (
        <div style={{
          position: "fixed",
          inset: 0,
          backgroundColor: "rgba(0,0,0,0.4)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          backdropFilter: "blur(2px)"
        }} onClick={() => setShowContact(false)}>
          <div
            style={{
              backgroundColor: "var(--bg-primary)",
              border: "4px solid var(--border-color)",
              padding: "32px",
              boxShadow: "8px 8px 0px 0px var(--border-color)",
              maxWidth: "320px",
              textAlign: "center",
              position: "relative"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowContact(false)}
              style={{
                position: "absolute",
                top: "8px",
                right: "8px",
                background: "none",
                border: "none",
                cursor: "pointer",
                color: "var(--text-main)"
              }}
            >
              <X size={20} />
            </button>
            <h3 style={{ marginBottom: "20px", fontWeight: 900 }}>小红书 @Seedo</h3>
            <div style={{ border: "2px solid var(--border-color)", marginBottom: "20px", padding: "8px", backgroundColor: "#fff" }}>
              <img
                src="/xhs_qr.jpg"
                alt="QR Code"
                style={{ width: "100%", height: "auto", display: "block" }}
              />
            </div>
            <a
              href="https://xhslink.com/m/9prwPCA7jsG"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                backgroundColor: "var(--red-main)",
                color: "white",
                padding: "10px",
                textDecoration: "none",
                fontWeight: 800,
                border: "2px solid var(--border-color)",
                boxShadow: "4px 4px 0px 0px var(--border-color)"
              }}
            >
              <ExternalLink size={16} />
              前往主页
            </a>
          </div>
        </div>
      )}
    </div>
  );
};

export default AboutSettings;
