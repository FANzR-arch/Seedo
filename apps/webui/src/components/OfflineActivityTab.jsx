/*
[INPUT]  ：t, selectedDate
[OUTPUT] ：Offline Activity List & Management
[POS]    ：New Tab in App
[DECISION]：Separate tab for clear distinction from computer usage.
*/
import React, { useState, useEffect, useCallback } from "react";
import { Tag, Trash2, Edit2, Clock, Plus, Save, Palette } from "lucide-react";
import { UIcolor } from "../UIcolor";
import { tauriAPI } from "../tauriAPI";
import OfflineTagManager from "./OfflineTagManager";
import Modal from "./ui/Modal";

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

const OfflineActivityTab = ({ t, selectedDate, lang }) => {
  const [activities, setActivities] = useState([]);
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
  const [offlineCategoryColor, setOfflineCategoryColor] = useState("#fff");

  const loadData = useCallback(async () => {
    if (!selectedDate) return;
    const offset = selectedDate.getTimezoneOffset() * 60000;
    const dateStr = new Date(selectedDate.getTime() - offset)
      .toISOString()
      .split("T")[0];

    const [acts, allTags, cats] = await Promise.all([
      tauriAPI.getOfflineActivities(dateStr),
      tauriAPI.getOfflineTags(),
      tauriAPI.getCategories(),
    ]);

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
    if (confirm(t.confirmDeleteActivity || "Delete this activity?")) {
      await tauriAPI.deleteOfflineActivity(id);
      loadData();
    }
  };

  const handleEditClick = (item) => {
    const toTime = (ts) =>
      new Date(ts).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    const matchedTag = tags.find((tag) => tag.label === item.label);

    setEditingItem(item);
    setEditForm({
      tagId: matchedTag ? matchedTag.id : "",
      startTime: toTime(item.start_ts),
      endTime: toTime(item.end_ts),
    });
  };

  const handleSaveEdit = async () => {
    if (!editingItem || !editForm.tagId) return;

    const baseDate = new Date(editingItem.start_ts);
    const [sh, sm] = editForm.startTime.split(":").map(Number);
    const [eh, em] = editForm.endTime.split(":").map(Number);

    const newStart = new Date(baseDate);
    newStart.setHours(sh, sm, 0, 0);

    const newEnd = new Date(baseDate);
    newEnd.setHours(eh, em, 0, 0);

    const durationSecs = (newEnd.getTime() - newStart.getTime()) / 1000;
    if (durationSecs <= 0) {
      alert("End time must be after start time");
      return;
    }

    await tauriAPI.updateOfflineActivity(
      editingItem.id,
      editForm.tagId,
      newStart.getTime(),
      durationSecs,
    );
    setEditingItem(null);
    loadData();
  };

  const handleUpdateCategoryColor = async (newColor) => {
    const cats = await tauriAPI.getCategories();
    const newCats = cats.map((c) => {
      if (["Offline", "offline"].includes(c.id)) {
        return { ...c, color: newColor };
      }
      return c;
    });
    await tauriAPI.saveCategories(newCats);
    setOfflineCategoryColor(newColor);
    setShowColorPicker(false);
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
          {/* Category Colors Button */}
          <button
            className="brutalist-btn"
            onClick={() => setShowColorPicker(true)}
            style={{
              background: "var(--bg-secondary)",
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
                border: "1px solid black",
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
              padding: "6px 12px",
              fontSize: "0.85rem",
            }}
          >
            <Tag size={14} style={{ marginRight: "6px" }} />
            {t.manageTags || "管理标签"}
          </button>
        </div>
      </div>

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
          activities.map((item, idx) => (
            <div
              key={idx}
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
                    background: item.color || "#f0f0f0",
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
                    {formatTime(item.start_ts)} - {formatTime(item.end_ts)}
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
                </span>

                {/* Delete Button (Red Square) */}
                <button
                  onClick={() => handleDelete(item.id)}
                  style={{
                    width: "32px",
                    height: "32px",
                    background: "#EF4444",
                    borderRadius: "0px",
                    border: "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                  title="Delete"
                >
                  <Trash2 size={16} color="white" />
                </button>

                {/* Edit Button (Gray Square) */}
                <button
                  onClick={() => handleEditClick(item)}
                  style={{
                    width: "32px",
                    height: "32px",
                    background: "#9CA3AF",
                    borderRadius: "0px",
                    border: "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                  title="Edit"
                >
                  <Edit2 size={16} color="white" />
                </button>
              </div>
            </div>
          ))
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
            {t.editActivity || "Edit Activity"}
          </h3>

          <div style={{ marginBottom: "16px" }}>
            <label
              style={{ display: "block", marginBottom: "8px", fontWeight: 600 }}
            >
              {t.selectTag || "Tag"}
            </label>
            <select
              value={editForm.tagId}
              onChange={(e) =>
                setEditForm({ ...editForm, tagId: e.target.value })
              }
              style={{
                width: "100%",
                padding: "8px",
                border: "2px solid var(--gray-3)",
                fontWeight: 600,
                borderRadius: 0,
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
                onChange={(e) =>
                  setEditForm({ ...editForm, startTime: e.target.value })
                }
                style={{
                  width: "100%",
                  padding: "8px",
                  border: "2px solid var(--gray-3)",
                  fontWeight: 600,
                  borderRadius: 0,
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
                onChange={(e) =>
                  setEditForm({ ...editForm, endTime: e.target.value })
                }
                style={{
                  width: "100%",
                  padding: "8px",
                  border: "2px solid var(--gray-3)",
                  fontWeight: 600,
                  borderRadius: 0,
                }}
              />
            </div>
          </div>

          <div
            style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}
          >
            <button
              className="brutalist-btn"
              style={{ background: "var(--gray-3)" }}
              onClick={() => setEditingItem(null)}
            >
              {t.cancel || "Cancel"}
            </button>
            <button
              className="brutalist-btn"
              style={{ background: UIcolor.语义色.主色 }}
              onClick={handleSaveEdit}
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
              <div
                key={c}
                onClick={() => handleUpdateCategoryColor(c)}
                style={{
                  width: "32px",
                  height: "32px",
                  borderRadius: "50%",
                  background: c,
                  border:
                    offlineCategoryColor === c
                      ? "2px solid black"
                      : "1px solid #ddd",
                  cursor: "pointer",
                  transform:
                    offlineCategoryColor === c ? "scale(1.1)" : "scale(1)",
                }}
              />
            ))}
          </div>
        </div>
      </Modal>

      {/* Tag Manager Modal */}
      <Modal
        isOpen={showTagManager}
        onClose={() => setShowTagManager(false)}
        showCloseIcon={false}
      >
        <OfflineTagManager t={t} onClose={() => setShowTagManager(false)} />
      </Modal>
    </div>
  );
};

export default OfflineActivityTab;
