/*
[INPUT]  ：date (YYYY-MM-DD), timeRange (day/week/month/year), selectedDate (Date), onClose, t, lang
[OUTPUT] ：详细活动列表模态框
[POS]    ：Dashboard 子组件
[DECISION]：支持多时间范围的数据抓取，集成 AI 归信推荐。
*/
import React, { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Search,
  Clock,
  Globe,
  Video,
  BookOpen,
  FileText,
  MessageCircle,
  ShoppingCart,
  Music,
  Mail,
  Terminal,
  Palette,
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

// --- Simplified Classification ---
const FILTER_GROUPS = {
  all: { zh: "详情", en: "Timeline", icon: Layout },
  stats: { zh: "排行", en: "Ranking", icon: Trophy },
  app: { zh: "应用", en: "Apps", icon: HardDrive },
  web: { zh: "网页", en: "Web", icon: Globe },
};

const DetailedActivityList = ({
  date,
  timeRange,
  selectedDate,
  onClose,
  t,
  lang,
}) => {
  const [rawActivities, setRawActivities] = useState([]);
  const [statsSegments, setStatsSegments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeGroup, setActiveGroup] = useState("all");

  // AI & Categories State
  const [allCategories, setAllCategories] = useState([]); // List of category names
  const [aiSuggestions, setAiSuggestions] = useState({}); // Map<segmentId, { category: string, loading: bool }>
  const [config, setConfig] = useState({}); // AI Config

  // 离线标签映射：tag id -> { label, emoji, color }
  const [offlineTagsMap, setOfflineTagsMap] = useState({});

  useEffect(() => {
    const fetchInitData = async () => {
      setLoading(true);
      try {
        // 1. Fetch Categories for AI Context
        const cats = await tauriAPI.getCategories();
        setAllCategories(cats || []);

        // 2. 获取离线标签 -> 建立 id 到 {label, emoji, color} 的映射
        const offlineTags = await tauriAPI.getOfflineTags();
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
        if (raw) {
          try {
            setConfig(JSON.parse(raw));
          } catch (e) {}
        }

        // 3. Fetch Activities based on timeRange
        let data = [];
        const anchor = selectedDate instanceof Date ? selectedDate : new Date();

        if (timeRange === "day" || !timeRange) {
          data = await tauriAPI.getActivitiesByDate(date);
        } else {
          // Calculate start/end of range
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
            const e = new Date(
              anchor.getFullYear(),
              anchor.getMonth() + 1,
              0,
              23,
              59,
              59,
              999,
            );
            start = s.getTime();
            end = e.getTime();
          } else if (timeRange === "year") {
            const s = new Date(anchor.getFullYear(), 0, 1);
            const e = new Date(anchor.getFullYear(), 11, 31, 23, 59, 59, 999);
            start = s.getTime();
            end = e.getTime();
          }
          data = await tauriAPI.getActivitiesByRange(start, end);
        }

        // Process Timeline Stream
        const timelineMap = new Map();
        (data || []).forEach((item) => {
          const key = item.url
            ? item.url
            : `${item.app_or_domain}|${item.title}`;
          const duration = item.end_ts - item.start_ts;
          if (!timelineMap.has(key)) {
            timelineMap.set(key, {
              ...item,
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
        const normalizedForAgg = (data || []).map((d) => ({
          process_name: d.app_or_domain,
          url: d.url,
          page_type: d.page_type,
          duration: d.end_ts - d.start_ts,
          title: d.title,
          category: d.category,
          path: d.path,
        }));
        const aggregated = aggregateActivities(normalizedForAgg);
        setStatsSegments(aggregated);
      } catch (e) {
        console.error("Failed to fetch data", e);
      }
      setLoading(false);
    };
    fetchInitData();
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

  const handleGetSuggestion = async (
    segmentId,
    segmentName,
    pageType,
    titles,
  ) => {
    if (!config.apiKey) {
      alert(
        lang === "zh"
          ? "请先在设置中配置 AI API Key"
          : "Please configure AI API Key in Settings first.",
      );
      return;
    }

    // Set Loading State
    setAiSuggestions((prev) => ({ ...prev, [segmentId]: { loading: true } }));

    try {
      // Construct single item segment for AI
      const singleSegment = [
        { id: segmentId, name: segmentName, pageType, titles },
      ];

      // Call AI Service
      // Note: We send [allCategories] names
      const categoryNames = allCategories.map((c) => c.name || c);
      const result = await AIService.getCategorySuggestions(
        singleSegment,
        categoryNames,
        config,
      );

      const suggestedCategory = result[segmentId];

      if (suggestedCategory) {
        setAiSuggestions((prev) => ({
          ...prev,
          [segmentId]: { loading: false, category: suggestedCategory },
        }));
      } else {
        setAiSuggestions((prev) => ({
          ...prev,
          [segmentId]: { loading: false, error: "No suggestion" },
        }));
      }
    } catch (e) {
      console.error(e);
      setAiSuggestions((prev) => ({
        ...prev,
        [segmentId]: { loading: false, error: "Failed" },
      }));
    }
  };

  const handleApplyCategory = async (segment, newCategory) => {
    // Optimistic UI Update
    const updatedSegments = statsSegments.map((s) =>
      s.id === segment.id ? { ...s, category: newCategory } : s,
    );
    setStatsSegments(updatedSegments);

    // Update Local Suggestion State to "Done"
    setAiSuggestions((prev) => {
      const newState = { ...prev };
      delete newState[segment.id];
      return newState;
    });

    // Persist to Backend (Try simple rule first)
    // [TODO] Verify if backend supports domain-based rules via this API
    await tauriAPI.setCategoryRule(segment.name, newCategory);
  };

  // --- Formatters ---
  // --- Formatters ---
  const formatTime = (ts) =>
    new Date(ts).toLocaleTimeString(lang === "zh" ? "zh-CN" : "en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
    });
  const formatDuration = (ms) => {
    const sec = Math.floor(ms / 1000);
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    return `${min}m`;
  };

  // --- Styles ---
  const styles = {
    overlay: {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 99999,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "rgba(0,0,0,0.3)",
      backdropFilter: "blur(3px)",
    },
    card: {
      backgroundColor: "#FFFCF5",
      color: "#000",
      width: "100%",
      maxWidth: "900px",
      height: "80vh",
      display: "flex",
      flexDirection: "column",
      border: "2px solid #000",
      boxShadow: "6px 6px 0px 0px #000",
      fontFamily: '"Intter", "Microsoft YaHei", sans-serif',
      overflow: "hidden",
    },
    header: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "16px 20px",
      borderBottom: "2px solid #000",
      backgroundColor: "#FFD93D",
    },
    toolbar: {
      padding: "12px 20px",
      borderBottom: "1px solid #000",
      display: "flex",
      alignItems: "center",
      gap: "16px",
      backgroundColor: "#fff",
    },
    searchInput: {
      width: "100%",
      padding: "8px 12px 8px 32px",
      border: "1px solid #000",
      fontSize: "13px",
      fontWeight: 500,
      outline: "none",
      backgroundColor: "#fff",
      borderRadius: 0,
    },
    filterBtn: (isActive) => ({
      padding: "6px 16px",
      fontSize: "12px",
      fontWeight: "bold",
      border: "none",
      borderRight: "1px solid #000",
      backgroundColor: isActive ? "#000" : "#fff",
      color: isActive ? "#fff" : "#000",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      gap: "6px",
    }),
    tag: (type) => ({
      fontSize: "10px",
      fontWeight: "700",
      padding: "1px 6px",
      backgroundColor: "#f3f4f6",
      border: "1px solid #00000020",
      marginLeft: "8px",
      textTransform: "uppercase",
    }),
  };

  return createPortal(
    <div
      style={styles.overlay}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div style={styles.card}>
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
                {t?.detailedActivity ||
                  (lang === "zh" ? "详细活动" : "Activity Log")}
              </h2>
              <span
                style={{ fontSize: "11px", fontWeight: "600", opacity: 0.6 }}
              >
                {date}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ background: "none", border: "none", cursor: "pointer" }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Toolbar */}
        <div style={styles.toolbar}>
          <div
            style={{
              display: "flex",
              gap: "0px",
              border: "1px solid #000",
              backgroundColor: "#fff",
            }}
          >
            {Object.entries(FILTER_GROUPS).map(([key, config]) => {
              const Icon = config.icon;
              return (
                <button
                  key={key}
                  onClick={() => setActiveGroup(key)}
                  style={styles.filterBtn(activeGroup === key)}
                  title={config[lang] || config.en}
                >
                  {key === activeGroup && <Icon size={12} />}
                  <span>{config[lang] || config.en}</span>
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
                opacity: 0.4,
                width: "14px",
                height: "14px",
              }}
            />
            <input
              type="text"
              placeholder={lang === "zh" ? "搜索..." : "Search..."}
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
            backgroundColor: "#fff",
            padding: 0,
          }}
        >
          {loading ? (
            <div style={{ padding: "20px", textAlign: "center" }}>
              Loading...
            </div>
          ) : filteredList.length === 0 ? (
            <div
              style={{
                padding: "40px",
                textAlign: "center",
                opacity: 0.5,
                fontSize: "12px",
              }}
            >
              没有找到相关记录
            </div>
          ) : (
            <div>
              {filteredList.map((item, idx) => {
                const isStats = activeGroup === "stats";
                const isWeb = isStats ? item.isWeb : !!item.url;
                const duration = isStats
                  ? item.totalDuration
                  : item.mergedDuration || item.end_ts - item.start_ts;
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

                return (
                  <div
                    key={idx}
                    className="detailed-activity-row"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                      padding: "10px 20px",
                      borderBottom: isLast ? "none" : "1px solid #eee",
                      cursor: "default",
                      backgroundColor: "#fff",
                      transition: "background-color 0.1s ease",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "12px",
                        fontFamily: "monospace",
                        opacity: 0.5,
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
                        backgroundColor: isStats ? "#000" : "#eee",
                        color: isStats ? "#fff" : "#000",
                        borderRadius: "2px",
                        width: "48px",
                        display: "inline-block",
                        textAlign: "center",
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
                        opacity: isWeb ? 1 : 0.7,
                      }}
                    >
                      {isOffline && offlineTag ? (
                        // 离线活动：直接渲染对应的 emoji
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
                          color: "#000",
                          whiteSpace: "nowrap",
                          fontFamily: '"JetBrains Mono", monospace',
                          letterSpacing: "-0.3px",
                        }}
                      >
                        {sourceName}
                      </span>
                      {isWeb && item.pageType && (
                        <span style={styles.tag(item.pageType)}>
                          {item.pageType}
                        </span>
                      )}

                      {/* AI Suggestion UI */}
                      {isStats &&
                        category === "Unclassified" &&
                        !suggestion && (
                          <button
                            title="Ask AI for Category"
                            style={{
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                              color: "#8b5cf6",
                              padding: "4px",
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
                          className="animate-spin text-gray-400"
                        />
                      )}

                      {isStats && suggestion && suggestion.category && (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "4px",
                            backgroundColor: "#F3E8FF",
                            padding: "2px 8px",
                            borderRadius: "12px",
                            border: "1px solid #D8B4FE",
                            fontSize: "11px",
                            color: "#6B21A8",
                          }}
                        >
                          <Sparkles size={10} fill="currentColor" />
                          <span style={{ fontWeight: "600" }}>
                            {suggestion.category}
                          </span>
                          <button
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
                            }}
                            title="Accept"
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
                            color: "#6b7280",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            flex: 1,
                            opacity: 0.9,
                          }}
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
          .detailed-activity-row:hover {
            background-color: #f9fafb !important;
          }
        `}</style>
        <div
          style={{
            padding: "10px",
            backgroundColor: "#fafafa",
            borderTop: "1px solid #000",
            fontSize: "11px",
            textAlign: "center",
            color: "#666",
            fontWeight: 500,
          }}
        >
          {activeGroup === "stats"
            ? `${statsSegments.length} Segments • Total ${formatDuration(statsSegments.reduce((acc, curr) => acc + curr.totalDuration, 0))}`
            : `${filteredList.length} Items`}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default DetailedActivityList;
