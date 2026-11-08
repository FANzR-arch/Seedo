/*
[INPUT]  ：t, onClose
[OUTPUT] ：Offline Tag Management UI (Refined Design)
[POS]    ：Modal Content
[DECISION]：Square aesthetic, streamlined inputs with Emoji Picker.
            Clicking a tag enters edit mode which updates the tag in place
            (update_offline_tag) so existing entries keep their tag id.
*/
import React, { useState, useEffect, useRef } from "react";
import { Plus, X, ChevronDown, Check, Save } from "lucide-react";
import { tauriAPI } from "../tauriAPI";
import EmojiPicker, { Theme as EmojiTheme } from "emoji-picker-react";
import { toast, confirmDialog } from "../utils/toast";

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

const EMPTY_TAG = { id: null, label: "", emoji: "⚡", color: "#a7f3d0" };

const isDarkTheme = () =>
  typeof document !== "undefined" &&
  document.documentElement.getAttribute("data-theme") === "dark";

const OfflineTagManager = ({ t, onClose }) => {
  const [tags, setTags] = useState([]);
  const [newTag, setNewTag] = useState(EMPTY_TAG);
  const [isSaving, setIsSaving] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const emojiPickerRef = useRef(null);

  useEffect(() => {
    loadTags();

    // Click outside to close emoji picker
    const handleClickOutside = (event) => {
      if (
        emojiPickerRef.current &&
        !emojiPickerRef.current.contains(event.target)
      ) {
        setShowEmojiPicker(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const loadTags = async () => {
    const data = await tauriAPI.getOfflineTags();
    setTags(data || []);
  };

  const trimmedLabel = newTag.label.trim();
  const isEditing = Boolean(newTag.id);
  const canSave = Boolean(trimmedLabel && newTag.emoji) && !isSaving;

  const handleSave = async () => {
    if (!canSave) return;
    const duplicate = tags.find(
      (tag) =>
        tag.id !== newTag.id &&
        tag.label.trim().toLowerCase() === trimmedLabel.toLowerCase(),
    );
    if (duplicate) {
      toast.error(t.tagNameExists || "已存在同名标签");
      return;
    }

    setIsSaving(true);
    try {
      const ok = isEditing
        ? await tauriAPI.updateOfflineTag(
            newTag.id,
            trimmedLabel,
            newTag.emoji,
            newTag.color,
          )
        : await tauriAPI.addOfflineTag(trimmedLabel, newTag.emoji, newTag.color);
      if (!ok) {
        toast.error(t.saveFailed || "保存失败，请重试");
        return;
      }
      await loadTags();
      setNewTag(EMPTY_TAG);
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditClick = (tag) => {
    setNewTag({
      id: tag.id,
      label: tag.label || "",
      emoji: tag.emoji || "⚡",
      color: tag.color || PRESET_COLORS[0],
    });
  };

  const handleDeleteClick = async (tag) => {
    if (tag.is_builtin) return;
    const ok = await confirmDialog({
      title: t.deleteConfirmTitle || "确认删除",
      message:
        t.confirmDeleteTagDesc ||
        `删除标签「${tag.label}」后，已使用该标签的离座记录将不再显示其名称和颜色。`,
      confirmText: t.confirmDelete || "删除",
      cancelText: t.cancel || "取消",
      danger: true,
    });
    if (!ok) return;
    const deleted = await tauriAPI.deleteOfflineTag(tag.id);
    if (deleted === false) {
      toast.error(t.deleteFailed || "删除失败，请重试");
      return;
    }
    await loadTags();
    if (newTag.id === tag.id) setNewTag(EMPTY_TAG);
  };

  const inputBorder = "1px solid var(--border-color)";

  return (
    <div style={{ padding: "0px", color: "var(--text-main)" }}>
      {/* Header with Title and Close */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "20px",
        }}
      >
        <h4 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 800 }}>
          {t.manageTags || "管理标签"}
        </h4>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close || "关闭"}
          title={t.close || "关闭"}
          style={{
            background: "transparent",
            border: "none",
            cursor: "pointer",
            padding: 4,
            color: "var(--text-main)",
            display: "flex",
          }}
        >
          <X size={24} />
        </button>
      </div>

      {/* Editor Box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
        style={{
          padding: "20px",
          marginBottom: "24px",
          background: "var(--bg-primary)",
          border: inputBorder,
          borderRadius: "0px",
          boxShadow: "2px 2px 0px var(--shadow-color)",
        }}
      >
        {/* Input Row */}
        <div
          style={{
            display: "flex",
            gap: "0px",
            alignItems: "stretch",
            height: "44px",
            marginBottom: "16px",
          }}
        >
          {/* Emoji Trigger */}
          <div
            ref={emojiPickerRef}
            style={{ position: "relative", flex: "0 0 70px" }}
          >
            <button
              type="button"
              onClick={() => setShowEmojiPicker((v) => !v)}
              aria-label={t.chooseEmoji || "选择表情"}
              aria-expanded={showEmojiPicker}
              style={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "4px",
                border: inputBorder,
                borderRight: "none",
                cursor: "pointer",
                background: "var(--bg-tertiary)",
                color: "var(--text-main)",
              }}
            >
              <span style={{ fontSize: "1.2rem" }}>{newTag.emoji}</span>
              <ChevronDown size={14} color="var(--text-dim)" />
            </button>

            {showEmojiPicker && (
              <div
                style={{
                  position: "absolute",
                  top: "100%",
                  left: 0,
                  zIndex: 999,
                }}
              >
                <EmojiPicker
                  theme={isDarkTheme() ? EmojiTheme.DARK : EmojiTheme.LIGHT}
                  onEmojiClick={(e) => {
                    setNewTag((prev) => ({ ...prev, emoji: e.emoji }));
                    setShowEmojiPicker(false);
                  }}
                  width={300}
                  height={400}
                />
              </div>
            )}
          </div>

          {/* Label Input */}
          <div style={{ flex: 1 }}>
            <input
              type="text"
              placeholder={t.offlineTagNamePlaceholder || t.newTagPlaceholder || "标签名称"}
              aria-label={t.offlineTagNamePlaceholder || "标签名称"}
              value={newTag.label}
              maxLength={20}
              onChange={(e) => setNewTag({ ...newTag, label: e.target.value })}
              style={{
                width: "100%",
                height: "100%",
                padding: "8px 12px",
                border: inputBorder,
                borderRight: "none",
                borderRadius: "0px",
                fontSize: "1rem",
                fontWeight: 400,
                color: "var(--text-main)",
                background: "var(--bg-secondary)",
              }}
            />
          </div>

          {/* Add/Save Button */}
          <button
            type="submit"
            disabled={!canSave}
            style={{
              padding: "0 20px",
              background: "var(--color-mint)",
              color: "var(--text-on-accent)",
              border: inputBorder,
              borderRadius: "0px",
              cursor: canSave ? "pointer" : "not-allowed",
              opacity: canSave ? 1 : 0.55,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 700,
              fontSize: "0.9rem",
              transition: "opacity 0.15s ease",
            }}
          >
            {isEditing ? (
              <Save size={16} style={{ marginRight: "6px" }} />
            ) : (
              <Plus size={18} style={{ marginRight: "6px" }} />
            )}
            {isEditing ? t.update || "更新" : t.add || "添加"}
          </button>
          {isEditing && (
            <button
              type="button"
              onClick={() => setNewTag(EMPTY_TAG)}
              aria-label={t.cancel || "取消"}
              title={t.cancel || "取消"}
              style={{
                padding: "0 12px",
                background: "var(--bg-tertiary)",
                color: "var(--text-main)",
                border: inputBorder,
                borderLeft: "none",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Color Swatches */}
        <div
          role="radiogroup"
          aria-label={t.color || "颜色"}
          style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}
        >
          {PRESET_COLORS.map((c) => (
            <button
              type="button"
              role="radio"
              aria-checked={newTag.color === c}
              aria-label={c}
              key={c}
              onClick={() => setNewTag({ ...newTag, color: c })}
              style={{
                width: "28px",
                height: "28px",
                padding: 0,
                borderRadius: "50%",
                background: c,
                border:
                  newTag.color === c
                    ? "2px solid var(--border-color)"
                    : "1px solid transparent",
                cursor: "pointer",
                transform: newTag.color === c ? "scale(1.1)" : "scale(1)",
                transition: "transform 0.1s ease, border-color 0.1s ease",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {newTag.color === c && <Check size={14} color="rgba(0,0,0,0.5)" />}
            </button>
          ))}
        </div>
      </form>

      {/* Tag List - Click to Edit */}
      <div
        style={{
          maxHeight: "400px",
          overflowY: "auto",
          display: "flex",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        {tags.map((tag) => {
          const selected = newTag.id === tag.id;
          return (
            <div
              key={tag.id}
              style={{
                display: "flex",
                alignItems: "stretch",
                background: tag.color,
                color: "var(--text-on-accent)",
                border: "1px solid var(--border-color)",
                outline: selected ? "2px solid var(--border-color)" : "none",
                outlineOffset: 2,
                fontWeight: 700,
                fontSize: "0.95rem",
                opacity: tag.is_builtin ? 0.9 : 1,
              }}
            >
              <button
                type="button"
                onClick={() => handleEditClick(tag)}
                title={t.edit || "编辑"}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "8px 16px",
                  paddingRight: tag.is_builtin ? 16 : 6,
                  background: "transparent",
                  border: "none",
                  color: "inherit",
                  font: "inherit",
                  cursor: "pointer",
                }}
              >
                <span style={{ fontSize: "1.2rem" }}>{tag.emoji}</span>
                <span>{tag.label}</span>
              </button>
              {!tag.is_builtin && (
                <button
                  type="button"
                  onClick={() => handleDeleteClick(tag)}
                  aria-label={`${t.delete || "删除"} ${tag.label}`}
                  title={t.delete || "删除"}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    padding: "0 10px 0 4px",
                    background: "transparent",
                    border: "none",
                    color: "inherit",
                    cursor: "pointer",
                  }}
                >
                  <X size={14} style={{ opacity: 0.6 }} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default OfflineTagManager;
