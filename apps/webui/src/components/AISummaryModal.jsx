import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, X, Brain, Quote, RotateCcw, Target, Zap, Hash } from 'lucide-react';
import { tauriAPI } from '../tauriAPI';
import { AIService } from '../utils/ai';

/*
[INPUT]  ：AIService, tauriAPI, framer-motion, lucide-react
[OUTPUT] ：Neubrutalist AI Summary Modal (Inline Styles Version)
[POS]    ：Components/AISummaryModal.jsx
[DECISION]：Pure inline styles implementation. No Tailwind. Hard borders, hard shadows, monospace fonts.
*/

const AISummaryModal = ({ isOpen, onClose, date, intention, onSummarySaved, lang = 'zh' }) => {
    const [status, setStatus] = useState('idle'); // idle, loading, success, error
    const [summary, setSummary] = useState(null);
    const [errorMsg, setErrorMsg] = useState('');

    const i18n = {
        zh: {
            title: 'AI 日报复盘',
            subtitle: 'INTENTION VS REALITY',
            readyTitle: '准备好面对真相了吗？',
            readyDesc: 'AI 将分析你的 ',
            dailyIntention: '每日意图',
            against: ' 与实际 ',
            activityData: '活动数据',
            toGenerate: '，生成一份犀利但有用的复盘报告。',
            generateBtn: '立刻生成复盘',
            analyzing: '正在解析数据...',
            connecting: '连接 AI 大脑中...',
            failed: '分析任务失败',
            cancel: '取消',
            tryAgain: '重试',
            focusScore: '专注分数',
            keywords: '关键词',
            regenerate: '重新生成'
        },
        en: {
            title: 'AI Daily Review',
            subtitle: 'INTENTION VS REALITY',
            readyTitle: 'Ready for the truth?',
            readyDesc: 'AI will analyze your ',
            dailyIntention: 'Daily Intention',
            against: ' against your actual ',
            activityData: 'Activity Data',
            toGenerate: ' to generate a brutal but helpful review.',
            generateBtn: 'GENERATE REVIEW',
            analyzing: 'Analyzing your day...',
            connecting: 'Connecting to AI...',
            failed: 'Generation Failed',
            cancel: 'Cancel',
            tryAgain: 'Try Again',
            focusScore: 'Focus Score',
            keywords: 'Keywords',
            regenerate: 'Regenerate'
        }
    };

    const t = i18n[lang] || i18n.en;

    useEffect(() => {
        if (isOpen && date) {
            checkExistingSummary();
        }
    }, [isOpen, date]);

    const checkExistingSummary = async () => {
        try {
            const existing = await tauriAPI.getDailySummary(date);
            if (existing) {
                setSummary(existing);
                setStatus('success');
            } else {
                setStatus('idle');
                setSummary(null);
            }
        } catch (e) {
            console.error(e);
        }
    };

    const handleGenerate = async () => {
        setStatus('loading');
        setErrorMsg('');
        try {
            const configStr = localStorage.getItem('seedo_ai_config');
            if (!configStr) throw new Error("请先在设置中配置 AI API Key");
            const config = JSON.parse(configStr);
            const stats = await tauriAPI.getStatsWithAttribution(date);
            const result = await AIService.generateSummary(intention, stats, config, lang);
            await tauriAPI.saveDailySummary(date, result.content, result.score, result.keywords);
            setSummary(result);
            setStatus('success');
            if (onSummarySaved) onSummarySaved();
        } catch (err) {
            console.error(err);
            setStatus('error');
            setErrorMsg(err.message || "生成失败，请检查网络或配置");
        }
    };

    // if (!isOpen) return null;

    // Neubrutalism Styles constants
    const cardShadow = "shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]";
    const btnShadow = "shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] active:shadow-none active:translate-x-[2px] active:translate-y-[2px]";
    const borderWeight = "border-2 border-black";

    // Use Portal to escape parent stacking contexts (e.g. framer-motion transforms in Dashboard)
    return createPortal(
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    key="modal-overlay"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/40 backdrop-blur-[2px]"
                    onClick={onClose}
                >
                    <motion.div
                        key="modal-card"
                        initial={{ scale: 0.9, opacity: 0, y: 20 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        exit={{ scale: 0.9, opacity: 0, y: 20 }}
                        transition={{ type: "spring", stiffness: 300, damping: 30 }}
                        className={`bg-[var(--bg-primary)] ${borderWeight} ${cardShadow} p-0 w-[640px] max-w-[95vw] relative max-h-[90vh] flex flex-col`}
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Header Bar */}
                        <div className={`p-4 ${borderWeight} border-t-0 border-l-0 border-r-0 bg-white flex items-center justify-between shrink-0`}>
                            <div className="flex items-center gap-3">
                                <div className={`w-10 h-10 bg-[#FFD93D] ${borderWeight} flex items-center justify-center shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]`}>
                                    <Brain size={24} color="black" strokeWidth={2.5} />
                                </div>
                                <div>
                                    <h2 className="text-xl font-black uppercase tracking-tight">{t.title}</h2>
                                    <p className="text-[10px] font-bold text-gray-500 tracking-[0.2em]">{t.subtitle}</p>
                                </div>
                            </div>
                            <button
                                onClick={onClose}
                                className={`p-1.5 bg-white ${borderWeight} hover:bg-red-500 hover:text-white transition-colors ${btnShadow}`}
                            >
                                <X size={20} strokeWidth={3} />
                            </button>
                        </div>

                        {/* Scrollable Content */}
                        <div className="p-8 overflow-y-auto custom-scrollbar flex-1 min-h-0">
                            {status === 'idle' && (
                                <div className="text-center py-4">
                                    <div className={`inline-block mb-6 bg-[#6BCB77] ${borderWeight} p-6 ${cardShadow}`}>
                                        <Target size={48} strokeWidth={2.5} />
                                    </div>
                                    <h3 className="text-2xl font-black mb-4 uppercase">{t.readyTitle}</h3>
                                    <p className="text-gray-700 mb-10 font-bold leading-relaxed max-w-[85%] mx-auto">
                                        {t.readyDesc}<span className="bg-[#4D96FF] text-white px-1 ml-1 leading-none">{t.dailyIntention}</span>{t.against}<span className="bg-[#FF6B6B] text-white px-1 leading-none">{t.activityData}</span>{t.toGenerate}
                                    </p>
                                    <button
                                        onClick={handleGenerate}
                                        className={`px-8 py-4 bg-[#CCFF00] ${borderWeight} ${btnShadow} font-black text-lg flex items-center gap-3 mx-auto transition-all hover:-translate-x-0.5 hover:-translate-y-0.5`}
                                    >
                                        <Sparkles size={24} strokeWidth={3} />
                                        {t.generateBtn}
                                    </button>
                                </div>
                            )}

                            {status === 'loading' && (
                                <div className="text-center py-20 flex flex-col items-center justify-center h-full">
                                    <motion.div
                                        animate={{ rotate: 360 }}
                                        transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                                        className={`w-16 h-16 ${borderWeight} border-t-transparent border-t-0 rounded-full border-[8px] border-black mb-8`}
                                    />
                                    <p className="font-black text-xl tracking-widest uppercase animate-pulse">{t.analyzing}</p>
                                    <p className="text-xs font-bold text-gray-500 mt-4 font-mono">{t.connecting}</p>
                                </div>
                            )}

                            {status === 'error' && (
                                <div className="text-center py-6 h-full flex flex-col justify-center">
                                    <div className={`w-20 h-20 bg-red-500 ${borderWeight} ${cardShadow} flex items-center justify-center mx-auto mb-8 text-white`}>
                                        <Zap size={40} fill="currentColor" />
                                    </div>
                                    <h3 className="text-2xl font-black text-red-600 mb-4 uppercase">{t.failed}</h3>
                                    <p className={`bg-gray-100 ${borderWeight} p-4 font-mono text-xs mb-8 max-w-[90%] mx-auto break-all shadow-inner text-left`}>
                                        {errorMsg}
                                    </p>
                                    <div className="flex gap-4 justify-center">
                                        <button
                                            onClick={onClose}
                                            className={`px-6 py-2 bg-white ${borderWeight} ${btnShadow} font-black uppercase text-sm`}
                                        >
                                            {t.cancel}
                                        </button>
                                        <button
                                            onClick={handleGenerate}
                                            className={`px-6 py-2 bg-[#CCFF00] ${borderWeight} ${btnShadow} font-black uppercase text-sm`}
                                        >
                                            {t.tryAgain}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {status === 'success' && summary && (
                                <div className="space-y-8 pb-4">
                                    {/* Score & Keywords Row */}
                                    <div className="grid grid-cols-5 gap-6">
                                        <div className={`col-span-2 bg-[#4D96FF] ${borderWeight} ${cardShadow} p-4 flex flex-col items-center justify-center`}>
                                            <div className="text-[10px] font-black uppercase tracking-widest text-white/80 mb-1">{t.focusScore}</div>
                                            <div className="text-6xl font-black text-white italic">
                                                {summary.score}
                                            </div>
                                        </div>
                                        <div className={`col-span-3 bg-white ${borderWeight} ${cardShadow} p-4 flex flex-col`}>
                                            <div className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-3 flex items-center gap-1">
                                                <Hash size={12} /> {t.keywords}
                                            </div>
                                            <div className="flex flex-wrap gap-2 content-start">
                                                {summary.keywords && summary.keywords.split(/[,，]/).map((k, i) => (
                                                    <span key={i} className={`px-2 py-1 bg-[#FFD93D] ${borderWeight} text-[11px] font-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] uppercase`}>
                                                        {k.trim()}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    </div>

                                    {/* AI Content Card */}
                                    <div className={`bg-[#F5F5F5] ${borderWeight} ${cardShadow} p-8 relative mt-4`}>
                                        {/* Label Tab */}
                                        <div className={`absolute -top-4 left-6 px-4 py-1 bg-black text-white ${borderWeight} text-[10px] font-black uppercase tracking-[0.2em]`}>
                                            AI ANALYSIS REPORT
                                        </div>
                                        <Quote size={40} className="absolute -top-6 right-6 text-black/5 fill-black" />

                                        <div className="prose prose-sm max-w-none pt-2 relative z-10">
                                            <p className="text-[15px] font-bold text-gray-900 leading-8 font-mono whitespace-pre-wrap">
                                                {summary.content}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex justify-between items-center pt-2">
                                        <div className="text-[10px] font-bold text-gray-400 font-mono italic">
                                            SYSTEM READY // DATA PERSISTED
                                        </div>
                                        <button
                                            onClick={handleGenerate}
                                            className={`bg-white ${borderWeight} ${btnShadow} px-4 py-2 flex items-center gap-2 hover:bg-[#CCFF00] transition-colors`}
                                        >
                                            <RotateCcw size={16} strokeWidth={2.5} />
                                            <span className="text-xs font-black uppercase tracking-widest">{t.regenerate}</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
};

export default AISummaryModal;

