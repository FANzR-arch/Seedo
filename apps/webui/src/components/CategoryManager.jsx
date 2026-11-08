/*
[INPUT]  ：t (翻译字典), onUpdate (父组件回调函数)
[OUTPUT] ：分类管理界面，支持分类的增删改操作
[POS]    ：设置页面的子组件，与主进程通信保存分类并同步归属 rules
[DECISION]：集成 emoji-picker-react 以提供更全面的图标选择，并修复了弹出层导致的布局变形问题。
*/
import React, { useState, useEffect } from "react";
import {
  Plus,
  Trash2,
  List,
  Zap,
  X,
  Search,
  Image as ImageIcon,
  Smile,
  Upload,
} from "lucide-react";
import EmojiPicker, { Theme as EmojiTheme } from "emoji-picker-react";
import { UIcolor } from "../UIcolor";
import Modal from "./ui/Modal";
import { tauriAPI } from "../tauriAPI";
import { toast, confirmDialog } from "../utils/toast";

// Built-in categories that are managed by the app and hidden from the grid
const RESERVED_IDS = ["offline", "unclassified"];
const isReservedId = (id) =>
  RESERVED_IDS.includes(String(id || "").toLowerCase());

const parseCriteria = (rule) => {
  try {
    return JSON.parse(rule.match_criteria) || {};
  } catch (e) {
    return { keyword: rule.match_criteria };
  }
};

// Only keyword/process rules are edited through the keywords textarea.
// Domain / URL rules (e.g. from an imported bundle) are left untouched.
const getEditableKeyword = (rule) => {
  const c = parseCriteria(rule);
  if (typeof c.keyword === "string" && c.keyword.trim()) return c.keyword.trim();
  if (typeof c.process_name === "string" && c.process_name.trim())
    return c.process_name.trim();
  return null;
};

const isDarkTheme = () =>
  typeof document !== "undefined" &&
  document.documentElement.getAttribute("data-theme") === "dark";

const COLORS = [
  "#4ECDC4", // Seedo Green
  "#CC7A73", // Seedo Red
  "#8E9CB0", // Seedo Blue
  "#D9C688", // Seedo Gold
  "#B5AEC4", // Seedo Purple
  "#D1E3ED", // Muted Sky
  "#D1EDE1", // Soft Mint
  "#EDD1D1", // Dusty Rose
  "#F2E7C3", // Pale Gold
  "#E1D1ED", // Lavender
  "#E8D5C4", // Soft Clay
  "#FFFFFF", // Pure White
];

