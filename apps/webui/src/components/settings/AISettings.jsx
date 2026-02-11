/*
[INPUT]  : t (翻译函数)
[OUTPUT] : UI 组件 - AI 设置面板 (配置 Provider/API Key)
[POS]    : 设置页面 > AI 子模块
[DECISION]: 针对豆包(Doubao)提供专用配置 UI，使用 LocalStorage 存储敏感信息(API Key)。
*/
import React, { useState, useEffect } from "react";
import { Sparkles, Save, Check } from "lucide-react";
import { UIcolor } from "../../UIcolor";

const AISettings = ({ t, tauriAPI }) => {
  const [config, setConfig] = useState({
    provider: "doubao",
    apiKey: "",
    baseURL: "https://ark.cn-beijing.volces.com/api/v3",
    model: "",
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const load = async () => {
      // Try backend first
      const savedConfig = await tauriAPI.getSettings("ai_config");
      if (savedConfig) {
        try {
          const parsed = JSON.parse(savedConfig);
          setConfig((prev) => ({ ...prev, ...parsed }));
        } catch (e) {
          console.error("Failed to parse backend AI config:", e);
        }
      } else {
        // Fallback to local
        const local = localStorage.getItem("seedo_ai_config");
        if (local) {
          try {
            const parsed = JSON.parse(local);
            setConfig((prev) => ({ ...prev, ...parsed }));
          } catch (e) { }
        }
      }
    };
    load();
  }, []);

  const handleChange = (field, value) => {
    setConfig((prev) => {
      const newConfig = { ...prev, [field]: value };
      if (field === "provider" && value === "doubao") {
        newConfig.baseURL = "https://ark.cn-beijing.volces.com/api/v3";
      }
      if (field === "provider" && value === "custom" && prev.baseURL.includes("volces.com")) {
        newConfig.baseURL = "https://api.openai.com/v1";
      }
      return newConfig;
    });
    setSaved(false);
  };

  const handleSave = async () => {
    await tauriAPI.saveSettings("ai_config", JSON.stringify(config));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="settings-panel" style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
      <div style={{ width: "100%", maxWidth: "600px" }}>
        <h2 className="settings-title" style={{ justifyContent: "center", marginBottom: "32px", width: "100%" }}>
          <Sparkles size={24} color={UIcolor.基础色.纯黑} strokeWidth={2.5} />
          {t?.aiSettingsTitle || "AI Intelligence"}
        </h2>

        <div className="settings-section" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* API Endpoint */}
          <div className="form-group">
            <label style={{ display: "block", marginBottom: "8px", fontSize: "0.85rem", fontWeight: 800, color: "var(--text-main)" }}>
              {t?.aiEndpointLabel || "API Endpoint (Base URL)"}
            </label>
            <input
              type="text"
              value={config.baseURL}
              onChange={(e) => handleChange("baseURL", e.target.value)}
              placeholder="https://api.openai.com/v1"
              style={{
                width: "100%",
                padding: "12px",
                border: "2px solid var(--border-color)",
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-main)",
                fontSize: "0.95rem",
                fontFamily: "monospace"
              }}
            />
          </div>

          {/* API Key */}
          <div className="form-group">
            <label style={{ display: "block", marginBottom: "8px", fontSize: "0.85rem", fontWeight: 800, color: "var(--text-main)" }}>
              {t?.aiKeyCustom || "API Key"}
            </label>
            <input
              type="password"
              value={config.apiKey}
              onChange={(e) => handleChange("apiKey", e.target.value)}
              placeholder="sk-..."
              style={{
                width: "100%",
                padding: "12px",
                border: "2px solid var(--border-color)",
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-main)",
                fontSize: "0.95rem",
                fontFamily: "monospace"
              }}
            />
          </div>

          {/* Model Name */}
          <div className="form-group">
            <label style={{ display: "block", marginBottom: "8px", fontSize: "0.85rem", fontWeight: 800, color: "var(--text-main)" }}>
              {t?.aiModelCustom || "Model Name / ID"}
            </label>
            <input
              type="text"
              value={config.model}
              onChange={(e) => handleChange("model", e.target.value)}
              placeholder="doubao-pro-128k / gpt-4o / deepseek-chat"
              style={{
                width: "100%",
                padding: "12px",
                border: "2px solid var(--border-color)",
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-main)",
                fontSize: "0.95rem",
                fontFamily: "monospace"
              }}
            />
          </div>

          <div style={{ marginTop: "12px", display: "flex", justifyContent: "center" }}>
            <button
              onClick={handleSave}
              style={{
                padding: "12px 60px",
                background: saved ? "var(--green-main)" : UIcolor.基础色.纯黑,
                color: saved ? "var(--text-main)" : "white",
                border: `2px solid ${UIcolor.基础色.纯黑}`,
                boxShadow: saved ? "none" : "4px 4px 0 var(--border-color)",
                fontWeight: 900,
                fontSize: "1rem",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                transition: "all 0.2s",
              }}
            >
              {saved ? <Check size={20} /> : <Save size={20} />}
              {saved ? t?.saved || "Saved" : t?.save || "Save"}
            </button>
          </div>

          {/* Footer Tips */}
          <div style={{
            marginTop: "40px",
            padding: "20px",
            backgroundColor: "var(--bg-secondary)",
            border: "2px solid var(--border-color)",
            fontSize: "0.85rem",
            lineHeight: "1.6",
            color: "var(--text-dim)"
          }}>
            <p style={{ margin: "0 0 10px 0", fontWeight: 800, color: "var(--text-main)" }}>💡 {t?.aiTipsTitle || "Tips & Recommendations"}:</p>
            <ul style={{ margin: 0, paddingLeft: "18px" }}>
              <li><strong>{t?.tipProvider || "Doubao (Recommended)"}</strong>: {t?.tipDoubao || "Fast & stable in China. Supports real-time search."}</li>
              <li><strong>{t?.tipDeepseek || "DeepSeek"}</strong>: {t?.tipDeepseekDesc || "High performance-price ratio, excellent code/logic analysis."}</li>
              <li><strong>{t?.tipCustom || "Other"}</strong>: {t?.tipCustomDesc || "Compatible with OpenAI format endpoints (Claude, GPT, etc.)"}</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AISettings;
