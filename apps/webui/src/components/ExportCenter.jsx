/*
[INPUT]  ：t (翻译字典), lang (当前语言)
[OUTPUT] ：导出中心界面，支持 AI 报告模式与原始数据导出
[POS]    ：设置页面的子组件，与后端 export_data 命令通信
[DECISION]：使用 AI Prompt 模板库（prompts.js）支持多场景报告生成，提供一键复制 Prompt + Markdown 下载双模式
*/
import React, { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Download, FileText, Copy, Check, Lock, Unlock, Calendar, Database, FileCode } from 'lucide-react';
import { PROMPTS } from '../prompts';
import { motion, AnimatePresence } from 'framer-motion';

const ExportCenter = ({ t }) => {
    const [mode, setMode] = useState('report'); // 'report' | 'raw'
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);

    // Configuration
    const [range, setRange] = useState('today');
    const [redact, setRedact] = useState(false);

    // Raw Mode Config
    const [level, setLevel] = useState('event'); // 'event' | 'segment'
    const [format, setFormat] = useState('csv'); // 'csv' | 'json'

    // Report Mode Config
    const [promptKey, setPromptKey] = useState('daily_report');

    // Prompt Key Mapping for i18n
    const PROMPT_I18N_MAP = {
        daily_report: { title: 'prompt_daily', desc: 'prompt_daily_desc' },
        weekly_review: { title: 'prompt_weekly', desc: 'prompt_weekly_desc' },
        focus_analysis: { title: 'prompt_deep', desc: 'prompt_deep_desc' }
    };

    const getRangeTimestamps = (r) => {
        const now = new Date();
        const start = new Date(now);
        const end = new Date(now);
        end.setHours(23, 59, 59, 999);

        if (r === 'today') {
            start.setHours(0, 0, 0, 0);
        } else if (r === 'yesterday') {
            start.setDate(now.getDate() - 1);
            start.setHours(0, 0, 0, 0);
            end.setDate(now.getDate() - 1);
            end.setHours(23, 59, 59, 999);
        } else if (r === 'week') {
            const day = now.getDay() || 7; // M=1, S=7
            if (day !== 1) start.setHours(-24 * (day - 1));
            start.setHours(0, 0, 0, 0);
        } else if (r === 'last7') {
            start.setDate(now.getDate() - 6);
            start.setHours(0, 0, 0, 0);
        }

        return {
            start_ts: start.getTime(),
            end_ts: end.getTime()
        };
    };

    const handleExport = async (action = 'download') => {
        setLoading(true);
        setError(null);
        setResult(null);

        try {
            const { start_ts, end_ts } = getRangeTimestamps(range);

            let reqLevel = level;
            let reqFormat = format;

            if (mode === 'report') {
                reqLevel = 'doc';
                reqFormat = 'markdown';
            }

            console.log("Exporting...", { start_ts, end_ts, level: reqLevel, format: reqFormat, redact });

            const data = await invoke('export_data', {
                startTs: start_ts,
                endTs: end_ts,
                level: reqLevel,
                format: reqFormat,
                redact: redact
            });

            if (action === 'download') {
                const blob = new Blob([data], { type: 'text/plain;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                const ext = reqFormat === 'markdown' ? 'md' : reqFormat;
                a.download = `seedo_export_${reqLevel}_${range}.${ext}`;
                a.click();
                URL.revokeObjectURL(url);
                setResult(t.downloadSuccess);
            } else if (action === 'copy_prompt') {
                const template = PROMPTS[promptKey].template;
                const finalPrompt = template.replace('{{EXPORTED_DATA}}', data);
                await navigator.clipboard.writeText(finalPrompt);
                setResult(t.copySuccess);
            }

        } catch (err) {
            console.error(err);
            setError(err.toString());
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="export-center">
            {/* 1. Header & Toggles */}
            <div className="brutalist-card" style={{ padding: '24px', marginBottom: '20px', background: 'var(--bg-secondary)' }}>
                <div className="header-row">
                    <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {t.exportCenter}
                    </h2>
                    <div style={{ display: 'flex' }}>
                        <button
                            className={`tab-btn ${mode === 'report' ? 'active' : ''}`}
                            onClick={() => setMode('report')}
                        >
                            <FileText size={16} /> {t.reportMode}
                        </button>
                        <button
                            className={`tab-btn ${mode === 'raw' ? 'active' : ''}`}
                            onClick={() => setMode('raw')}
                        >
                            <Database size={16} /> {t.rawMode}
                        </button>
                    </div>
                </div>

                <div className="settings-group">
                    <div className="settings-label"><Calendar size={16} /> {t.timeRange}</div>
                    <select value={range} onChange={e => setRange(e.target.value)} className="settings-input">
                        <option value="today">{t.range_today} (Today)</option>
                        <option value="yesterday">{t.range_yesterday} (Yesterday)</option>
                        <option value="week">{t.range_week} (Mon-Sun)</option>
                        <option value="last7">{t.range_last7}</option>
                    </select>
                </div>

                <div className="settings-group">
                    <div className="settings-label" style={{ color: redact ? 'var(--text-main)' : 'var(--text-secondary)' }}>
                        {redact ? <Lock size={16} /> : <Unlock size={16} />} {t.redactInfo}
                    </div>
                    <label className="toggle-switch">
                        <input type="checkbox" checked={redact} onChange={e => setRedact(e.target.checked)} />
                        <span className="slider"></span>
                    </label>
                </div>
            </div>

            {/* 2. Content Body */}
            <AnimatePresence mode="wait">
                {mode === 'report' ? (
                    <motion.div
                        key="report"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="brutalist-card"
                        style={{ padding: '24px' }}
                    >
                        <div style={{ marginBottom: '24px' }}>
                            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '16px' }}>{t.promptLibrary}</h3>
                            <div className="prompt-grid">
                                {Object.keys(PROMPTS).map((key) => {
                                    const i18n = PROMPT_I18N_MAP[key] || { title: key, desc: key };
                                    return (
                                        <div
                                            key={key}
                                            className={`prompt-card ${promptKey === key ? 'selected' : ''}`}
                                            onClick={() => setPromptKey(key)}
                                        >
                                            <h4>{t[i18n.title]}</h4>
                                            <p>{t[i18n.desc]}</p>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="action-row">
                            <button
                                className="brutalist-btn main-action green"
                                onClick={() => handleExport('copy_prompt')}
                                disabled={loading}
                            >
                                {loading ? t.exporting : <><Copy size={18} /> {t.copyPrompt}</>}
                            </button>
                            <button
                                className="brutalist-btn secondary-action"
                                onClick={() => handleExport('download')}
                                disabled={loading}
                            >
                                <Download size={18} /> {t.downloadMarkdown}
                            </button>
                        </div>
                    </motion.div>
                ) : (
                    <motion.div
                        key="raw"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="brutalist-card"
                        style={{ padding: '24px' }}
                    >
                        <div className="settings-group">
                            <div className="settings-label">{t.exportLevel}</div>
                            <div className="radio-group">
                                <label className={`radio-pill ${level === 'event' ? 'active' : ''}`}>
                                    <input type="radio" value="event" checked={level === 'event'} onChange={() => setLevel('event')} />
                                    {t.eventLevel}
                                </label>
                                <label className={`radio-pill ${level === 'segment' ? 'active' : ''}`}>
                                    <input type="radio" value="segment" checked={level === 'segment'} onChange={() => setLevel('segment')} />
                                    {t.segmentLevel}
                                </label>
                            </div>
                        </div>

                        <div className="settings-group">
                            <div className="settings-label">{t.format}</div>
                            <select value={format} onChange={e => setFormat(e.target.value)} className="settings-input">
                                <option value="csv" disabled={level === 'segment'}>CSV (Excel)</option>
                                <option value="json">JSON</option>
                            </select>
                            {level === 'segment' && format === 'csv' && <span className="input-hint">{t.segmentCsvNa}</span>}
                        </div>

                        <div style={{ marginTop: '24px' }}>
                            <button
                                className="brutalist-btn main-action"
                                onClick={() => handleExport('download')}
                                disabled={loading || (level === 'segment' && format === 'csv')}
                            >
                                {loading ? t.exporting : <><Download size={18} /> {t.exportFile}</>}
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* 3. Feedback */}
            {result && (
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="feedback-toast success"
                >
                    <Check size={18} /> {result}
                </motion.div>
            )}
            {error && (
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="feedback-toast error"
                >
                    ❌ {error}
                </motion.div>
            )}

            <style>{`
                .header-row {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 24px;
                    flex-wrap: wrap;
                    gap: 12px;
                }
                .tab-btn {
                    padding: 8px 16px;
                    border: 2px solid var(--border-color);
                    border-right: none;
                    background: transparent;
                    font-weight: 700;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    opacity: 1;
                    border-radius: 0;
                    font-size: 0.9rem;
                    color: var(--text-main);
                }
                .tab-btn:last-child {
                    border-right: 2px solid var(--border-color);
                }
                .tab-btn.active {
                    background: var(--color-mint);
                    color: var(--color-black);
                    opacity: 1;
                    /* No shadow as requested */
                }
                /* Group container for tabs */
                .header-row > div {
                    display: flex;
                    background: transparent;
                    padding: 0;
                    border: none;
                }

                .prompt-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
                    gap: 16px;
                }
                .prompt-card {
                    border: 2px solid var(--border-color);
                    padding: 16px;
                    cursor: pointer;
                    transition: all 0.2s;
                    border-radius: 0;
                    background: var(--bg-main);
                }
                .prompt-card:hover {
                    transform: translate(-2px, -2px);
                    box-shadow: 4px 4px 0 var(--border-color);
                }
                .prompt-card.selected {
                    border-color: var(--color-mint);
                    background: var(--bg-secondary);
                    box-shadow: 4px 4px 0 var(--color-mint);
                    transform: translate(-2px, -2px);
                }
                .prompt-card h4 {
                    margin: 0 0 8px 0;
                    font-weight: 700;
                    font-size: 1rem;
                }
                .prompt-card p {
                    margin: 0;
                    font-size: 0.85rem;
                    opacity: 0.8;
                    line-height: 1.4;
                }
                .action-row {
                    display: flex;
                    gap: 16px;
                    margin-top: 24px;
                }
                .main-action {
                    background: var(--text-main);
                    color: var(--bg-main) !important; /* Force readable text */
                    border: 2px solid var(--text-main);
                    flex: 2;
                    justify-content: center;
                    font-weight: 700;
                }
                .main-action.green {
                    background: var(--color-mint);
                    border-color: var(--border-color);
                    color: var(--color-black) !important;
                    box-shadow: 4px 4px 0 var(--border-color);
                    transition: all 0.15s;
                }
                .main-action.green:hover {
                    background: var(--green-highlight);
                    transform: translate(-1px, -1px);
                    box-shadow: 5px 5px 0 var(--border-color);
                }
                .main-action.green:active {
                    transform: translate(2px, 2px);
                    box-shadow: 2px 2px 0 var(--border-color);
                }
                .secondary-action {
                    background: var(--bg-main);
                    color: var(--text-main);
                    border: 2px solid var(--border-color);
                    flex: 1;
                    justify-content: center;
                }
                .radio-group {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 12px;
                }
                .radio-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                    padding: 8px 16px;
                    border: 2px solid var(--border-color);
                    cursor: pointer;
                    font-weight: 600;
                    background: var(--bg-main);
                    color: var(--text-main);
                    transition: all 0.2s;
                }
                .radio-pill:hover {
                    border-color: var(--text-dim);
                }
                .radio-pill.active {
                    background: var(--color-mint);
                    color: var(--color-black);
                    border-color: var(--border-color);
                    box-shadow: 2px 2px 0 var(--border-color);
                }
                .radio-pill input { display: none; }
                
                .settings-label {
                    min-width: 100px;
                    flex-shrink: 0; /* Prevent squashing */
                    white-space: nowrap; 
                    display: flex;
                    align-items: center;
                    gap: 8px;
                }
                .settings-group {
                    margin-bottom: 20px;
                    display: flex;
                    align-items: center; /* Vertical center alignment */
                    gap: 12px;
                }

                .feedback-toast {
                    margin-top: 20px;
                    padding: 12px 20px;
                    border-radius: 4px;
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    font-weight: 600;
                    font-size: 0.95rem;
                    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
                    border: 1px solid var(--border-color);
                }
                .feedback-toast.success {
                    background: var(--color-mint);
                    color: var(--color-black);
                }
                .feedback-toast.error {
                    background: var(--red-muted);
                    color: var(--red-main);
                }
                
                /* Dark Mode Adjustments */
                [data-theme='dark'] .brutalist-card {
                    background: #1e1e1e !important; 
                }
                [data-theme='dark'] .prompt-card {
                    background: #2d2d2d;
                }
                [data-theme='dark'] .prompt-card.selected {
                    background: #3f3f46;
                    border-color: var(--color-mint);
                }
            `}</style>
        </div>
    );
};

export default ExportCenter;
