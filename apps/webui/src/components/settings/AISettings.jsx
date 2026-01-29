import React, { useState, useEffect } from 'react';
import { Sparkles, Save, Check } from 'lucide-react';
import { UIcolor } from '../../UIcolor';

const AISettings = ({ t }) => {
    const [config, setConfig] = useState({
        apiKey: '',
        baseURL: 'https://api.openai.com/v1',
        model: 'gpt-4o'
    });
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        const savedConfig = localStorage.getItem('seedo_ai_config');
        if (savedConfig) {
            try {
                setConfig(JSON.parse(savedConfig));
            } catch (e) {
                console.error("Failed to parse AI config:", e);
            }
        }
    }, []);

    const handleChange = (field, value) => {
        setConfig(prev => ({ ...prev, [field]: value }));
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
                    {t?.aiSettingsDesc || 'Configure your AI provider to enable daily summaries. Supports OpenAI-compatible APIs (DeepSeek, Claude, etc).'}
                </p>

                <div className="form-group" style={{ marginBottom: '20px' }}>
                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: 700 }}>API Endpoint (Base URL)</label>
                    <input
                        type="text"
                        value={config.baseURL}
                        onChange={(e) => handleChange('baseURL', e.target.value)}
                        placeholder="https://api.openai.com/v1"
                        style={{ width: '100%', padding: '10px', border: '2px solid #000', fontFamily: 'monospace' }}
                    />
                    <p style={{ fontSize: '0.8rem', color: '#666', marginTop: '4px' }}>
                        e.g. https://api.deepseek.com/v1
                    </p>
                </div>

                <div className="form-group" style={{ marginBottom: '20px' }}>
                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: 700 }}>API Key</label>
                    <input
                        type="password"
                        value={config.apiKey}
                        onChange={(e) => handleChange('apiKey', e.target.value)}
                        placeholder="sk-..."
                        style={{ width: '100%', padding: '10px', border: '2px solid #000', fontFamily: 'monospace' }}
                    />
                </div>

                <div className="form-group" style={{ marginBottom: '20px' }}>
                    <label style={{ display: 'block', marginBottom: '8px', fontWeight: 700 }}>Model Name</label>
                    <input
                        type="text"
                        value={config.model}
                        onChange={(e) => handleChange('model', e.target.value)}
                        placeholder="gpt-4o"
                        style={{ width: '100%', padding: '10px', border: '2px solid #000', fontFamily: 'monospace' }}
                    />
                    <p style={{ fontSize: '0.8rem', color: '#666', marginTop: '4px' }}>
                        e.g. deepseek-chat, claude-3-opus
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
