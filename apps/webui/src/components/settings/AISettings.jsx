/*
[INPUT]  : t (翻译函数)
[OUTPUT] : UI 组件 - AI 设置面板 (配置 Provider/API Key)
[POS]    : 设置页面 > AI 子模块
[DECISION]: 针对豆包(Doubao)提供专用配置 UI，使用 LocalStorage 存储敏感信息(API Key)。
*/
import React, { useState, useEffect } from "react";
import { Sparkles, Save, Check } from "lucide-react";
import { UIcolor } from "../../UIcolor";

const PROVIDERS = {
  doubao: {
    name: "豆包 (Doubao)",
    baseURL: "https://ark.cn-beijing.volces.com/api/v3",
    defaultModel: "doubao-seed-1-6-251015",
    placeholder: "doubao-seed-1-6-251015",
    desc: "推荐国内用户。速度快，支持联网搜索。",
  },
  openai: {
    name: "OpenAI (官方)",
    baseURL: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    placeholder: "gpt-4o-mini",
    desc: "标准 API 格式。需要科学上网。",
  },
  gemini: {
    name: "Google Gemini (Native)",
    baseURL: "https://generativelanguage.googleapis.com",
    defaultModel: "gemini-2.0-flash",
    placeholder: "gemini-2.0-flash",
    desc: "Google 原生 API 模式 (无需配置 Base URL，只需 Key)",
  },
  deepseek: {
    name: "DeepSeek (深度求索)",
    baseURL: "https://api.deepseek.com",
    defaultModel: "deepseek-chat",
    placeholder: "deepseek-chat",
    desc: "国产之光。性价比极高，推理能力强。",
  },
  custom: {
    name: "Custom (自定义)",
    baseURL: "",
    defaultModel: "",
    placeholder: "model-id",
    desc: "兼容所有 OpenAI 格式的 API (如 OneAPI, Claude 等)。",
  },
};

const applyProviderDefaults = (rawConfig = {}) => {
  const provider = rawConfig.provider || "doubao";
  const providerConf = PROVIDERS[provider] || PROVIDERS.custom;
  return {
    provider,
    apiKey: (rawConfig.apiKey || "").trim(),
    baseURL: (rawConfig.baseURL || providerConf.baseURL || "").trim(),
    model: (rawConfig.model || providerConf.defaultModel || "").trim(),
  };
};

