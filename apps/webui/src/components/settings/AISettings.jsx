/*
[INPUT]  : t (翻译函数)
[OUTPUT] : UI 组件 - AI 设置面板 (配置 Provider/API Key)
[POS]    : 设置页面 > AI 子模块
[DECISION]: 针对豆包(Doubao)提供专用配置 UI，使用 LocalStorage 存储敏感信息(API Key)。
*/
import React, { useState, useEffect } from 'react';
import { Sparkles, Save, Check, Globe } from 'lucide-react';
import { UIcolor } from '../../UIcolor';

const AISettings = ({ t }) => {
    const [config, setConfig] = useState({
        provider: 'doubao', // Default to doubao
        apiKey: '',
        baseURL: 'https://ark.cn-beijing.volces.com/api/v3',
        model: '' // For doubao this is Endpoint ID
    });
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        const savedConfig = localStorage.getItem('seedo_ai_config');
        if (savedConfig) {
            try {
                const parsed = JSON.parse(savedConfig);
                // Migration: If no provider set, default to custom if base URL is not doubao, else doubao
                if (!parsed.provider) {
                    const isDoubaoUrl = parsed.baseURL && parsed.baseURL.includes('volces.com');
                    parsed.provider = isDoubaoUrl ? 'doubao' : 'custom';
                }
                setConfig(prev => ({ ...prev, ...parsed }));
            } catch (e) {
                console.error("Failed to parse AI config:", e);
            }
        }
    }, []);

    const handleChange = (field, value) => {
        setConfig(prev => {
            const newConfig = { ...prev, [field]: value };

            // Auto-set BaseURL when switching to Doubao
            if (field === 'provider' && value === 'doubao') {
                newConfig.baseURL = 'https://ark.cn-beijing.volces.com/api/v3';
            }
            // Reset BaseURL for custom if it was doubao's
            if (field === 'provider' && value === 'custom' && prev.baseURL.includes('volces.com')) {
                newConfig.baseURL = 'https://api.openai.com/v1';
            }
            return newConfig;
        });
        setSaved(false);
    };

    const handleSave = () => {
        localStorage.setItem('seedo_ai_config', JSON.stringify(config));
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
    };

    return (
        <div className="settings-panel">
            <h2 className="settings-title">
                <Sparkles size={24} color={UIcolor.基础色.纯黑} strokeWidth={2.5} />
                {t?.aiSettingsTitle || 'AI Intelligence'}
            </h2>
            <div className="settings-section">
                <p className="settings-desc">
                    {t?.aiSettingsDesc || 'Configure your AI provider to enable daily summaries.'}
                </p>

                {/* Provider Selector */}
                <div className="form-group" style={{ marginBottom: '20px' }}>
                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: 700, color: 'var(--text-main)' }}>{t?.aiProviderLabel || 'AI Provider'}</label>
                    <div style={{ display: 'flex', gap: '10px' }}>
                        <button
                            onClick={() => handleChange('provider', 'doubao')}
                            style={{
                                flex: 1,
                                padding: '10px',
                                border: '2px solid var(--border-color)',
                                backgroundColor: config.provider === 'doubao' ? 'var(--green-main)' : 'var(--bg-secondary)',
                                fontWeight: config.provider === 'doubao' ? 900 : 500,
                                color: 'var(--text-main)',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px'
                            }}
                        >
                            <Globe size={16} />
                            {t?.aiProviderDoubao || 'Doubao (Web Search)'}
                        </button>
                        <button
                            onClick={() => handleChange('provider', 'custom')}
                            style={{
                                flex: 1,
                                padding: '10px',
                                border: '2px solid var(--border-color)',
                                backgroundColor: config.provider === 'custom' ? 'var(--green-main)' : 'var(--bg-secondary)',
                                fontWeight: config.provider === 'custom' ? 900 : 500,
                                color: 'var(--text-main)',
                                cursor: 'pointer'
                            }}
                        >
                            {t?.aiProviderCustom || 'Custom / OpenAI'}
                        </button>
                    </div>
                </div>

                {config.provider === 'doubao' && (
                    <div style={{ marginBottom: '20px', padding: '16px', backgroundColor: 'var(--green-muted)', border: '1px dashed var(--green-main)' }}>
                        <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                            <strong>{t?.aiProviderDoubaoName || 'Doubao (Volcengine)'}</strong> {t?.aiProviderDoubaoDesc || 'supports real-time web search. Uses'} <code>web_search</code> {t?.aiProviderDoubaoDesc2 || 'tool to accurately identify apps.'}
                        </p>
                    </div>
                )}

                <div className="form-group" style={{ marginBottom: '20px' }}>
                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: 700, color: 'var(--text-main)' }}>{t?.aiEndpointLabel || 'API Endpoint (Base URL)'}</label>
                    <input
                        type="text"
                        value={config.baseURL}
                        onChange={(e) => handleChange('baseURL', e.target.value)}
                        placeholder="https://api.openai.com/v1"
                        style={{ width: '100%', padding: '10px', border: '2px solid var(--border-color)', fontFamily: 'monospace', backgroundColor: config.provider === 'doubao' ? 'var(--bg-tertiary)' : 'var(--bg-secondary)', color: 'var(--text-main)' }}
                        disabled={config.provider === 'doubao'}
                    />
                </div>

                <div className="form-group" style={{ marginBottom: '20px' }}>
                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: 700, color: 'var(--text-main)' }}>
                        {config.provider === 'doubao' ? (t?.aiKeyDoubao || 'API Key (Volcengine Ark)') : (t?.aiKeyCustom || 'API Key')}
                    </label>
                    <input
                        type="password"
                        value={config.apiKey}
                        onChange={(e) => handleChange('apiKey', e.target.value)}
                        placeholder={config.provider === 'doubao' ? "7382xxxx-xxxx-..." : "sk-..."}
                        style={{ width: '100%', padding: '10px', border: '2px solid var(--border-color)', fontFamily: 'monospace', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-main)' }}
                    />
                </div>

                <div className="form-group" style={{ marginBottom: '20px' }}>
                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: 700, color: 'var(--text-main)' }}>
                        {config.provider === 'doubao' ? (t?.aiModelDoubao || 'Model Endpoint ID') : (t?.aiModelCustom || 'Model Name')}
                    </label>
                    <input
                        type="text"
                        value={config.model}
                        onChange={(e) => handleChange('model', e.target.value)}
                        placeholder={config.provider === 'doubao' ? "ep-20250130xxxxxx-xxxxx" : "gpt-4o"}
                        style={{ width: '100%', padding: '10px', border: '2px solid var(--border-color)', fontFamily: 'monospace', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-main)' }}
                    />
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-dim)', marginTop: '4px' }}>
                        {config.provider === 'doubao'
                            ? "Format: ep-YYYYMMDDxxxxxx-xxxxx (Found in Volcengine Console)"
                            : "e.g. deepseek-chat, claude-3-opus"
                        }
                    </p>
                </div>

                <button
                    onClick={handleSave}
                    style={{
                        padding: '10px 24px',
                        background: saved ? '#4CAF50' : UIcolor.基础色.纯黑,
                        color: 'white',
                        border: 'none',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        transition: 'background 0.3s'
                    }}
                >
                    {saved ? <Check size={18} /> : <Save size={18} />}
                    {saved ? (t?.saved || 'Saved') : (t?.save || 'Save Configuration')}
                </button>
            </div>
        </div>
    );
};

export default AISettings;