const CategoryManager = ({ t, onUpdate }) => {
  const [categories, setCategories] = useState([]);
  const [allRules, setAllRules] = useState([]);
  const [isEditing, setIsEditing] = useState(null); // ID of category being edited
  const [newCategory, setNewCategory] = useState({
    name: "",
    color: UIcolor.基础色.绿.主,
    iconImage: null,
    description: "",
    iconType: "emoji", // 'image', 'emoji'
    iconValue: "📦",
    keywords: "", // Comma separated string for rules
  });
  const [showAdd, setShowAdd] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const [catData, ruleData] = await Promise.all([
      tauriAPI.getCategories(),
      tauriAPI.getAttributionRules(),
    ]);
    setCategories(catData || []);
    setAllRules(ruleData || []);
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file && file.size > 512 * 1024) {
      toast.error(t.imageTooLarge || "图片过大，请选择 512KB 以内的图片");
      return;
    }
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setNewCategory((prev) => ({
          ...prev,
          iconImage: reader.result,
          iconType: "image",
        }));
        setShowEmojiPicker(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const resetForm = () => {
    setNewCategory({
      name: "",
      color: UIcolor.基础色.绿.主,
      iconImage: null,
      description: "",
      iconType: "emoji",
      iconValue: "📦",
      keywords: "",
    });
    setIsEditing(null);
    setShowAdd(false);
    setShowEmojiPicker(false);
    setFormError("");
  };

  const openEditModal = (cat) => {
    // Extract keywords from current rules for this category
    const catRules = allRules.filter((r) => r.category === cat.id);
    const keywords = catRules
      .map(getEditableKeyword)
      .filter((k) => k)
      .join(", ");

    // Backend persists the image data URL in `icon`
    const iconImage =
      cat.iconImage || (cat.iconType === "image" ? cat.icon : null) || null;

    setFormError("");
    setIsEditing(cat.id);
    setNewCategory({
      name: cat.name,
      color: cat.color,
      iconImage,
      description: cat.description || "",
      iconType: cat.iconType || (iconImage ? "image" : "emoji"),
      iconValue: cat.iconValue || "📦",
      keywords: keywords,
    });
    setShowAdd(true);
  };

  const saveCategory = async () => {
    if (isSaving) return;
    const name = newCategory.name.trim();
    if (!name) {
      setFormError(t.categoryNameRequired || "请输入分类名称");
      return;
    }

    let id = isEditing;
    if (!id) {
      // Generate simple ID for new category
      id = name.toLowerCase().replace(/\s+/g, "_");
      if (isReservedId(id)) {
        setFormError(t.categoryNameReserved || "该名称为系统保留分类，请换一个名称");
        return;
      }
    }

    const duplicate = categories.some(
      (c) =>
        c.id !== isEditing &&
        (String(c.id).toLowerCase() === String(id).toLowerCase() ||
          String(c.name || "").trim().toLowerCase() === name.toLowerCase()),
    );
    if (duplicate) {
      setFormError(t.categoryExists || "已存在同名分类");
      return;
    }

    const payload = {
      ...newCategory,
      name,
      description: newCategory.description.trim(),
      id,
      icon:
        newCategory.iconType === "image" && newCategory.iconImage
          ? newCategory.iconImage
          : "",
    };

    setIsSaving(true);
    try {
      // 1. Save Primary Category Data
      const newList = isEditing
        ? categories.map((c) => (c.id === id ? { ...c, ...payload } : c))
        : [...categories, payload];
      const saved = await tauriAPI.saveCategories(newList);
      if (saved === false) {
        setFormError(t.saveFailed || "保存失败，请重试");
        return;
      }

      // 2. Sync Keywords with Attribution Rules (keyword/process rules only)
      const newKeywords = Array.from(
        new Set(
          newCategory.keywords
            .split(/[,，\n]/)
            .map((k) => k.trim())
            .filter((k) => k),
        ),
      );
      const editableRules = allRules
        .filter((r) => r.category === id)
        .map((r) => ({ rule: r, kw: getEditableKeyword(r) }))
        .filter((x) => x.kw !== null);

      // Every rule write is checked: a partial failure must not be reported
      // as "saved", and the form stays open so the user can retry.
      const failedKeywords = [];
      for (const { rule, kw } of editableRules) {
        if (!newKeywords.includes(kw)) {
          const ok = await tauriAPI.deleteRule(rule.id);
          if (!ok) failedKeywords.push(kw);
        }
      }

      for (const kw of newKeywords) {
        if (!editableRules.some((x) => x.kw === kw)) {
          const created = await tauriAPI.createRule(
            `${name} - ${kw}`,
            id,
            0,
            JSON.stringify({ keyword: kw }),
          );
          if (!created) failedKeywords.push(kw);
        }
      }

      await loadData();
      if (onUpdate) onUpdate();
      if (failedKeywords.length > 0) {
        // Category itself is stored; switch the form into edit mode so a
        // retry updates it instead of creating a duplicate.
        setIsEditing(id);
        const msg = `${t.keywordSaveFailed || "分类已保存，但以下关键词保存失败，请重试："}${failedKeywords.join(", ")}`;
        setFormError(msg);
        toast.error(msg);
        return;
      }
      resetForm();
      toast.success(t.saved || "已保存");
    } catch (err) {
      console.error("Save category error:", err);
      setFormError(t.saveFailed || "保存失败，请重试");
    } finally {
      setIsSaving(false);
    }
  };

  const deleteCategory = async (cat) => {
    const ok = await confirmDialog({
      title: t.deleteConfirmTitle || "确认删除",
      message:
        t.deleteConfirmDesc || `确定要删除分类「${cat.name}」吗？相关的归类规则也会一并删除。`,
      confirmText: t.confirmDelete || "删除",
      cancelText: t.cancel || "取消",
      danger: true,
    });
    if (!ok) return;
    try {
      // Backend removes category_rules / task_rules of this category itself
      const success = await tauriAPI.deleteCategory(cat.id);
      if (success) {
        await loadData();
        if (onUpdate) onUpdate();
      } else {
        toast.error(t.deleteCategoryFailed || "删除分类失败");
      }
    } catch (err) {
      console.error("Delete category logic error:", err);
      toast.error(t.deleteCategoryFailed || "删除分类失败");
    }
  };

  /* Removed getUnified function as we revert to native rendering */

  const renderIcon = (cat, size = "1.2rem") => {
    const imageSrc =
      cat.iconImage || (cat.iconType === "image" ? cat.icon : null);
    if (cat.iconType === "image" && imageSrc) {
      return (
        <img
          src={imageSrc}
          alt=""
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      );
    }

    return (
      <span style={{ fontSize: size, lineHeight: 1 }}>
        {cat.iconValue || "📦"}
      </span>
    );
  };

  return (
    <div style={{ padding: "32px" }}>
      {/* Category Cards List - Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
          gap: "24px",
        }}
      >
        {categories.map((cat) => {
          if (isReservedId(cat.id)) return null;
          return (
            <div
              key={cat.id}
              className="brutalist-card"
              role="button"
              tabIndex={0}
              aria-label={`${t.editCategory || "编辑分类"}: ${cat.name}`}
              onClick={() => openEditModal(cat)}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openEditModal(cat);
                }
              }}
              style={{
                padding: "20px",
                display: "flex",
                alignItems: "center",
                gap: "16px",
                cursor: "pointer",
                background: "var(--bg-secondary)",
                position: "relative",
                minHeight: "80px",
              }}
            >
              {/* 1. Color Block */}
              <div
                style={{
                  width: 16,
                  height: 16,
                  background: cat.color,
                  border: "2px solid var(--border-color)",
                  flexShrink: 0,
                }}
              ></div>

              {/* 2. Icon */}
              <div
                style={{
                  width: 40,
                  height: 40,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "var(--bg-tertiary)",
                  border: "1px solid var(--border-color)",
                  flexShrink: 0,
                  overflow: "hidden",
                }}
              >
                {renderIcon(cat, "1.4rem")}
              </div>

              {/* 3. Name */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  className="text-ellipsis"
                  style={{ fontWeight: 800, fontSize: "1.1rem" }}
                >
                  {cat.name}
                </div>
                {cat.description && (
                  <div
                    className="text-ellipsis"
                    style={{
                      fontSize: "0.75rem",
                      opacity: 0.6,
                      fontWeight: 600,
                    }}
                  >
                    {cat.description}
                  </div>
                )}
              </div>

              {/* 4. Delete Action */}
              {!isReservedId(cat.id) && (
                <button
                  type="button"
                  aria-label={`${t.delete || "删除"} ${cat.name}`}
                  title={t.delete || "删除"}
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteCategory(cat);
                  }}
                  onKeyDown={(e) => e.stopPropagation()}
                  style={{
                    width: 32,
                    height: 32,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: "var(--bg-secondary)",
                    border: "1px solid var(--border-color)",
                    cursor: "pointer",
                    color: "var(--color-pink)",
                    flexShrink: 0,
                  }}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          );
        })}

        {/* New Category Card Button */}
        <button
          type="button"
          className="brutalist-card"
          onClick={() => {
            resetForm();
            setShowAdd(true);
          }}
          style={{
            color: "var(--text-main)",
            font: "inherit",
            padding: "20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "12px",
            cursor: "pointer",
            background: "var(--bg-secondary)",
            border: "2px dashed var(--border-color)",
            boxShadow: "none",
            minHeight: "80px",
          }}
        >
          <Plus size={24} />
          <span style={{ fontWeight: 800 }}>{t.addCategory || "新建分类"}</span>
        </button>
      </div>

      {categories.length === 0 && (
        <div
          style={{
            textAlign: "center",
            padding: "60px",
            borderRadius: "12px",
            border: "2px dashed var(--border-soft)",
            opacity: 0.5,
            marginTop: "20px",
          }}
        >
          {t.noData || "No Categories Found"}
        </div>
      )}

      {/* Redesigned Edit/Add Category Modal */}
      <Modal
        isOpen={showAdd}
        onClose={resetForm}
        showCloseIcon={false}
        closeLabel={t.close || "关闭"}
        style={{
          width: "550px",
          padding: "30px",
          background: newCategory.color,
          // The card uses the (light) category colour in both themes,
          // so keep text dark for contrast.
          color: "var(--text-on-accent)",
          transition: "background-color 0.4s cubic-bezier(0.4, 0, 0.2, 1)",
          overflow: "visible",
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveCategory();
          }}
          style={{ display: "flex", flexDirection: "column", gap: "24px" }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 16,
            }}
          >
            <h3 style={{ margin: 0, fontWeight: 800, fontSize: "1.5rem" }}>
              {isEditing
                ? t.editCategory || "编辑分类"
                : t.newCategory || "添加分类"}
            </h3>
            <button
              type="button"
              onClick={resetForm}
              aria-label={t.close || "关闭"}
              title={t.close || "关闭"}
              style={{
                background: "transparent",
                border: "none",
                cursor: "pointer",
                padding: 4,
                color: "inherit",
                display: "flex",
              }}
            >
              <X size={24} />
            </button>
          </div>
          {/* Name Input */}
          <input
            type="text"
            placeholder={t.categoryName || "分类名称"}
            aria-label={t.categoryName || "分类名称"}
            value={newCategory.name}
            maxLength={30}
            onChange={(e) => {
              setFormError("");
              setNewCategory({ ...newCategory, name: e.target.value });
            }}
            style={{
              width: "100%",
              padding: "16px",
              border: `2px solid ${UIcolor.基础色.纯黑}`,
              fontWeight: 800,
              fontSize: "1.4rem",
              background: "rgba(255, 255, 255, 0.9)",
              color: "#111111",
              boxShadow: "4px 4px 0 rgba(0,0,0,0.1)",
            }}
          />

          {/* Description Input */}
          <input
            type="text"
            placeholder={t.description || "描述 (可选)"}
            aria-label={t.description || "描述 (可选)"}
            value={newCategory.description}
            onChange={(e) =>
              setNewCategory({ ...newCategory, description: e.target.value })
            }
            style={{
              width: "100%",
              padding: "12px 16px",
              border: `2px solid ${UIcolor.基础色.纯黑}`,
              fontWeight: 600,
              fontSize: "1rem",
              background: "rgba(255, 255, 255, 0.8)",
              color: "#4b5563",
              boxShadow: "4px 4px 0 rgba(0,0,0,0.05)",
            }}
          />

          {/* Icon & Color Selection Row */}
          <div
            style={{ display: "flex", gap: "20px", alignItems: "flex-start" }}
          >
            {/* Left: Icon Selector */}
            <div style={{ position: "relative", flexShrink: 0 }}>
              <button
                type="button"
                className="category-icon-selector"
                aria-label={t.chooseIcon || "选择图标"}
                aria-expanded={showEmojiPicker}
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                style={{
                  padding: 0,
                  overflow: "hidden",
                  color: "var(--text-main)",
                  width: 80,
                  height: 80,
                  background: "var(--bg-secondary)",
                  border: `2px solid ${UIcolor.基础色.纯黑}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  fontSize: "2.5rem",
                  boxShadow: "4px 4px 0 rgba(0,0,0,0.1)",
                  transition:
                    "transform 0.1s ease, box-shadow 0.1s ease, background-color 0.1s ease, border-color 0.1s ease",
                  position: "relative",
                }}
              >
                {renderIcon(newCategory, "2.5rem")}
              </button>

              {/* Emoji Picker Dropdown */}
              {showEmojiPicker && (
                <>
                  <div
                    style={{
                      position: "fixed",
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      zIndex: 99,
                    }}
                    onClick={() => setShowEmojiPicker(false)}
                  />
                  <div
                    style={{
                      position: "absolute",
                      top: 0,
                      left: "95px",
                      zIndex: 100,
                      background: "var(--bg-secondary)",
                      border: `2px solid ${UIcolor.基础色.纯黑}`,
                      boxShadow: "10px 10px 0 rgba(0,0,0,0.3)",
                      animation: "fadeIn 0.2s ease",
                      width: "320px",
                    }}
                  >
                    <EmojiPicker
                      onEmojiClick={(emojiData) => {
                        setNewCategory({
                          ...newCategory,
                          iconType: "emoji",
                          iconValue: emojiData.emoji,
                        });
                        setShowEmojiPicker(false);
                      }}
                      width="100%"
                      height={350}
                      previewConfig={{ showPreview: false }}
                      skinTonesDisabled
                      searchPlaceholder={t.searchEmoji || "搜索图标..."}
                      theme={isDarkTheme() ? EmojiTheme.DARK : EmojiTheme.LIGHT}
                    />
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "8px",
                        padding: "10px",
                        borderTop: `2px solid ${UIcolor.基础色.纯黑}`,
                        fontSize: "0.85rem",
                        cursor: "pointer",
                        fontWeight: 800,
                        background: "var(--bg-secondary)",
                        color: "var(--text-main)",
                      }}
                    >
                      <Upload size={14} /> {t.uploadCustom || "上传自定义图片"}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        style={{ display: "none" }}
                      />
                    </label>
                  </div>
                </>
              )}
            </div>

            {/* Right: Color Palette */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(6, 1fr)",
                gap: "12px",
                flex: 1,
                padding: "8px",
              }}
            >
              {COLORS.map((c) => (
                <button
                  type="button"
                  key={c}
                  aria-label={c}
                  aria-pressed={newCategory.color === c}
                  className={`category-color-swatch ${newCategory.color === c ? "selected" : ""}`}
                  onClick={() => setNewCategory({ ...newCategory, color: c })}
                  style={{
                    padding: 0,
                    width: 32,
                    height: 32,
                    borderRadius: "50%",
                    background: c,
                    border:
                      newCategory.color === c
                        ? `3px solid ${UIcolor.基础色.纯黑}`
                        : "2px solid rgba(0,0,0,0.1)",
                    boxShadow:
                      newCategory.color === c
                        ? `0 0 10px ${c}, inset 0 0 4px rgba(0,0,0,0.2)`
                        : "inset 0 0 5px rgba(0,0,0,0.1)",
                    cursor: "pointer",
                    transition:
                      "transform 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275), box-shadow 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275), border-color 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)",
                    transform:
                      newCategory.color === c ? "scale(1.25)" : "scale(1)",
                  }}
                />
              ))}
            </div>
          </div>

          {/* Keywords Section */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <label
              htmlFor="category-keywords"
              style={{
                fontWeight: 800,
                fontSize: "0.9rem",
                color: "inherit",
              }}
            >
              {t.matchKeywords || "匹配关键词 (进程名)"}
            </label>
            <textarea
              id="category-keywords"
              placeholder={t.matchKeywordsPlaceholder || "例如：Code, Chrome, Spotify"}
              value={newCategory.keywords}
              onChange={(e) =>
                setNewCategory({ ...newCategory, keywords: e.target.value })
              }
              style={{
                width: "100%",
                height: "80px",
                padding: "12px",
                border: `2px solid ${UIcolor.基础色.纯黑}`,
                background: "rgba(255, 255, 255, 0.6)",
                color: "#111111",
                fontWeight: 700,
                fontSize: "0.9rem",
                resize: "none",
                boxShadow: "inset 2px 2px 5px rgba(0,0,0,0.05)",
              }}
            />
          </div>

          {formError && (
            <div
              role="alert"
              style={{
                padding: "8px 12px",
                border: "2px solid #111111",
                background: "rgba(255,255,255,0.85)",
                color: "#B42318",
                fontWeight: 700,
                fontSize: "0.85rem",
              }}
            >
              {formError}
            </div>
          )}

          {/* Action Bar */}
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: "16px",
              marginTop: "10px",
            }}
          >
            <button
              type="button"
              className="brutalist-btn"
              style={{
                background: "rgba(0,0,0,0.2)",
                color: "#fff",
                border: "1px solid #000",
              }}
              onClick={resetForm}
            >
              {t.cancel || "取消"}
            </button>
            <button
              type="submit"
              className="brutalist-btn"
              disabled={isSaving}
              style={{
                background: "#fff",
                color: "#000",
                padding: "10px 40px",
                fontSize: "1.1rem",
              }}
            >
              {isSaving ? t.saving || "保存中..." : t.save || "保存"}
            </button>
          </div>
        </form>
      </Modal>
      <style>{`
        .category-icon-selector:hover {
          transform: translate(-2px, -2px);
        }
        .category-color-swatch:hover:not(.selected) {
          transform: scale(1.15);
        }
      `}</style>
    </div>
  );
};

export default CategoryManager;
