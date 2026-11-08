/*
[INPUT]  ：isOpen, date, timeRange, intention, lang, onSummarySaved, anchorDate, t (from props)
[OUTPUT] ：AI Daily Review Modal
[POS]    ：Sub-component of DailyIntentWidget
[DECISION]：Using global theme variables and i18n keys to ensure consistency.
*/
import React, {
  useState,
  useEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  X,
  Brain,
  Quote,
  RotateCcw,
  Target,
  Zap,
  Hash,
} from "lucide-react";
import { tauriAPI } from "../tauriAPI";
import { AIService } from "../utils/ai";
import { UIcolor } from "../UIcolor";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import SeedGrowthLoader from "./ui/SeedGrowthLoader";
import { aiStore } from "../utils/aiStore";
import {
  MODAL_OVERLAY,
  MODAL_CONTENT,
  SPRING_STANDARD,
  MOTION_DURATION_FAST,
} from "../styles/motion";

// Hard ceiling for a single generation so the UI can never spin forever
const AI_TIMEOUT_MS = 120000;

const withTimeout = (promise, ms, message) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });

export default function AISummaryModal({
  isOpen,
  onClose,
  date,
  timeRange = "day",
  intention,
  lang,
  onSummarySaved,
  anchorDate,
  t,
}) {
  const [status, setStatus] = useState("idle"); // idle, loading, success, error
  const [summary, setSummary] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [hoveredBtn, setHoveredBtn] = useState(null);
  const overlayDownRef = useRef(false);

  // Fallback if t is missing for some reason
  const text = t || {};

  const globalTasks = useSyncExternalStore(
    aiStore.subscribe,
    aiStore.getSnapshot,
  );
  const globalStatus = globalTasks[date];
  const dateRef = useRef(date);
  dateRef.current = date;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (globalStatus === "loading") {
      setStatus("loading");
    } else if (globalStatus === "success") {
      checkExistingSummary();
    } else if (globalStatus?.startsWith("error:")) {
      setStatus("error");
      setErrorMsg(globalStatus.substring(6));
    } else if (!globalStatus && status === "loading") {
      // Request was cancelled: fall back to whatever is stored
      checkExistingSummary();
    }
  }, [globalStatus]);

  useEffect(() => {
    if (isOpen && date) {
      checkExistingSummary();
    }
  }, [isOpen, date]);

  // Esc closes the modal
  useEffect(() => {
    if (!isOpen) return undefined;
    const refresh = (event) => { if (event.detail?.key === date) checkExistingSummary(); };
    window.addEventListener("ai_generation_complete", refresh);
    return () => window.removeEventListener("ai_generation_complete", refresh);
  }, [isOpen, date]);

  // Esc closes the modal
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onCloseRef.current?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const checkExistingSummary = async () => {
    const requestDate = date;
    try {
      const existing = await tauriAPI.getDailySummary(requestDate);
      // Ignore late responses for a date that is no longer shown
      if (dateRef.current !== requestDate) return;
      const storeStatus = aiStore.getSnapshot()[requestDate];
      if (storeStatus === "loading") {
        // A generation is still running in the background: keep showing it
        if (existing) setSummary(existing);
        setStatus("loading");
        return;
      }
      if (storeStatus?.startsWith("error:")) {
        if (existing) setSummary(existing);
        setStatus("error");
        setErrorMsg(storeStatus.substring(6));
        return;
      }
      if (existing) {
        setSummary(existing);
        setStatus("success");
      } else {
        setStatus("idle");
        setSummary(null);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCancelGeneration = () => {
    aiStore.cancel(date);
  };

  const handleGenerate = async () => {
    // In-flight guard: never start a second concurrent request for the same date
    if (aiStore.isLoading(date)) return;
    const token = aiStore.setLoading(date);
    try {
      // [MODIFIED] Fetch AI config via tauriAPI for persistence
      let configStr = await tauriAPI.getSettings("ai_config");

      // Fallback for transition
      if (!configStr) {
        configStr = localStorage.getItem("seedo_ai_config");
      }

      if (!configStr)
        throw new Error(
          text.configAPI || "Please configure AI API Key in Settings first",
        );
      const config = JSON.parse(configStr);

      let stats;
      let aiData = null;

      if (timeRange === "day") {
        const [statsRes, aiRes] = await Promise.all([
          tauriAPI.getStatsWithAttribution(date),
          tauriAPI.getActivitiesForAI(date),
        ]);
        stats = statsRes;
        aiData = aiRes;
      } else {
        const anchor = anchorDate || date;
        stats = await tauriAPI.getStatsByRange(timeRange, anchor);
      }

      // Call AI Service to generate summary (v4.5 dual-brain)
      const parsedData = await withTimeout(
        AIService.generateSummary(
          intention,
          stats,
          config,
          lang,
          aiData,
          timeRange,
          anchorDate || date,
        ),
        AI_TIMEOUT_MS,
        text.aiTimeout || "AI 响应超时，请检查网络或稍后重试",
      );

      // Cancelled (or superseded) while waiting: don't save the late result
      if (!aiStore.isCurrent(date, token)) return;

      // Save structured data (score/keywords are now authoritative from AIService)
      const savedSummary = await tauriAPI.saveDailySummary(
        date,
        parsedData.content,
        parsedData.score,
        parsedData.keywords,
      );
      if (!savedSummary) {
        throw new Error(
          text?.saveFailed || "Summary generated but failed to save.",
        );
      }

      if (!aiStore.isCurrent(date, token)) return;
      if (onSummarySaved) onSummarySaved();
      aiStore.setSuccess(date, token);
    } catch (err) {
      console.error(err);
      aiStore.setError(
        date,
        err.message ||
          text.networkError ||
          "Generation failed, check network/config",
        token,
      );
    }
  };

  // --- Styles using Variables ---
  const styles = {
    overlay: {
      position: "fixed",
      inset: 0,
      zIndex: 99999,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "rgba(0,0,0,0.4)",
      backdropFilter: "blur(2px)",
    },
    card: {
      backgroundColor: "var(--bg-primary)", // Replaced hardcoded #FFF8E7
      border: "2px solid var(--border-color)", // Replaced #000
      boxShadow: "var(--shadow-active)", // Consistent shadow
      padding: 0,
      width: "800px",
      maxWidth: "95vw",
      maxHeight: "90vh",
      display: "flex",
      flexDirection: "column",
      position: "relative",
    },
    header: {
      padding: "16px",
      borderBottom: "2px solid var(--border-color)",
      backgroundColor: "var(--bg-secondary)",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      flexShrink: 0,
    },
    headerIconBox: {
      width: "40px",
      height: "40px",
      backgroundColor: "var(--yellow-main)", // Replaced #FFD93D
      border: "2px solid var(--border-color)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      boxShadow: "2px 2px 0px 0px var(--border-color)",
      color: "var(--color-black)",
    },
    closeBtn: {
      padding: "6px",
      backgroundColor:
        hoveredBtn === "close" ? "var(--red-main)" : "var(--bg-secondary)",
      color: hoveredBtn === "close" ? "#fff" : "var(--text-main)",
      border: "2px solid var(--border-color)",
      boxShadow:
        hoveredBtn === "close" ? "none" : "4px 4px 0px 0px var(--border-color)",
      transform: hoveredBtn === "close" ? "translate(2px, 2px)" : "none",
      transition:
        "transform 0.1s ease-out, box-shadow 0.1s ease-out, background-color 0.1s ease-out, color 0.1s ease-out",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    },
    contentArea: {
      padding: "32px",
      overflowY: "auto",
      flex: 1,
      minHeight: 0,
      backgroundColor: "var(--bg-primary)",
    },
    // State: Idle
    readyIconBox: {
      display: "inline-block",
      marginBottom: "24px",
      backgroundColor: "var(--green-main)", // Replaced #6BCB77
      border: "2px solid var(--border-color)",
      padding: "24px",
      boxShadow: "6px 6px 0px 0px var(--border-color)",
      borderRadius: 0,
      color: "var(--color-black)",
    },
    highlightBlue: {
      backgroundColor: "var(--blue-main)",
      color: "#fff",
      padding: "0 4px",
      marginLeft: "4px",
    },
    highlightRed: {
      backgroundColor: "var(--red-main)",
      color: "#fff",
      padding: "0 4px",
    },
    mainBtn: {
      padding: "16px 32px",
      backgroundColor: "var(--green-main)",
      border: "2px solid var(--border-color)",
      boxShadow:
        hoveredBtn === "generate"
          ? "none"
          : "4px 4px 0px 0px var(--border-color)",
      transform: hoveredBtn === "generate" ? "translate(2px, 2px)" : "none",
      fontSize: "18px",
      fontWeight: 900,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "12px",
      margin: "0 auto",
      transition:
        "transform 0.1s ease-out, box-shadow 0.1s ease-out, background-color 0.1s ease-out, color 0.1s ease-out",
      cursor: "pointer",
      color: "var(--color-black)",
    },
    // State: Loading
    loader: {
      width: "64px",
      height: "64px",
      border: "8px solid var(--border-color)",
      borderTopColor: "transparent",
      borderRadius: "50%",
      marginBottom: "32px",
    },
    // State: Error
    errorBox: {
      width: "80px",
      height: "80px",
      backgroundColor: "var(--red-main)",
      border: "2px solid var(--border-color)",
      boxShadow: "6px 6px 0px 0px var(--border-color)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      margin: "0 auto 32px auto",
      color: "#fff",
    },
    errorMsg: {
      backgroundColor: "var(--bg-secondary)",
      border: "2px solid var(--border-color)",
      padding: "16px",
      fontFamily: "monospace",
      fontSize: "12px",
      marginBottom: "32px",
      textAlign: "left",
      boxShadow: "inset 0 2px 4px 0 rgba(0,0,0,0.06)",
      maxWidth: "90%",
      margin: "0 auto 32px auto",
      wordBreak: "break-all",
      color: "var(--text-main)",
    },
    cancelBtn: {
      padding: "8px 24px",
      backgroundColor: "var(--bg-secondary)",
      color: "var(--text-main)",
      border: "2px solid var(--border-color)",
      boxShadow:
        hoveredBtn === "cancel"
          ? "none"
          : "4px 4px 0px 0px var(--border-color)",
      transform: hoveredBtn === "cancel" ? "translate(2px, 2px)" : "none",
      fontSize: "14px",
      fontWeight: 900,
      cursor: "pointer",
      textTransform: "uppercase",
      transition:
        "transform 0.1s ease-out, box-shadow 0.1s ease-out, background-color 0.1s ease-out",
    },
    tryAgainBtn: {
      padding: "8px 24px",
      backgroundColor: "var(--green-main)",
      color: "var(--color-black)",
      border: "2px solid var(--border-color)",
      boxShadow:
        hoveredBtn === "tryAgain"
          ? "none"
          : "4px 4px 0px 0px var(--border-color)",
      transform: hoveredBtn === "tryAgain" ? "translate(2px, 2px)" : "none",
      fontSize: "14px",
      fontWeight: 900,
      cursor: "pointer",
      textTransform: "uppercase",
      transition:
        "transform 0.1s ease-out, box-shadow 0.1s ease-out, background-color 0.1s ease-out",
    },
    // State: Success
    scoreCard: {
      backgroundColor: "var(--blue-main)",
      border: "2px solid var(--border-color)",
      boxShadow: "6px 6px 0px 0px var(--border-color)",
      padding: "16px",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
    },
    keywordsCard: {
      backgroundColor: "var(--bg-secondary)",
      border: "2px solid var(--border-color)",
      boxShadow: "6px 6px 0px 0px var(--border-color)",
      padding: "16px",
      display: "flex",
      flexDirection: "column",
    },
    keywordTag: {
      padding: "4px 8px",
      backgroundColor: "var(--yellow-main)",
      border: "2px solid var(--border-color)",
      fontSize: "11px",
      fontWeight: 900,
      boxShadow: "2px 2px 0px 0px var(--border-color)",
      textTransform: "uppercase",
      color: "var(--color-black)",
    },
    contentCard: {
      backgroundColor: "var(--bg-secondary)",
      border: "2px solid var(--border-color)",
      boxShadow: "4px 4px 0px 0px var(--border-color)",
      padding: "32px",
      position: "relative",
      marginTop: "32px",
    },
    contentLabel: {
      position: "absolute",
      top: "-16px",
      left: "24px",
      padding: "4px 16px",
      backgroundColor: "var(--text-main)",
      color: "var(--bg-primary)", // Inverted for label (works in both themes)
      border: "2px solid var(--border-color)",
      fontSize: "10px",
      fontWeight: 900,
      letterSpacing: "0.2em",
      textTransform: "uppercase",
    },
    regenerateBtn: {
      backgroundColor:
        hoveredBtn === "regenerate"
          ? "var(--green-main)"
          : "var(--bg-secondary)",
      border: "2px solid var(--border-color)",
      boxShadow:
        hoveredBtn === "regenerate"
          ? "none"
          : "4px 4px 0px 0px var(--border-color)",
      transform: hoveredBtn === "regenerate" ? "translate(2px, 2px)" : "none",
      padding: "8px 16px",
      display: "flex",
      alignItems: "center",
      gap: "8px",
      cursor: "pointer",
      transition:
        "transform 0.1s ease-out, box-shadow 0.1s ease-out, background-color 0.1s ease-out",
      color: "var(--text-main)",
    },
    // Shared Text Styles
    title: {
      fontSize: "20px",
      fontWeight: 900,
      textTransform: "uppercase",
      margin: 0,
      lineHeight: 1.2,
      color: "var(--text-main)",
    },
    subTitle: {
      fontSize: "10px",
      fontWeight: 700,
      color: "var(--text-dim)",
      letterSpacing: "0.2em",
      margin: 0,
    },
  };

  // Use Portal to escape parent stacking contexts
  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="ai-modal-overlay"
          variants={MODAL_OVERLAY}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={{ duration: MOTION_DURATION_FAST }}
          style={styles.overlay}
          onMouseDown={(e) => {
            overlayDownRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            if (overlayDownRef.current && e.target === e.currentTarget) {
              onClose();
            }
            overlayDownRef.current = false;
          }}
        >
          <motion.div
            key="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label={text.aiSummaryTitle || "AI Daily Review"}
            variants={MODAL_CONTENT}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_STANDARD}
            style={styles.card}
          >
            {/* Header Bar */}
            <div style={styles.header}>
              <div
                style={{ display: "flex", alignItems: "center", gap: "12px" }}
              >
                <div style={styles.headerIconBox}>
                  <Brain size={24} color="currentColor" strokeWidth={2.5} />
                </div>
                <div>
                  <h2 style={styles.title}>
                    {text.aiSummaryTitle || "AI Daily Review"}
                  </h2>
                  <p style={styles.subTitle}>
                    {text.aiSubtitle || "INTENTION VS REALITY"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                onMouseEnter={() => setHoveredBtn("close")}
                onMouseLeave={() => setHoveredBtn(null)}
                onFocus={() => setHoveredBtn("close")}
                onBlur={() => setHoveredBtn(null)}
                style={styles.closeBtn}
                aria-label={text.close || "关闭"}
                title={text.close || "关闭"}
              >
                <X size={20} strokeWidth={3} />
              </button>
            </div>

            {/* Scrollable Content */}
            <div style={styles.contentArea} className="custom-scrollbar">
              {status === "idle" && (
                <div style={{ textAlign: "center", padding: "16px 0" }}>
                  <div style={styles.readyIconBox}>
                    <Target size={48} strokeWidth={2.5} />
                  </div>
                  <h3
                    style={{
                      fontSize: "24px",
                      fontWeight: 900,
                      marginBottom: "16px",
                      textTransform: "uppercase",
                      color: "var(--text-main)",
                    }}
                  >
                    {text.readyTitle}
                  </h3>
                  <p
                    style={{
                      color: "var(--text-secondary)",
                      marginBottom: "40px",
                      fontWeight: 700,
                      lineHeight: 1.6,
                      maxWidth: "85%",
                      margin: "0 auto 40px auto",
                    }}
                  >
                    {text.readyDesc}
                    <span style={styles.highlightBlue}>
                      {text.dailyIntent || "Intention"}
                    </span>
                    {text.readyAgainst}
                    <span style={styles.highlightRed}>
                      {text.activityData || "Activity"}
                    </span>
                    {text.toGenerate}
                  </p>
                  <button
                    onClick={handleGenerate}
                    onMouseEnter={() => setHoveredBtn("generate")}
                    onMouseLeave={() => setHoveredBtn(null)}
                    style={styles.mainBtn}
                  >
                    <Sparkles size={24} strokeWidth={3} />
                    {text.startAnalysis || "GENERATE REVIEW"}
                  </button>
                </div>
              )}

              {status === "loading" && (
                <div
                  style={{
                    textAlign: "center",
                    padding: "40px 0",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    height: "100%",
                  }}
                >
                  <SeedGrowthLoader
                    text={text.analyzing || "正在解析数据..."}
                    caption={text.aiConnecting || "连接 AI 大脑中..."}
                  />
                  <button
                    type="button"
                    onClick={handleCancelGeneration}
                    onMouseEnter={() => setHoveredBtn("cancelGen")}
                    onMouseLeave={() => setHoveredBtn(null)}
                    style={{
                      ...styles.cancelBtn,
                      marginTop: "24px",
                      boxShadow:
                        hoveredBtn === "cancelGen"
                          ? "none"
                          : "4px 4px 0px 0px var(--border-color)",
                      transform:
                        hoveredBtn === "cancelGen"
                          ? "translate(2px, 2px)"
                          : "none",
                    }}
                  >
                    {text.cancelGeneration || text.cancel || "取消"}
                  </button>
                </div>
              )}

              {status === "error" && (
                <div
                  style={{
                    textAlign: "center",
                    padding: "24px 0",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                  }}
                >
                  <div style={styles.errorBox}>
                    <Zap size={40} fill="currentColor" />
                  </div>
                  <h3
                    style={{
                      fontSize: "24px",
                      fontWeight: 900,
                      color: "var(--red-main)",
                      marginBottom: "16px",
                      textTransform: "uppercase",
                    }}
                  >
                    {text.analysisFailed}
                  </h3>
                  <p style={styles.errorMsg}>{errorMsg}</p>
                  <div
                    style={{
                      display: "flex",
                      gap: "16px",
                      justifyContent: "center",
                    }}
                  >
                    <button
                      onClick={onClose}
                      onMouseEnter={() => setHoveredBtn("cancel")}
                      onMouseLeave={() => setHoveredBtn(null)}
                      style={styles.cancelBtn}
                    >
                      {text.cancel || "Cancel"}
                    </button>
                    <button
                      onClick={handleGenerate}
                      onMouseEnter={() => setHoveredBtn("tryAgain")}
                      onMouseLeave={() => setHoveredBtn(null)}
                      style={styles.tryAgainBtn}
                    >
                      {text.tryAgain || "Retry"}
                    </button>
                  </div>
                </div>
              )}

              {status === "success" && summary && (
                <div style={{ paddingBottom: "16px" }}>
                  {/* Score & Keywords Row */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "2fr 3fr",
                      gap: "24px",
                    }}
                  >
                    <div style={styles.scoreCard}>
                      <div
                        style={{
                          fontSize: "10px",
                          fontWeight: 900,
                          textTransform: "uppercase",
                          letterSpacing: "0.1em",
                          color: "rgba(255,255,255,0.8)",
                          marginBottom: "4px",
                        }}
                      >
                        {text.focusScore}
                      </div>
                      <div
                        style={{
                          fontSize: "60px",
                          fontWeight: 900,
                          color: "#fff",
                          fontStyle: "italic",
                          lineHeight: 1,
                        }}
                      >
                        {summary.score}
                      </div>
                    </div>
                    <div style={styles.keywordsCard}>
                      <div
                        style={{
                          fontSize: "10px",
                          fontWeight: 900,
                          textTransform: "uppercase",
                          letterSpacing: "0.1em",
                          color: "var(--text-dim)",
                          marginBottom: "12px",
                          display: "flex",
                          alignItems: "center",
                          gap: "4px",
                        }}
                      >
                        <Hash size={12} /> {text.keywords}
                      </div>
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: "8px",
                          alignContent: "flex-start",
                        }}
                      >
                        {summary.keywords &&
                          summary.keywords.split(/[,，]/).map((k, i) => (
                            <span key={i} style={styles.keywordTag}>
                              {k.trim()}
                            </span>
                          ))}
                      </div>
                    </div>
                  </div>

                  {/* AI Content Card */}
                  <div style={styles.contentCard}>
                    {/* Label Tab */}
                    <div style={styles.contentLabel}>
                      {text.aiReport || "AI REPORT"}
                    </div>
                    <Quote
                      size={40}
                      style={{
                        position: "absolute",
                        top: "-24px",
                        right: "24px",
                        color: "var(--text-dim)",
                        opacity: 0.1,
                        fill: "currentColor",
                      }}
                    />

                    <div style={{ position: "relative", zIndex: 10 }}>
                      <div className="markdown-content">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {summary.content}
                        </ReactMarkdown>
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      paddingTop: "8px",
                      marginTop: "16px",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        color: "var(--text-dim)",
                        fontFamily: "monospace",
                        fontStyle: "italic",
                      }}
                    >
                      {text.systemReady}
                    </div>
                    <button
                      onClick={handleGenerate}
                      onMouseEnter={() => setHoveredBtn("regenerate")}
                      onMouseLeave={() => setHoveredBtn(null)}
                      style={styles.regenerateBtn}
                    >
                      <RotateCcw size={16} strokeWidth={2.5} />
                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: 900,
                          textTransform: "uppercase",
                          letterSpacing: "0.1em",
                        }}
                      >
                        {text.regenerate}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
