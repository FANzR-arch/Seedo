/*
[INPUT]  ：date (YYYY-MM-DD), timeRange (day/week/month/year), selectedDate (Date), onClose, t, lang,
           categories, onCategoryChanged (refresh callback after a rule is saved)
[OUTPUT] ：详细活动列表模态框
[POS]    ：Dashboard 子组件
[DECISION]：支持多时间范围的数据抓取，集成 AI 归信推荐。主题色全部走 CSS 变量以支持暗色模式。
*/
import React, { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import {
  X,
  Search,
  Clock,
  Globe,
  HardDrive,
  Layout,
  Trophy,
  Sparkles,
  Check,
  Loader2,
} from "lucide-react";
import { tauriAPI } from "../tauriAPI";
import { AIService } from "../utils/ai";
import AppIcon from "./ui/AppIcon";
import Favicon from "./ui/Favicon";
import { aggregateActivities } from "../utils/aggregation";
import { toast } from "../utils/toast";
import {
  MODAL_OVERLAY,
  MODAL_CONTENT,
  MOTION_DURATION_FAST,
  MOTION_EASE,
} from "../styles/motion";

// --- Simplified Classification ---
const FILTER_GROUPS = {
  all: { key: "detailTimeline", zh: "详情", en: "Timeline", icon: Layout },
  stats: { key: "detailRanking", zh: "排行", en: "Ranking", icon: Trophy },
  app: { key: "detailApps", zh: "应用", en: "Apps", icon: HardDrive },
  web: { key: "detailWeb", zh: "网页", en: "Web", icon: Globe },
};

const DetailedActivityList = ({
  date,
  timeRange,
  selectedDate,
  onClose,
  t = {},
  lang,
  onCategoryChanged,
}) => {
  const [rawActivities, setRawActivities] = useState([]);
  const [statsSegments, setStatsSegments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeGroup, setActiveGroup] = useState("all");

  // AI & Categories State
  const [allCategories, setAllCategories] = useState([]);
  const [aiSuggestions, setAiSuggestions] = useState({}); // Map<segmentId, { category, loading }>
  const [config, setConfig] = useState({}); // AI Config

  // 离线标签映射：tag id -> { label, emoji, color }
  const [offlineTagsMap, setOfflineTagsMap] = useState({});

  const searchRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Esc closes; focus the search box on open
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current?.();
      }
    };
    window.addEventListener("keydown", onKey);
    const raf = requestAnimationFrame(() =>
      searchRef.current?.focus({ preventScroll: true }),
    );
    return () => {
      window.removeEventListener("keydown", onKey);
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    // Ignore responses that arrive after the range changed / modal closed
    let cancelled = false;
    const fetchInitData = async () => {
      setLoading(true);
      try {
        // 1. Fetch Categories for AI Context
        const cats = await tauriAPI.getCategories();
        if (cancelled) return;
        setAllCategories(cats || []);

        // 2. 获取离线标签 -> 建立 id 到 {label, emoji, color} 的映射
        const offlineTags = await tauriAPI.getOfflineTags();
        if (cancelled) return;
        const tagsMap = {};
        (offlineTags || []).forEach((tag) => {
          tagsMap[tag.id] = {
            label: tag.label,
            emoji: tag.emoji,
            color: tag.color,
          };
        });
        setOfflineTagsMap(tagsMap);

        // 3. Fetch AI Config from Backend
        const raw = await tauriAPI.getSettings("ai_config");
        if (cancelled) return;
        if (raw) {
          try {
            setConfig(JSON.parse(raw));
          } catch (e) {}
        }

        // 4. Fetch Activities based on timeRange
        let data = [];
        const anchor = selectedDate instanceof Date ? selectedDate : new Date();

        if (timeRange === "day" || !timeRange) {
          data = await tauriAPI.getActivitiesByDate(date);
        } else {
          let start, end;
          if (timeRange === "week") {
            const day = anchor.getDay() || 7; // 1=Mon...7=Sun
            const s = new Date(anchor);
            s.setHours(0, 0, 0, 0);
            s.setDate(anchor.getDate() - day + 1);
            const e = new Date(s);
            e.setDate(s.getDate() + 7);
            start = s.getTime();
            end = e.getTime();
          } else if (timeRange === "month") {
            const s = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
            const e = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1);
            start = s.getTime();
            end = e.getTime();
          } else if (timeRange === "year") {
            const s = new Date(anchor.getFullYear(), 0, 1);
            const e = new Date(anchor.getFullYear() + 1, 0, 1);
            start = s.getTime();
            end = e.getTime();
          }
          data = await tauriAPI.getActivitiesByRange(start, end);
        }
        if (cancelled) return;

        // Use the backend's overlap-resolved seconds so this list adds up to
        // exactly the overview total (overlaps counted once, cross-midnight
        // rows clipped to the range). Older backends: fall back to raw span.
        const effectiveMs = (item) =>
          Number.isFinite(item?.effective_sec)
            ? item.effective_sec * 1000
            : Math.max(0, item.end_ts - item.start_ts);
        const rows = (data || []).filter((item) => effectiveMs(item) > 0);

        // Process Timeline Stream
        const timelineMap = new Map();
        rows.forEach((item) => {
          const key = item.url
            ? item.url
            : `${item.app_or_domain}|${item.title}`;
          const duration = effectiveMs(item);
          if (!timelineMap.has(key)) {
            timelineMap.set(key, {
              ...item,
              rowKey: key,
              mergedDuration: duration,
              mergedCount: 1,
              latestTs: item.start_ts,
            });
          } else {
            const existing = timelineMap.get(key);
            existing.mergedDuration += duration;
            existing.mergedCount += 1;
            if (item.start_ts > existing.latestTs) {
              existing.latestTs = item.start_ts;
              existing.start_ts = item.start_ts;
            }
          }
        });
        const timelineSorted = Array.from(timelineMap.values()).sort(
          (a, b) => b.latestTs - a.latestTs,
        );
        setRawActivities(timelineSorted);

        // Process Stats Aggregation
        const normalizedForAgg = rows.map((d) => ({
          process_name: d.source === "offline" ? "Offline Activity" : d.app_or_domain,
          url: d.url,
          page_type: d.page_type,
          duration: effectiveMs(d),
          title: d.title,
          category: d.category,
          path: d.path,
        }));
        setStatsSegments(aggregateActivities(normalizedForAgg));
      } catch (e) {
        console.error("Failed to fetch data", e);
      }
      if (!cancelled) setLoading(false);
    };
    fetchInitData();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, timeRange]);

  // Enhanced Filtering
  const filteredList = useMemo(() => {
    if (activeGroup === "stats") {
      let list = statsSegments;
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        list = list.filter(
          (seg) =>
            seg.name.toLowerCase().includes(term) ||
            (seg.pageType && seg.pageType.toLowerCase().includes(term)),
        );
      }
      return list;
    }

    return rawActivities.filter((item) => {
      const isWeb = !!item.url;
      const group = isWeb ? "web" : "app";
      if (activeGroup === "app" && group !== "app") return false;
      if (activeGroup === "web" && group !== "web") return false;
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        return (
          item.title?.toLowerCase().includes(term) ||
          item.url?.toLowerCase().includes(term) ||
          item.app_or_domain?.toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [activeGroup, searchTerm, rawActivities, statsSegments]);

  // AI returns category *names*; rules must be saved with category *ids*
  const resolveCategoryId = (nameOrId) => {
    if (!nameOrId) return null;
    const needle = String(nameOrId).trim().toLowerCase();
    const match = allCategories.find(
      (c) =>
        String(c.id).toLowerCase() === needle ||
        String(c.name || "")
          .trim()
          .toLowerCase() === needle,
    );
    return match ? match.id : null;
  };

  const getCategoryLabel = (id) => {
    const match = allCategories.find((c) => c.id === id);
    return match?.name || id;
  };

  const handleGetSuggestion = async (
    segmentId,
    segmentName,
    pageType,
    titles,
  ) => {
    if (!config.apiKey) {
      toast.error(
        t.configAPI || "Please configure AI API Key in Settings first.",
      );
      return;
    }

    setAiSuggestions((prev) => ({ ...prev, [segmentId]: { loading: true } }));

    try {
      const singleSegment = [
        { id: segmentId, name: segmentName, pageType, titles },
      ];
      const categoryNames = allCategories.map((c) => c.name || c);
      const result = await AIService.getCategorySuggestions(
        singleSegment,
        categoryNames,
        config,
      );

      const suggestedName = result?.[segmentId];
      const suggestedId = resolveCategoryId(suggestedName);

      if (suggestedId) {
        setAiSuggestions((prev) => ({
          ...prev,
          [segmentId]: { loading: false, category: suggestedId },
        }));
      } else {
        setAiSuggestions((prev) => {
          const next = { ...prev };
          delete next[segmentId];
          return next;
        });
        toast.info(t.aiNoSuggestion || "AI 没有给出可用的分类建议");
      }
    } catch (e) {
      console.error(e);
      setAiSuggestions((prev) => {
        const next = { ...prev };
        delete next[segmentId];
        return next;
      });
      toast.error(
        `${t.aiSuggestionFailed || "AI 分类建议失败"}: ${e?.message || e}`,
      );
    }
  };

  const handleApplyCategory = async (segment, categoryId) => {
    const previousCategory = segment.category;
    // Optimistic UI Update
    setStatsSegments((prev) =>
      prev.map((s) =>
        s.id === segment.id ? { ...s, category: categoryId } : s,
      ),
    );
    setAiSuggestions((prev) => {
      const newState = { ...prev };
      delete newState[segment.id];
      return newState;
    });

    const ok = await tauriAPI.setCategoryRule(segment.name, categoryId);
    if (ok === false) {
      // Roll back
      setStatsSegments((prev) =>
        prev.map((s) =>
          s.id === segment.id ? { ...s, category: previousCategory } : s,
        ),
      );
      toast.error(t.setCategoryFailed || "设置分类失败");
      return;
    }
    toast.success(
      `${t.categoryApplied || "已归类为"} ${getCategoryLabel(categoryId)}`,
    );
    onCategoryChanged?.();
  };

  // --- Formatters ---
  const formatTime = (ts) =>
    new Date(ts).toLocaleTimeString(lang === "zh" ? "zh-CN" : "en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
    });
  const formatDuration = (ms) => {
    const sec = Math.max(0, Math.floor((ms || 0) / 1000));
    if (sec < 60) return `${sec}s`;
    const totalMin = Math.floor(sec / 60);
    if (totalMin < 60) return `${totalMin}m`;
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  };

  // --- Styles ---
  const styles = {
    overlay: {
      position: "fixed",
      inset: 0,
      zIndex: 99999,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "rgba(0,0,0,0.35)",
      backdropFilter: "blur(3px)",
    },
    card: {
      backgroundColor: "var(--bg-primary)",
      color: "var(--text-main)",
      width: "100%",
      maxWidth: "900px",
      height: "80vh",
      display: "flex",
      flexDirection: "column",
      border: "2px solid var(--border-color)",
      boxShadow: "6px 6px 0px 0px var(--shadow-color)",
      fontFamily: '"Inter", "Microsoft YaHei", sans-serif',
      overflow: "hidden",
      outline: "none",
    },
    header: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "16px 20px",
      borderBottom: "2px solid var(--border-color)",
      backgroundColor: "var(--yellow-main)",
      color: "var(--text-on-accent)",
    },
    toolbar: {
      padding: "12px 20px",
      borderBottom: "1px solid var(--border-color)",
      display: "flex",
      alignItems: "center",
      gap: "16px",
      backgroundColor: "var(--bg-secondary)",
    },
    searchInput: {
      width: "100%",
      padding: "8px 12px 8px 32px",
      border: "1px solid var(--border-color)",
      fontSize: "13px",
      fontWeight: 500,
      backgroundColor: "var(--bg-primary)",
      color: "var(--text-main)",
      borderRadius: 0,
    },
    filterBtn: (isActive) => ({
      padding: "6px 16px",
      fontSize: "12px",
      fontWeight: "bold",
      border: "none",
      borderRight: "1px solid var(--border-color)",
      backgroundColor: isActive ? "var(--text-main)" : "var(--bg-secondary)",
      color: isActive ? "var(--bg-primary)" : "var(--text-main)",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      gap: "6px",
      transition: "background-color 0.15s ease-out, color 0.15s ease-out",
    }),
    tag: {
      fontSize: "10px",
      fontWeight: "700",
      padding: "1px 6px",
      backgroundColor: "var(--bg-tertiary)",
      border: "1px solid var(--border-soft)",
      color: "var(--text-secondary)",
      marginLeft: "8px",
      textTransform: "uppercase",
    },
  };

  const closeLabel = t.close || "关闭";
  const totalStatsDuration = statsSegments.reduce(
    (acc, curr) => acc + (curr.totalDuration || 0),
    0,
  );

  return createPortal(
    <motion.div
      style={styles.overlay}
      variants={MODAL_OVERLAY}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ duration: MOTION_DURATION_FAST }}
      onMouseDown={(e) => {
        e.currentTarget.dataset.downOnOverlay = String(
          e.target === e.currentTarget,
        );
      }}
      onClick={(e) => {
        if (
          e.target === e.currentTarget &&
          e.currentTarget.dataset.downOnOverlay === "true"
        )
          onClose();
      }}
    >
      <motion.div
        style={styles.card}
        role="dialog"
        aria-modal="true"
        aria-label={t.detailedActivity || "详细活动"}
        variants={MODAL_CONTENT}
        transition={{
          type: "tween",
          duration: MOTION_DURATION_FAST,
          ease: MOTION_EASE,
        }}
      >
        {/* Header */}
        <div style={styles.header}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <Clock size={20} strokeWidth={2.5} />
            <div>
              <h2
                style={{
                  fontSize: "16px",
                  fontWeight: "900",
                  margin: 0,
                  textTransform: "uppercase",
                }}
              >
                {t.detailedActivity || "详细活动"}
              </h2>
              <span
                style={{ fontSize: "11px", fontWeight: "600", opacity: 0.7 }}
              >
                {date}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            title={closeLabel}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "inherit",
              display: "flex",
              padding: 4,
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Toolbar */}
        <div style={styles.toolbar}>
          <div
            role="tablist"
            style={{
              display: "flex",
              gap: "0px",
              border: "1px solid var(--border-color)",
              backgroundColor: "var(--bg-secondary)",
            }}
          >
            {Object.entries(FILTER_GROUPS).map(([key, group]) => {
              const Icon = group.icon;
              const label = t[group.key] || group[lang] || group.en;
              return (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeGroup === key}
                  key={key}
                  onClick={() => setActiveGroup(key)}
                  style={styles.filterBtn(activeGroup === key)}
                  title={label}
                >
                  {key === activeGroup && <Icon size={12} />}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          <div style={{ position: "relative", flex: 1, maxWidth: "300px" }}>
            <Search
              style={{
                position: "absolute",
                left: "10px",
                top: "50%",
                transform: "translateY(-50%)",
                opacity: 0.5,
                width: "14px",
                height: "14px",
              }}
            />
            <input
              ref={searchRef}
              type="text"
              placeholder={t.searchPlaceholder || "搜索..."}
              aria-label={t.searchPlaceholder || "搜索..."}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={styles.searchInput}
            />
          </div>
        </div>

        {/* List Content */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            backgroundColor: "var(--bg-primary)",
            padding: 0,
          }}
        >
          {loading ? (
            <div
              style={{
                padding: "40px",
                textAlign: "center",
                color: "var(--text-dim)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <Loader2 size={16} className="animate-spin" />
              {t.loading || "加载中..."}
            </div>
          ) : filteredList.length === 0 ? (
            <div
              style={{
                padding: "40px",
                textAlign: "center",
                color: "var(--text-dim)",
                fontSize: "12px",
              }}
            >
              {t.noRecordsFound || "没有找到相关记录"}
            </div>
          ) : (
            <div>
              {filteredList.map((item, idx) => {
                const isStats = activeGroup === "stats";
                const isWeb = isStats ? item.isWeb : !!item.url;
                const duration = isStats
                  ? item.totalDuration
                  : item.mergedDuration ?? item.end_ts - item.start_ts;
                const title = isStats
                  ? item.titles && item.titles.length > 0
                    ? item.titles[0]
                    : ""
                  : item.title || item.app_or_domain;
                const rawSourceName = isStats ? item.name : item.app_or_domain;
                const path = isStats ? item.paths : item.path;
                const category = item.category;
                const segmentId = item.id;
                const suggestion = isStats ? aiSuggestions[segmentId] : null;

                // 离线活动：用 offlineTagsMap 替换 sourceName 和 emoji
                const isOffline = !isStats && item.source === "offline";
                const offlineTag = isOffline
                  ? offlineTagsMap[rawSourceName]
                  : null;
                const sourceName = offlineTag
                  ? offlineTag.label
                  : rawSourceName;

                const isLast = idx === filteredList.length - 1;
                // Stable keys so AppIcon/Favicon state isn't reused for a different row
                const rowKey = isStats
                  ? `s|${item.id ?? item.name}`
                  : `r|${item.rowKey ?? `${item.app_or_domain}|${item.title}|${item.url}`}`;

                return (
                  <div
                    key={rowKey}
                    className="detailed-activity-row"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                      padding: "10px 20px",
                      borderBottom: isLast
                        ? "none"
                        : "1px solid var(--divider)",
                      cursor: "default",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "12px",
                        fontFamily: "monospace",
                        opacity: 0.6,
                        minWidth: isStats ? "30px" : "45px",
                        textAlign: "right",
                        fontWeight: isStats ? "bold" : "normal",
                      }}
                    >
                      {isStats
                        ? `#${idx + 1}`
                        : formatTime(item.start_ts || item.latestTs)}
                    </span>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: "bold",
                        padding: "2px 0",
                        backgroundColor: isStats
                          ? "var(--text-main)"
                          : "var(--bg-tertiary)",
                        color: isStats
                          ? "var(--bg-primary)"
                          : "var(--text-main)",
                        borderRadius: "2px",
                        minWidth: "48px",
                        paddingInline: "4px",
                        display: "inline-block",
                        textAlign: "center",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {formatDuration(duration)}
                    </span>
                    <div
                      style={{
                        width: "24px",
                        height: "24px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                        opacity: isWeb ? 1 : 0.8,
                      }}
                    >
                      {isOffline && offlineTag ? (
                        <span style={{ fontSize: "18px", lineHeight: 1 }}>
                          {offlineTag.emoji}
                        </span>
                      ) : isWeb ? (
                        <Favicon
                          url={isStats ? `http://${rawSourceName}` : item.url}
                          size={16}
                        />
                      ) : path ? (
                        <AppIcon
                          processName={rawSourceName}
                          path={path}
                          size={20}
                          onlyIcon={true}
                        />
                      ) : (
                        <HardDrive size={16} />
                      )}
                    </div>

                    <div
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "13px",
                          fontWeight: "800",
                          color: "var(--text-main)",
                          whiteSpace: "nowrap",
                          fontFamily: '"JetBrains Mono", monospace',
                          letterSpacing: "-0.3px",
                        }}
                      >
                        {sourceName}
                      </span>
                      {isWeb && item.pageType && (
                        <span style={styles.tag}>{item.pageType}</span>
                      )}

                      {/* AI Suggestion UI */}
                      {isStats &&
                        category === "Unclassified" &&
                        !suggestion && (
                          <button
                            type="button"
                            title={t.askAICategory || "让 AI 推荐分类"}
                            aria-label={t.askAICategory || "让 AI 推荐分类"}
                            style={{
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                              color: "#8b5cf6",
                              padding: "4px",
                              display: "flex",
                            }}
                            onClick={() =>
                              handleGetSuggestion(
                                segmentId,
                                sourceName,
                                item.pageType,
                                item.titles,
                              )
                            }
                          >
                            <Sparkles
                              size={14}
                              fill="#8b5cf6"
                              fillOpacity={0.2}
                            />
                          </button>
                        )}

                      {isStats && suggestion && suggestion.loading && (
                        <Loader2
                          size={14}
                          className="animate-spin"
                          style={{ color: "var(--text-dim)" }}
                          aria-label={t.loading || "加载中..."}
                        />
                      )}

                      {isStats && suggestion && suggestion.category && (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "4px",
                            backgroundColor: "var(--purple-muted)",
                            padding: "2px 8px",
                            borderRadius: "12px",
                            border: "1px solid var(--purple-main)",
                            fontSize: "11px",
                            color: "var(--text-main)",
                          }}
                        >
                          <Sparkles size={10} fill="currentColor" />
                          <span style={{ fontWeight: "600" }}>
                            {getCategoryLabel(suggestion.category)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleApplyCategory(item, suggestion.category)
                            }
                            style={{
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                              marginLeft: "4px",
                              display: "flex",
                              alignItems: "center",
                              color: "inherit",
                            }}
                            title={t.acceptSuggestion || "采纳"}
                            aria-label={t.acceptSuggestion || "采纳"}
                          >
                            <Check size={12} strokeWidth={3} />
                          </button>
                        </div>
                      )}

                      {!isStats && (
                        <span
                          style={{
                            fontSize: "12px",
                            fontWeight: "500",
                            color: "var(--text-secondary)",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            flex: 1,
                          }}
                          title={title}
                        >
                          {title}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <style>{`
          .detailed-activity-row {
            transition: background-color 0.15s ease-out;
          }
          .detailed-activity-row:hover {
            background-color: var(--hover-bg);
          }
        `}</style>
        <div
          style={{
            padding: "10px",
            backgroundColor: "var(--bg-secondary)",
            borderTop: "1px solid var(--border-color)",
            fontSize: "11px",
            textAlign: "center",
            color: "var(--text-secondary)",
            fontWeight: 500,
          }}
        >
          {activeGroup === "stats"
            ? `${statsSegments.length} ${t.segmentsUnit || "个片段"} • ${t.total || "总计"} ${formatDuration(totalStatsDuration)}`
            : `${filteredList.length} ${t.itemsUnit || "条记录"}`}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
};

export default DetailedActivityList;
