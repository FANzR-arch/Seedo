/*
[INPUT]  ：t, selectedDate
[OUTPUT] ：Offline Activity List & Management
[POS]    ：New Tab in App
[DECISION]：Separate tab for clear distinction from computer usage.
*/
import React, { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Tag, Trash2, Edit2, Clock, Save, Plus, X } from "lucide-react";
import { UIcolor } from "../UIcolor";
import { tauriAPI } from "../tauriAPI";
import OfflineTagManager from "./OfflineTagManager";
import Modal from "./ui/Modal";
import { toast, confirmDialog } from "../utils/toast";
import { MOTION_DURATION_STANDARD, MOTION_EASE } from "../styles/motion";
import {
  listPendingAway,
  removePendingAway,
  subscribePendingAway,
} from "../utils/pendingAway";

const DAY_MS = 24 * 60 * 60 * 1000;

// "HH:MM" -> [h, m] or null when empty/invalid
const parseHHMM = (value) => {
  if (typeof value !== "string" || !value.includes(":")) return null;
  const [h, m] = value.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return [h, m];
};

const toHHMM = (ts) =>
  new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

const sameLocalDay = (a, b) => {
  const x = new Date(a);
  const y = new Date(b);
  return (
    x.getFullYear() === y.getFullYear() &&
    x.getMonth() === y.getMonth() &&
    x.getDate() === y.getDate()
  );
};

// Start/end "HH:MM" on the day of `baseTs`; an end earlier than the start
// means the entry runs past midnight. Equal times are flagged, never 24h.
const computeRange = (baseTs, startHHMM, endHHMM) => {
  const start = parseHHMM(startHHMM);
  const end = parseHHMM(endHHMM);
  if (!start || !end) return { valid: false };
  const s = new Date(baseTs);
  s.setHours(start[0], start[1], 0, 0);
  const e = new Date(baseTs);
  e.setHours(end[0], end[1], 0, 0);
  const startMs = s.getTime();
  let endMs = e.getTime();
  if (endMs === startMs) return { valid: false, sameTime: true };
  const nextDay = endMs < startMs;
  if (nextDay) endMs += DAY_MS;
  return { valid: true, startMs, endMs, nextDay };
};

const PRESET_COLORS = [
  "#a7f3d0",
  "#fbcfe8",
  "#fde68a",
  "#bfdbfe",
  "#fef3c7",
  "#e0e7ff",
  "#cbd5e1",
  "#d8b4fe",
  "#fda4af",
  "#fca5a5",
  "#d1fae5",
  "#c4b5fd",
];

