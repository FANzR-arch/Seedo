/*
[INPUT]  ：t (翻译字典)
[OUTPUT] ：展示应用名称、版本号及 GitHub 源码仓库链接
[POS]    ：设置页 (Settings.jsx) 的"关于"子组件
[DECISION]：使用 t 翻译字典实现中英文切换，版本号升至 3.9.1。
*/
import React from "react";

const AboutSettings = ({ t }) => {
  return (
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
      <p style={{ marginBottom: "8px" }}>{t.version} v4.3.1 (Phase 9)</p>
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

        <a
          href="https://github.com/FANzR-arch/20260110_Seedo_v2"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            color: "var(--accent-primary)",
            textDecoration: "none",
            fontWeight: 700,
          }}
        >
          {t.openSource}
        </a>
      </div>
    </div>
  );
};

export default AboutSettings;
