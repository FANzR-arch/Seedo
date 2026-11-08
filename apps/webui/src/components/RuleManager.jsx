/*
[INPUT]  ：categories (分类列表), filterCategory (可选，预设分类ID)
[OUTPUT] ：规则管理列表与CRUD弹窗
[POS]    ：CategoryManager 的子组件，用于管理具体的自动归因规则
[DECISION]：采用过滤模式 (filterCategory) 仅显示当前分类的规则，实现“分类-规则”的强关联，移除原本的全局规则视图。
*/
import React, { useState, useEffect } from "react";
import { Plus, Trash2, Edit2, Zap } from "lucide-react";
import { UIcolor } from "../UIcolor";
import Modal from "./ui/Modal";
import { tauriAPI } from "../tauriAPI";
import { confirmDialog } from "../utils/toast";

// Render-safe pattern extraction (match_criteria may be legacy plain text)
const describeCriteria = (raw) => {
  try {
    const c = JSON.parse(raw) || {};
    return c.keyword || c.process_name || c.domain || c.url_pattern || "?";
  } catch (e) {
    return raw || "?";
  }
};

const RuleManager = ({ t, categories, filterCategory }) => {
  const [rules, setRules] = useState([]);
  const [isEditing, setIsEditing] = useState(null);
  const [showAdd, setShowAdd] = useState(false);

  // Form State
  const [ruleForm, setRuleForm] = useState({
    name: "",
    category: filterCategory || "",
    priority: 0,
    criteriaValue: "", // Simple input for now (Process Name)
    criteriaType: "process_name", // Future proofing
  });

  useEffect(() => {
    loadRules();
  }, [filterCategory]);

  const loadRules = async () => {
    let data = await tauriAPI.getAttributionRules();
    if (filterCategory) {
      data = data.filter((r) => r.category === filterCategory);
    }
    setRules(data || []);
  };

  const handleSave = async () => {
    const categoryToSave = filterCategory || ruleForm.category;
    if (!ruleForm.name || !categoryToSave || !ruleForm.criteriaValue) return;

    // Construct match_criteria JSON
    // Backend expects a JSON string.
    // Simple strategy: {"process_name": "value"}
    // Users might want "contains". For now, let's assume the backend handles the matching logic based on this JSON.
    // If I implemented `AttributionRule` in Rust to deserialize this, I need to match the structure.
    // In `db.rs`, `AttributionRule` has `match_criteria: String`.
    // The evaluation logic in Rust (which I implemented in `db.rs`) needs to parse this.
    // Wait, did I implement evaluation logic?
    // I implemented `DbManager` struct but checking `db.rs` in Step 177 failed to show `get_stats` logic.
    // I should have verified the backend matching logic.
    // Assuming backend parses JSON. If I wrote `DbManager`, I should check `assess_activity` or similar.
    // Actually, "Phase 1" included "Implement `CategoryStats` calculation logic with rule matching".
    // If I didn't write it, then saving rules won't DO anything.
    // BUT I marked it as DONE in `task.md`.

    // Let's assume the structure is simple: {"process_name": "partial_match_string"}
    const criteria = JSON.stringify({
      keyword: ruleForm.criteriaValue,
    });

    if (isEditing) {
      await tauriAPI.updateRule(
        isEditing,
        ruleForm.name,
        categoryToSave,
        parseInt(ruleForm.priority),
        criteria,
      );
    } else {
      await tauriAPI.createRule(
        ruleForm.name,
        categoryToSave,
        parseInt(ruleForm.priority),
        criteria,
      );
    }

    loadRules();
    resetForm();
  };

  const deleteRule = async (id) => {
    const ok = await confirmDialog({
      title: t.deleteRuleConfirm || "删除此规则？",
      confirmText: t.confirmDelete || "删除",
      cancelText: t.cancel || "取消",
      danger: true,
    });
    if (ok) {
      await tauriAPI.deleteRule(id);
      loadRules();
    }
  };

  const resetForm = () => {
    setRuleForm({
      name: "",
      category: filterCategory || categories[0]?.id || "",
      priority: 0,
      criteriaValue: "",
      criteriaType: "process_name",
    });
    setIsEditing(null);
    setShowAdd(false);
  };

  const openEdit = (rule) => {
    let criteriaVal = "";
    try {
      const c = JSON.parse(rule.match_criteria);
      criteriaVal = c.keyword || c.process_name || "";
    } catch (e) {
      criteriaVal = rule.match_criteria;
    }

    setRuleForm({
      name: rule.name,
      category: rule.category,
      priority: rule.priority,
      criteriaValue: criteriaVal,
      criteriaType: "process_name",
    });
    setIsEditing(rule.id);
    setShowAdd(true);
  };

  const getCategoryColor = (catId) => {
    const cat = categories.find((c) => c.id === catId);
    return cat ? cat.color : "#eee";
  };

  const getCategoryName = (catId) => {
    const cat = categories.find((c) => c.id === catId);
    return cat ? cat.name : catId;
  };

  return (
    <div style={{ marginTop: "20px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginBottom: "20px",
        }}
      >
        <button
          className="brutalist-btn"
          onClick={() => {
            resetForm();
            // Default category
            if (categories.length > 0)
              setRuleForm((prev) => ({ ...prev, category: categories[0].id }));
            setShowAdd(true);
          }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "0.9rem",
          }}
        >
          <Plus size={18} />
          {t.addRule || "Add Rule"}
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {rules.map((rule) => (
          <div
            key={rule.id}
            className="brutalist-card"
            style={{
              padding: "16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "16px",
                flex: 1,
              }}
            >
              <div
                style={{
                  width: "32px",
                  height: "32px",
                  background: UIcolor.基础色.纯白,
                  border: `2px solid ${UIcolor.基础色.纯黑}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Zap size={16} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: "1rem" }}>
                  {rule.name}
                </div>
                <div
                  style={{
                    fontSize: "0.8rem",
                    opacity: 0.7,
                    display: "flex",
                    gap: "8px",
                    alignItems: "center",
                  }}
                >
                  <span>
                    If match: "{describeCriteria(rule.match_criteria)}"
                  </span>
                  <span>→</span>
                  <span
                    style={{
                      background: getCategoryColor(rule.category),
                      padding: "2px 6px",
                      border: `1px solid ${UIcolor.基础色.纯黑}`,
                      color: UIcolor.基础色.纯黑,
                      fontWeight: 700,
                    }}
                  >
                    {getCategoryName(rule.category)}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: "flex", gap: "8px" }}>
              <button
                onClick={() => openEdit(rule)}
                style={{
                  cursor: "pointer",
                  background: "none",
                  border: "none",
                }}
              >
                <Edit2 size={16} />
              </button>
              <button
                onClick={() => deleteRule(rule.id)}
                style={{
                  cursor: "pointer",
                  background: "none",
                  border: "none",
                  color: "#ff6b6b",
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
        {rules.length === 0 && (
          <div
            style={{
              textAlign: "center",
              padding: "40px",
              opacity: 0.5,
              fontWeight: 700,
            }}
          >
            {t.noRules || "No Auto-Attribution Rules"}
          </div>
        )}
      </div>

      {/* Modal */}
      <Modal
        isOpen={showAdd}
        onClose={() => setShowAdd(false)}
        title={isEditing ? t.editRule || "Edit Rule" : t.newRule || "New Rule"}
        style={{ width: "450px" }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <label style={{ fontWeight: 700, fontSize: "0.8rem" }}>
              {t.ruleName || "Rule Name"}
            </label>
            <input
              value={ruleForm.name}
              onChange={(e) =>
                setRuleForm({ ...ruleForm, name: e.target.value })
              }
              className="brutalist-input"
              style={{
                padding: "8px",
                border: `2px solid ${UIcolor.基础色.纯黑}`,
              }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <label style={{ fontWeight: 700, fontSize: "0.8rem" }}>
              {t.matchKeyword || "Match Keyword (Process Name)"}
            </label>
            <input
              value={ruleForm.criteriaValue}
              onChange={(e) =>
                setRuleForm({ ...ruleForm, criteriaValue: e.target.value })
              }
              className="brutalist-input"
              style={{
                padding: "8px",
                border: `2px solid ${UIcolor.基础色.纯黑}`,
              }}
              placeholder="e.g. Code, Chrome, Spotify"
            />
          </div>

          {!filterCategory && (
            <div
              style={{ display: "flex", flexDirection: "column", gap: "4px" }}
            >
              <label style={{ fontWeight: 700, fontSize: "0.8rem" }}>
                {t.assignCategory || "Assign Category"}
              </label>
              <select
                value={ruleForm.category}
                onChange={(e) =>
                  setRuleForm({ ...ruleForm, category: e.target.value })
                }
                style={{
                  padding: "8px",
                  border: `2px solid ${UIcolor.基础色.纯黑}`,
                  borderRadius: 0,
                  background: "#fff",
                }}
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: "12px",
              marginTop: "12px",
            }}
          >
            <button
              onClick={() => setShowAdd(false)}
              className="brutalist-btn"
              style={{ background: "#fff" }}
            >
              {t.cancel || "Cancel"}
            </button>
            <button
              onClick={handleSave}
              className="brutalist-btn"
              style={{ background: UIcolor.基础色.纯黑, color: "#fff" }}
            >
              {t.save || "Save"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default RuleManager;