const AISettings = ({ t, tauriAPI }) => {
  const [config, setConfig] = useState(applyProviderDefaults());
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    const load = async () => {
      // Try backend first
      const savedConfig = await tauriAPI.getSettings("ai_config");
      if (savedConfig) {
        try {
          const parsed = JSON.parse(savedConfig);
          setConfig(applyProviderDefaults(parsed));
        } catch (e) {
          console.error("Failed to parse backend AI config:", e);
        }
      } else {
        // Fallback to local
        const local = localStorage.getItem("seedo_ai_config");
        if (local) {
          try {
            const parsed = JSON.parse(local);
            setConfig(applyProviderDefaults(parsed));
          } catch (e) {}
        }
      }
    };
    load();
  }, []);

  const handleChange = (field, value) => {
    setConfig((prev) => {
      // Create new config object
      let newConfig = { ...prev, [field]: value };

      // Auto-configure when provider changes
      if (field === "provider") {
        const providerKey = value;
        const providerConf = PROVIDERS[providerKey];
        if (providerConf) {
          newConfig.baseURL = providerConf.baseURL || "";
          // Always reset model: use default if available, otherwise clear it to avoid confusion
          newConfig.model = providerConf.defaultModel || "";
          // Always clear API Key as it is provider-specific
          newConfig.apiKey = "";
        }
      }
      return newConfig;
    });
    setSaveError("");
    setSaved(false);
  };

  const validateConfig = (cfg) => {
    if (!cfg.apiKey) {
      return t?.aiKeyRequired || "Please enter API Key before saving.";
    }
    if (cfg.provider === "custom") {
      if (!cfg.baseURL) {
        return (
          t?.aiEndpointRequired || "Please enter API Endpoint before saving."
        );
      }
      if (!cfg.model) {
        return t?.aiModelRequired || "Please enter Model ID before saving.";
      }
    }
    return "";
  };

  const handleSave = async () => {
    const providerConf =
      PROVIDERS[config.provider || "custom"] || PROVIDERS.custom;
    const normalizedConfig = applyProviderDefaults({
      ...config,
      apiKey: (config.apiKey || "").trim(),
      baseURL: (config.baseURL || providerConf.baseURL || "").trim(),
      model: (config.model || providerConf.defaultModel || "").trim(),
    });
    const validationError = validateConfig(normalizedConfig);
    if (validationError) {
      setSaveError(validationError);
      setSaved(false);
      return;
    }

    try {
      await tauriAPI.saveSettings(
        "ai_config",
        JSON.stringify(normalizedConfig),
      );
      setConfig(normalizedConfig);
      setSaveError("");
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setSaved(false);
      setSaveError(t?.saveFailed || "Failed to save AI settings.");
    }
  };

  return (
    <div
      className="settings-panel"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        width: "100%",
      }}
    >
      <div style={{ width: "100%", maxWidth: "600px" }}>
        <h2
          className="settings-title"
          style={{
            justifyContent: "center",
            marginBottom: "32px",
            width: "100%",
          }}
        >
          <Sparkles size={24} color={UIcolor.基础色.纯黑} strokeWidth={2.5} />
          {t?.aiSettingsTitle || "AI Intelligence"}
        </h2>

        <div
          className="settings-section"
          style={{ display: "flex", flexDirection: "column", gap: "20px" }}
        >
          {/* Provider Selector */}
          <div className="form-group">
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontSize: "0.85rem",
                fontWeight: 800,
                color: "var(--text-main)",
              }}
            >
              {t?.aiProvider || "AI Service Provider"}
            </label>
            <div style={{ position: "relative" }}>
              <select
                value={config.provider || "custom"}
                onChange={(e) => handleChange("provider", e.target.value)}
                style={{
                  width: "100%",
                  padding: "12px",
                  border: "2px solid var(--border-color)",
                  backgroundColor: "var(--bg-secondary)",
                  color: "var(--text-main)",
                  fontSize: "1rem",
                  fontWeight: 600,
                  appearance: "none",
                  cursor: "pointer",
                  borderRadius: "0",
                }}
              >
                {Object.entries(PROVIDERS).map(([key, p]) => (
                  <option key={key} value={key}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <p
              style={{
                marginTop: "6px",
                fontSize: "0.8rem",
                color: "var(--text-dim)",
              }}
            >
              {PROVIDERS[config.provider || "custom"]?.desc}
            </p>
          </div>

          {/* API Endpoint */}
          <div className="form-group">
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontSize: "0.85rem",
                fontWeight: 800,
                color: "var(--text-main)",
              }}
            >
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
                fontFamily: "monospace",
              }}
            />
          </div>

          {/* API Key */}
          <div className="form-group">
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontSize: "0.85rem",
                fontWeight: 800,
                color: "var(--text-main)",
              }}
            >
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
                fontFamily: "monospace",
              }}
            />
            <p
              style={{
                marginTop: "6px",
                fontSize: "0.8rem",
                color: "var(--text-dim)",
              }}
            >
              {t?.aiSimpleSetupTip ||
                "只需选择 Provider + 填写 Key。Base URL 和 Model 会自动使用推荐值。"}
            </p>
          </div>

          {/* Model Name */}
          <div className="form-group">
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontSize: "0.85rem",
                fontWeight: 800,
                color: "var(--text-main)",
              }}
            >
              {t?.aiModelCustom || "Model Name / ID"}
            </label>
            <input
              type="text"
              value={config.model}
              onChange={(e) => handleChange("model", e.target.value)}
              placeholder={
                PROVIDERS[config.provider || "custom"]?.placeholder ||
                "model-id"
              }
              style={{
                width: "100%",
                padding: "12px",
                border: "2px solid var(--border-color)",
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-main)",
                fontSize: "0.95rem",
                fontFamily: "monospace",
              }}
            />
          </div>

          <div
            style={{
              marginTop: "12px",
              display: "flex",
              justifyContent: "center",
            }}
          >
            <button
              onClick={handleSave}
              style={{
                padding: "12px 60px",
                background: saved ? UIcolor.基础色.绿.主 : UIcolor.基础色.绿.主,
                color: UIcolor.基础色.纯黑,
                border: `2px solid ${UIcolor.基础色.纯黑}`,
                boxShadow: saved ? "none" : "4px 4px 0 var(--border-color)",
                fontWeight: 900,
                fontSize: "1rem",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                transition: "all 0.2s",
                opacity: saved ? 0.85 : 1,
              }}
            >
              {saved ? <Check size={20} /> : <Save size={20} />}
              {saved ? t?.saved || "Saved" : t?.save || "Save"}
            </button>
          </div>
          {saveError && (
            <p
              style={{
                margin: "10px 0 0 0",
                color: "var(--red-main)",
                fontSize: "0.85rem",
                fontWeight: 700,
              }}
            >
              {saveError}
            </p>
          )}

          {/* Footer Tips */}
          <div
            style={{
              marginTop: "40px",
              padding: "20px",
              backgroundColor: "var(--bg-secondary)",
              border: "2px solid var(--border-color)",
              fontSize: "0.85rem",
              lineHeight: "1.6",
              color: "var(--text-dim)",
            }}
          >
            <p
              style={{
                margin: "0 0 10px 0",
                fontWeight: 800,
                color: "var(--text-main)",
              }}
            >
              💡 {t?.aiTipsTitle || "Tips & Recommendations"}:
            </p>
            <ul style={{ margin: 0, paddingLeft: "18px" }}>
              <li>
                <strong>Google Gemini</strong>: 切换为 Google 原生 API
                模式，更稳定。
              </li>
              <li>
                <strong>DeepSeek / OpenAI</strong>: 标准兼容模式。
              </li>
              <li>
                <strong>Doubao</strong>: 豆包专用模式 (支持搜索)。
              </li>
              <li>
                <strong>Custom</strong>: 可配置任意兼容 OpenAI 格式的接口 (如
                OneAPI)。
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AISettings;
