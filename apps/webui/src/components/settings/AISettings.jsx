import React, { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp, Save, Sparkles } from "lucide-react";
import { toast } from "../../utils/toast";

const PROVIDERS = {
  doubao: {
    name: "Doubao",
    baseURL: "https://ark.cn-beijing.volces.com/api/v3",
    defaultModel: "doubao-seed-1-6-251015",
    placeholder: "doubao-seed-1-6-251015",
    defaultDesc:
      "Recommended for mainland China with a fast, stable OpenAI-compatible endpoint.",
  },
  openai: {
    name: "OpenAI",
    baseURL: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    placeholder: "gpt-4o-mini",
    defaultDesc:
      "Standard OpenAI endpoint for users who already manage an official API key.",
  },
  gemini: {
    name: "Google Gemini",
    baseURL: "https://generativelanguage.googleapis.com",
    defaultModel: "gemini-2.0-flash",
    placeholder: "gemini-2.0-flash",
    defaultDesc:
      "Native Gemini API path. Base URL and model are filled automatically.",
  },
  deepseek: {
    name: "DeepSeek",
    baseURL: "https://api.deepseek.com",
    defaultModel: "deepseek-chat",
    placeholder: "deepseek-chat",
    defaultDesc:
      "A cost-effective OpenAI-compatible option for daily summaries and review generation.",
  },
  custom: {
    name: "Custom",
    baseURL: "",
    defaultModel: "",
    placeholder: "model-id",
    defaultDesc:
      "Use any provider that supports the OpenAI-compatible API shape.",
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
    // Per-provider credentials so switching providers never wipes a saved key
    profiles:
      rawConfig.profiles && typeof rawConfig.profiles === "object"
        ? rawConfig.profiles
        : {},
  };
};