const OfflineActivityTab = ({ t, selectedDate, lang, onChanged }) => {
  const [activities, setActivities] = useState([]);
  const [pendingAway, setPendingAway] = useState(() => listPendingAway());
  useEffect(
    () => subscribePendingAway(() => setPendingAway(listPendingAway())),
    [],
  );
  const [tags, setTags] = useState([]);
  const [showTagManager, setShowTagManager] = useState(false);

  // Edit State
  const [editingItem, setEditingItem] = useState(null);
  const [editForm, setEditForm] = useState({
    tagId: "",
    startTime: "",
    endTime: "",
  });

  // Category Color State
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [offlineCategoryColor, setOfflineCategoryColor] = useState(
    "var(--bg-tertiary)",
  );
  const [editError, setEditError] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const loadSeqRef = useRef(0);

  const loadData = useCallback(async () => {
    if (!selectedDate) return;
    const seq = ++loadSeqRef.current;
    const offset = selectedDate.getTimezoneOffset() * 60000;
    const dateStr = new Date(selectedDate.getTime() - offset)
      .toISOString()
      .split("T")[0];

    const [acts, allTags, cats] = await Promise.all([
      tauriAPI.getOfflineActivities(dateStr),
      tauriAPI.getOfflineTags(),
      tauriAPI.getCategories(),
    ]);
    // Ignore stale responses when the date changed mid-flight
    if (seq !== loadSeqRef.current) return;

    setActivities(acts || []);
    setTags(allTags || []);

    // Find Offline Category Color
    const offCat = cats?.find((c) => ["Offline", "offline"].includes(c.id));
    if (offCat) {
      setOfflineCategoryColor(offCat.color);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const formatTime = (ts) => {
    return new Date(ts).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  };

  const formatDuration = (secs) => {
    if (!secs) return "0m";
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  const handleDelete = async (id) => {
    const ok = await confirmDialog({
      title: t.confirmDeleteActivity || "删除此活动？",
      message: t.irreversibleAction || "此操作无法撤销。",
      confirmText: t.confirmDelete || "删除",
      cancelText: t.cancel || "取消",
      danger: true,
    });
    if (!ok) return;
    const result = await tauriAPI.deleteOfflineActivity(id);
    if (result === false) {
      toast.error(t.deleteFailed || "删除失败，请重试");
    }
    loadData();
  };

  // Manual backfill: a fresh entry on the selected day, or a missed away
  // period from the return popup (prefilled with its real times).
  const openNewEntry = (pending) => {
    const defaultTag = tags[0]?.id || "";
    setEditError("");
    if (pending) {
      setEditingItem({ isNew: true, start_ts: pending.start_ts, pendingStart: pending.start_ts });
      setEditForm({
        tagId: defaultTag,
        startTime: toHHMM(pending.start_ts),
        endTime: toHHMM(pending.end_ts),
      });
      return;
    }
    const base = new Date(selectedDate || Date.now());
    const now = new Date();
    const isToday = sameLocalDay(base, now);
    // Default: the last hour today, 12:00-13:00 on past days
    const endRef = isToday ? now : new Date(base.setHours(13, 0, 0, 0));
    const startRef = new Date(endRef.getTime() - 60 * 60 * 1000);
    const startTs = sameLocalDay(startRef, endRef) ? startRef.getTime() : new Date(endRef).setHours(0, 0, 0, 0);
    setEditingItem({ isNew: true, start_ts: startTs });
    setEditForm({ tagId: defaultTag, startTime: toHHMM(startTs), endTime: toHHMM(endRef) });
  };

  const formatDayTime = (ts) => {
    if (selectedDate && !sameLocalDay(ts, selectedDate)) {
      const d = new Date(ts);
      const prefix = ts < new Date(selectedDate).setHours(0, 0, 0, 0)
        ? t.prevDayShort || "前一天"
        : t.nextDayShort || "次日";
      return `${prefix} ${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")} ${toHHMM(ts)}`;
    }
    return toHHMM(ts);
  };

  const formRange = editingItem
    ? computeRange(editingItem.start_ts, editForm.startTime, editForm.endTime)
    : null;

  const handleEditClick = (item) => {
    const toTime = toHHMM;
    // Match by id (labels may repeat); fall back to label for legacy rows
    const matchedTag =
      tags.find((tag) => tag.id === item.tag_id) ||
      tags.find((tag) => tag.label === item.label);

    setEditError("");
    setEditingItem(item);
    setEditForm({
      tagId: matchedTag ? matchedTag.id : "",
      startTime: toTime(item.start_ts),
      endTime: toTime(item.end_ts),
    });
  };

  const handleSaveEdit = async () => {
    if (!editingItem || isSavingEdit) return;
    if (!editForm.tagId) {
      setEditError(t.selectTagRequired || "请选择一个标签");
      return;
    }

    if (!parseHHMM(editForm.startTime) || !parseHHMM(editForm.endTime)) {
      setEditError(t.invalidTimeRange || "请输入有效的开始和结束时间");
      return;
    }

    const range = computeRange(editingItem.start_ts, editForm.startTime, editForm.endTime);
    if (range.sameTime) {
      // Equal times used to be silently saved as a full 24 hours.
      setEditError(t.sameStartEnd || "开始和结束时间不能相同");
      return;
    }
    const { startMs, endMs } = range;
    const durationSecs = Math.round((endMs - startMs) / 1000);
    if (!Number.isFinite(durationSecs) || durationSecs <= 0) {
      setEditError(t.invalidTimeRange || "请输入有效的开始和结束时间");
      return;
    }
    if (startMs > Date.now()) {
      setEditError(t.futureTimeNotAllowed || "不能记录未来的时间");
      return;
    }

    setIsSavingEdit(true);
    try {
      const result = editingItem.isNew
        ? await tauriAPI.submitOfflineActivity(startMs, durationSecs, editForm.tagId)
        : await tauriAPI.updateOfflineActivity(
            editingItem.id,
            editForm.tagId,
            startMs,
            durationSecs,
          );
      if (result === false) {
        setEditError(t.saveFailed || "保存失败，请重试");
        return;
      }
      if (editingItem.pendingStart != null) removePendingAway(editingItem.pendingStart);
      setEditingItem(null);
      if (editingItem.isNew) toast.success(t.saved || "已保存");
      loadData();
      onChanged?.();
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleUpdateCategoryColor = async (newColor) => {
    const cats = (await tauriAPI.getCategories()) || [];
    const newCats = cats.map((c) => {
      if (["Offline", "offline"].includes(c.id)) {
        return { ...c, color: newColor };
      }
      return c;
    });
    const ok = await tauriAPI.saveCategories(newCats);
    if (ok === false) {
      toast.error(t.saveFailed || "保存失败，请重试");
      return;
    }
    setOfflineCategoryColor(newColor);
    setShowColorPicker(false);
  };

  const closeTagManager = () => {
    setShowTagManager(false);
    // Tags may have been added/edited/deleted: refresh labels & dropdown
    loadData();
  };

  return (
    <div
      style={{
        padding: "24px",
        height: "100%",
        overflowY: "auto",
        background: "transparent",
      }}
    >
      {/* Header: Actions */}
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "center",
          marginBottom: "16px",
        }}
      >
        <div style={{ display: "flex", gap: "12px" }}>
          {/* Manual backfill */}
          <button
            type="button"
            className="brutalist-btn"
            onClick={() => openNewEntry(null)}
            style={{
              background: "var(--green-main)",
              color: "var(--color-black)",
              padding: "6px 12px",
              fontSize: "0.85rem",
              display: "flex",
              alignItems: "center",
            }}
          >
            <Plus size={14} style={{ marginRight: "6px" }} />
            {t.addOfflineActivity || "补录活动"}
          </button>
          {/* Category Colors Button */}
          <button
            className="brutalist-btn"
            onClick={() => setShowColorPicker(true)}
            style={{
              background: "var(--bg-secondary)",
              color: "var(--text-main)",
              padding: "6px 12px",
              fontSize: "0.85rem",
              display: "flex",
              alignItems: "center",
            }}
          >
            <div
              style={{
                width: 12,
                height: 12,
                background: offlineCategoryColor,
                border: "1px solid var(--border-color)",
                marginRight: 8,
              }}
            ></div>
            {t.categoryColors || "分类配色"}
          </button>

          {/* Manage Tags Button */}
          <button
            className="brutalist-btn"
            onClick={() => setShowTagManager(true)}
            style={{
              background: "var(--bg-secondary)",
              color: "var(--text-main)",
              padding: "6px 12px",
              fontSize: "0.85rem",
            }}
          >
            <Tag size={14} style={{ marginRight: "6px" }} />
            {t.manageTags || "管理标签"}
          </button>
        </div>
      </div>

      {/* Missed away periods (popup skipped / timed out) */}
      <AnimatePresence initial={false}>
        {pendingAway.length > 0 && (
          <motion.div
            key="pending-away"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: MOTION_DURATION_STANDARD, ease: MOTION_EASE }}
            style={{
              marginBottom: "16px",
              border: "2px dashed var(--border-color)",
              background: "var(--bg-secondary)",
              padding: "12px 16px",
            }}
          >
            <div
              style={{
                fontWeight: 800,
                fontSize: "0.9rem",
                color: "var(--text-main)",
                marginBottom: "8px",
              }}
            >
              {t.pendingAwayTitle || "未记录的离开时段"}
              <span style={{ fontWeight: 600, color: "var(--text-dim)", marginLeft: 8, fontSize: "0.8rem" }}>
                {t.pendingAwayDesc || "弹窗被跳过或超时，可以在这里补录"}
              </span>
            </div>
            {pendingAway.map((p) => (
              <div
                key={p.start_ts}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  padding: "6px 0",
                  borderTop: "1px solid var(--gray-3)",
                }}
              >
                <span style={{ fontFamily: "monospace", fontSize: "0.85rem", color: "var(--text-main)" }}>
                  {new Date(p.start_ts).toLocaleDateString([], { month: "2-digit", day: "2-digit" })}{" "}
                  {toHHMM(p.start_ts)} - {toHHMM(p.end_ts)}
                  <span style={{ color: "var(--text-dim)", marginLeft: 8 }}>
                    {formatDuration(Math.round((p.end_ts - p.start_ts) / 1000))}
                  </span>
                </span>
                <span style={{ display: "flex", gap: "8px" }}>
                  <button
                    type="button"
                    className="brutalist-btn"
                    onClick={() => openNewEntry(p)}
                    style={{ padding: "4px 10px", fontSize: "0.8rem", background: "var(--green-main)", color: "var(--color-black)" }}
                  >
                    {t.backfill || "补录"}
                  </button>
                  <button
                    type="button"
                    onClick={() => removePendingAway(p.start_ts)}
                    title={t.ignore || "忽略"}
                    aria-label={t.ignore || "忽略"}
                    style={{
                      width: 28,
                      height: 28,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: "transparent",
                      border: "1px solid var(--gray-3)",
                      color: "var(--text-dim)",
                      cursor: "pointer",
                    }}
                  >
                    <X size={14} />
                  </button>
                </span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Activity List */}
      <div style={{ background: "transparent" }}>
        {activities.length === 0 ? (
          <div
            style={{
              padding: "40px",
              textAlign: "center",
              color: "var(--text-dim)",
              fontSize: "0.9rem",
              background: "var(--bg-secondary)",
              border: "1px solid var(--gray-3)",
            }}
          >
            {t.noOfflineActivities || "No activities recorded"}
          </div>
        ) : (
          <AnimatePresence initial={false}>
          {activities.map((item, idx) => (
            <motion.div
              key={item.id ?? `${item.start_ts}-${item.tag_id}`}
              layout="position"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ duration: MOTION_DURATION_STANDARD, ease: MOTION_EASE }}
              style={{
                padding: "12px 0",
                border: "1px solid var(--gray-3)",
                marginTop: idx === 0 ? 0 : "-1px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: "var(--bg-secondary)",
              }}
            >
              {/* Left: Info */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "16px",
                  paddingLeft: "16px",
                }}
              >
                {/* Icon/Avatar - Square, No Radius */}
                <div
                  style={{
                    width: "42px",
                    height: "42px",
                    background: item.color || "var(--bg-tertiary)",
                    borderRadius: "0px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "1.4rem",
                  }}
                >
                  {item.emoji || "⚡"}
                </div>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "2px",
                  }}
                >
                  <div
                    style={{
                      fontWeight: 800,
                      fontSize: "1.1rem",
                      color: "var(--text-main)",
                      lineHeight: 1.1,
                    }}
                  >
                    {item.label}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "0.8rem",
                      color: "var(--text-dim)",
                      fontFamily: "monospace",
                    }}
                  >
                    <Clock size={12} />
                    {formatDayTime(item.start_ts)} - {formatDayTime(item.end_ts)}
                  </div>
                </div>
              </div>

              {/* Right: Stats & Action */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  paddingRight: "16px",
                }}
              >
                {/* Duration */}
                <span
                  style={{
                    fontWeight: 700,
                    fontSize: "0.9rem",
                    color: "var(--text-main)",
                    marginRight: "8px",
                  }}
                >
                  {formatDuration(item.duration || item.duration_secs)}
                  {item.crosses_day && item.clipped_duration != null && (
                    <span
                      style={{ fontWeight: 600, color: "var(--text-dim)", marginLeft: 6, fontSize: "0.8rem" }}
                      title={t.clippedDurationHint || "跨天记录：当天统计只计入落在这一天的部分"}
                    >
                      ({t.thisDayShort || "当天"} {formatDuration(item.clipped_duration)})
                    </span>
                  )}
                </span>

                {/* Delete Button (Red Square) */}
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  aria-label={t.delete || "删除"}
                  style={{
                    width: "32px",
                    height: "32px",
                    background: "var(--red-main)",
                    borderRadius: "0px",
                    border: "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                  title={t.delete || "删除"}
                >
                  <Trash2 size={16} color="var(--text-on-accent)" />
                </button>

                {/* Edit Button (Gray Square) */}
                <button
                  type="button"
                  onClick={() => handleEditClick(item)}
                  aria-label={t.edit || "编辑"}
                  style={{
                    width: "32px",
                    height: "32px",
                    background: "var(--blue-main)",
                    borderRadius: "0px",
                    border: "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                  title={t.edit || "编辑"}
                >
                  <Edit2 size={16} color="var(--text-on-accent)" />
                </button>
              </div>
            </motion.div>
          ))}
          </AnimatePresence>
        )}
      </div>

      {/* Edit Modal */}
      <Modal isOpen={!!editingItem} onClose={() => setEditingItem(null)}>
        <div style={{ padding: "24px", minWidth: "350px" }}>
          <h3
            style={{
              marginBottom: "20px",
              fontSize: "1.2rem",
              fontWeight: 700,
            }}
          >
            {editingItem?.isNew
              ? t.addOfflineActivity || "补录活动"
              : t.editActivity || "Edit Activity"}
          </h3>

          <div style={{ marginBottom: "16px" }}>
            <label
              style={{ display: "block", marginBottom: "8px", fontWeight: 600 }}
            >
              {t.selectTag || "Tag"}
            </label>
            <select
              value={editForm.tagId}
              onChange={(e) => {
                setEditError("");
                setEditForm({ ...editForm, tagId: e.target.value });
              }}
              style={{
                width: "100%",
                padding: "8px",
                border: "2px solid var(--gray-3)",
                fontWeight: 600,
                borderRadius: 0,
                background: "var(--bg-primary)",
                color: "var(--text-main)",
              }}
            >
              <option value="" disabled>
                {t.selectTag || "Select Tag"}
              </option>
              {tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tag.emoji} {tag.label}
                </option>
              ))}
            </select>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "16px",
              marginBottom: "24px",
            }}
          >
            <div>
              <label
                style={{
                  display: "block",
                  marginBottom: "8px",
                  fontWeight: 600,
                }}
              >
                {t.start || "Start"}
              </label>
              <input
                type="time"
                value={editForm.startTime}
                onChange={(e) => {
                  setEditError("");
                  setEditForm({ ...editForm, startTime: e.target.value });
                }}
                style={{
                  width: "100%",
                  padding: "8px",
                  border: "2px solid var(--gray-3)",
                  fontWeight: 600,
                  borderRadius: 0,
                  background: "var(--bg-primary)",
                  color: "var(--text-main)",
                }}
              />
            </div>
            <div>
              <label
                style={{
                  display: "block",
                  marginBottom: "8px",
                  fontWeight: 600,
                }}
              >
                {t.end || "End"}
              </label>
              <input
                type="time"
                value={editForm.endTime}
                onChange={(e) => {
                  setEditError("");
                  setEditForm({ ...editForm, endTime: e.target.value });
                }}
                style={{
                  width: "100%",
                  padding: "8px",
                  border: "2px solid var(--gray-3)",
                  fontWeight: 600,
                  borderRadius: 0,
                  background: "var(--bg-primary)",
                  color: "var(--text-main)",
                }}
              />
            </div>
          </div>

          {!editError && formRange?.nextDay && (
            <div
              style={{
                marginTop: "-12px",
                marginBottom: "16px",
                fontSize: "0.8rem",
                fontWeight: 600,
                color: "var(--text-dim)",
              }}
            >
              {t.endsNextDayHint || "结束时间早于开始时间，将记为次日结束"}
            </div>
          )}

          {editError && (
            <div
              role="alert"
              style={{
                marginBottom: "16px",
                padding: "8px 12px",
                border: "1px solid var(--red-main)",
                background: "var(--red-muted)",
                color: "var(--text-main)",
                fontSize: "0.85rem",
                fontWeight: 600,
              }}
            >
              {editError}
            </div>
          )}

          <div
            style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}
          >
            <button
              type="button"
              className="brutalist-btn"
              style={{ background: "var(--bg-tertiary)", color: "var(--text-main)" }}
              onClick={() => setEditingItem(null)}
            >
              {t.cancel || "Cancel"}
            </button>
            <button
              type="button"
              className="brutalist-btn"
              style={{ background: UIcolor.语义色.主色 }}
              onClick={handleSaveEdit}
              disabled={isSavingEdit}
            >
              <Save size={16} style={{ marginRight: "6px" }} />
              {t.save || "Save"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Offline Category Color Picker Modal */}
      <Modal isOpen={showColorPicker} onClose={() => setShowColorPicker(false)}>
        <div style={{ padding: "24px", minWidth: "300px" }}>
          <h3
            style={{
              marginBottom: "20px",
              fontSize: "1.2rem",
              fontWeight: 700,
            }}
          >
            {t.categoryColor || "Category Color"}
          </h3>
          <p
            style={{
              marginBottom: "16px",
              color: "var(--text-dim)",
              fontSize: "0.9rem",
            }}
          >
            {t.categoryColorsDesc ||
              "Select the display color for generic Offline Activities."}
          </p>
          <div
            style={{
              display: "flex",
              gap: "12px",
              flexWrap: "wrap",
              justifyContent: "center",
            }}
          >
            {PRESET_COLORS.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => handleUpdateCategoryColor(c)}
                aria-label={c}
                aria-pressed={offlineCategoryColor === c}
                title={c}
                style={{
                  padding: 0,
                  width: "32px",
                  height: "32px",
                  borderRadius: "50%",
                  background: c,
                  border:
                    offlineCategoryColor === c
                      ? "2px solid var(--border-color)"
                      : "1px solid var(--border-soft)",
                  cursor: "pointer",
                  transform:
                    offlineCategoryColor === c ? "scale(1.1)" : "scale(1)",
                  transition: "transform 0.15s ease",
                }}
              />
            ))}
          </div>
        </div>
      </Modal>

      {/* Tag Manager Modal */}
      <Modal
        isOpen={showTagManager}
        onClose={closeTagManager}
        showCloseIcon={false}
      >
        <OfflineTagManager t={t} onClose={closeTagManager} />
      </Modal>
    </div>
  );
};

export default OfflineActivityTab;