const AISettings = ({ t, tauriAPI }) => {
  const [config, setConfig] = useState(applyProviderDefaults());
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    const load = async () => {
      // Backend storage is the single source of truth (the legacy
      // localStorage copy is migrated and removed by Settings.jsx).
      const savedConfig = await tauriAPI.getSettings("ai_config");
      if (savedConfig) {
        try {
          setConfig(applyProviderDefaults(JSON.parse(savedConfig)));
        } catch (error) {
          console.error("Failed to parse backend AI config:", error);
        }
      }
    };

    load();
  }, [tauriAPI]);

  useEffect(() => {
    if (config.provider === "custom") {
      setShowAdvanced(true);
    }
  }, [config.provider]);

  const providerInfo = useMemo(() => {
    const provider = PROVIDERS[config.provider] || PROVIDERS.custom;
    const descMap = {
      doubao: t?.aiProviderDoubaoDesc,
      openai: t?.aiProviderOpenaiDesc,
      gemini: t?.aiProviderGeminiDesc,
      deepseek: t?.aiProviderDeepseekDesc,
      custom: t?.aiProviderCustomDesc,
    };
    return {
      ...provider,
      desc: descMap[config.provider] || provider.defaultDesc,
    };
  }, [config.provider, t]);

  const setStatus = (type, message) => {
    setFeedback({ type, message });
    if (type === "success") toast.success(message, { duration: 2200 });
    else toast.error(message);
  };

  const handleChange = (field, value) => {
    setConfig((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "provider" && value !== prev.provider) {
        const providerConf = PROVIDERS[value] || PROVIDERS.custom;
        // Stash the current provider's values, restore the target provider's
        const profiles = {
          ...(prev.profiles || {}),
          [prev.provider]: {
            apiKey: prev.apiKey || "",
            baseURL: prev.baseURL || "",
            model: prev.model || "",
          },
        };
        const saved = profiles[value] || {};
        next.profiles = profiles;
        next.apiKey = saved.apiKey || "";
        next.baseURL = saved.baseURL || providerConf.baseURL || "";
        next.model = saved.model || providerConf.defaultModel || "";
      }
      return next;
    });
    setFeedback(null);
  };

  const validateConfig = (cfg) => {
    if (!cfg.apiKey) {
      return t?.aiKeyRequired || "Please enter an API key before saving.";
    }
    if (cfg.provider === "custom" && !cfg.baseURL) {
      return (
        t?.aiEndpointRequired || "Please enter an API endpoint before saving."
      );
    }
    if (cfg.provider === "custom" && !cfg.model) {
      return t?.aiModelRequired || "Please enter a model ID before saving.";
    }
    return "";
  };

  const handleSave = async () => {
    const providerConf = PROVIDERS[config.provider] || PROVIDERS.custom;
    const normalizedConfig = applyProviderDefaults({
      ...config,
      apiKey: (config.apiKey || "").trim(),
      baseURL: (config.baseURL || providerConf.baseURL || "").trim(),
      model: (config.model || providerConf.defaultModel || "").trim(),
    });
    normalizedConfig.profiles = {
      ...(normalizedConfig.profiles || {}),
      [normalizedConfig.provider]: {
        apiKey: normalizedConfig.apiKey,
        baseURL: normalizedConfig.baseURL,
        model: normalizedConfig.model,
      },
    };

    const validationError = validateConfig(normalizedConfig);
    if (validationError) {
      setStatus("error", validationError);
      return;
    }

    setIsSaving(true);
    try {
      const result = await tauriAPI.saveSettings(
        "ai_config",
        JSON.stringify(normalizedConfig),
      );

      if (result === false) {
        throw new Error(t?.saveFailed || "Failed to save AI settings.");
      }

      setConfig(normalizedConfig);
      setStatus("success", t?.settingsSaved || t?.saved || "Saved.");
    } catch (error) {
      setStatus(
        "error",
        error?.message || t?.saveFailed || "Failed to save AI settings.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="settings-page-grid">
      <section className="brutalist-card settings-card">
        <div className="settings-card-header">
          <div>
            <h3 className="settings-section-title">
              {t?.aiBasicSection || "Basic Setup"}
            </h3>
            <p className="settings-section-lead">
              {t?.aiBasicSectionDesc ||
                "Choose your AI provider and API key first. That is enough for most setups."}
            </p>
          </div>
          <div className="settings-accent-chip">
            <Sparkles size={16} />
            {t?.tabAI || "AI"}
          </div>
        </div>

        <div className="settings-stack">
          <div className="settings-item">
            <div className="settings-copy">
              <div className="settings-label">
                {t?.aiProvider || t?.aiProviderLabel || "Provider"}
              </div>
              <div className="settings-desc">{providerInfo.desc}</div>
            </div>
            <div className="settings-control">
              <select
                value={config.provider}
                onChange={(event) => handleChange("provider", event.target.value)}
                aria-label={t?.aiProvider || t?.aiProviderLabel || "Provider"}
                className="settings-input settings-control-fill"
              >
                {Object.entries(PROVIDERS).map(([key, provider]) => (
                  <option key={key} value={key}>
                    {provider.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="settings-item">
            <div className="settings-copy">
              <div className="settings-label">
                {t?.aiKeyCustom || "API Key"}
              </div>
              <div className="settings-desc">
                {t?.aiKeyDesc ||
                  "Your key stays local and is only used when Seedo calls the selected provider."}
              </div>
            </div>
            <div className="settings-control">
              <input
                type="password"
                value={config.apiKey}
                onChange={(event) => handleChange("apiKey", event.target.value)}
                placeholder="sk-..."
                autoComplete="off"
                spellCheck={false}
                aria-label={t?.aiKeyCustom || "API Key"}
                className="settings-input settings-control-fill settings-monospace"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="brutalist-card settings-card">
        <div className="settings-card-header">
          <div>
            <h3 className="settings-section-title">
              {t?.aiAdvancedSection || "Advanced Settings"}
            </h3>
            <p className="settings-section-lead">
              {t?.aiAdvancedSectionDesc ||
                "Keep the default endpoint and model unless you know the provider needs a custom value."}
            </p>
          </div>
          <button
            type="button"
            className="settings-inline-link"
            aria-expanded={showAdvanced}
            aria-controls="ai-advanced-settings"
            onClick={() => setShowAdvanced((current) => !current)}
          >
            {showAdvanced
              ? t?.aiHideAdvanced || "Hide"
              : t?.aiShowAdvanced || "Show"}
            {showAdvanced ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>

        <div
          id="ai-advanced-settings"
          className={`settings-collapsible ${showAdvanced ? "open" : ""}`}
        >
          {/* `inert` keeps collapsed fields out of the Tab order */}
          <div
            className="settings-collapsible-inner"
            inert={showAdvanced ? undefined : ""}
            aria-hidden={!showAdvanced}
          >
            <div className="settings-stack">
              <div className="settings-item">
                <div className="settings-copy">
                  <div className="settings-label">
                    {t?.aiEndpointLabel || "API Endpoint"}
                  </div>
                  <div className="settings-desc">
                    {t?.aiEndpointDesc ||
                      "Built-in providers already fill this value. Custom providers must set their own endpoint."}
                  </div>
                </div>
                <div className="settings-control">
                  <input
                    type="text"
                    value={config.baseURL}
                    onChange={(event) =>
                      handleChange("baseURL", event.target.value)
                    }
                    placeholder="https://api.openai.com/v1"
                    aria-label={t?.aiEndpointLabel || "API Endpoint"}
                    className="settings-input settings-control-fill settings-monospace"
                  />
                </div>
              </div>

              <div className="settings-item">
                <div className="settings-copy">
                  <div className="settings-label">
                    {t?.aiModelCustom || "Model Name / ID"}
                  </div>
                  <div className="settings-desc">
                    {t?.aiModelDesc ||
                      "Leave the recommended model as-is unless you want to point Seedo at a different compatible model."}
                  </div>
                </div>
                <div className="settings-control">
                  <input
                    type="text"
                    value={config.model}
                    onChange={(event) => handleChange("model", event.target.value)}
                    placeholder={providerInfo.placeholder || "model-id"}
                    aria-label={t?.aiModelCustom || "Model Name / ID"}
                    className="settings-input settings-control-fill settings-monospace"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="settings-actions">
          <button
            className="brutalist-btn settings-primary-action"
            onClick={handleSave}
            disabled={isSaving}
          >
            {feedback?.type === "success" ? <Check size={18} /> : <Save size={18} />}
            {isSaving
              ? t?.saving || "Saving..."
              : feedback?.type === "success"
                ? t?.saved || "Saved"
                : t?.save || "Save"}
          </button>
        </div>
      </section>

      {feedback ? (
        <div
          className={`settings-status ${feedback.type}`}
          role={feedback.type === "error" ? "alert" : "status"}
        >
          {feedback.message}
        </div>
      ) : null}
    </div>
  );
};

export default AISettings;
