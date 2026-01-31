/*
[INPUT]  ：t (翻译字典), onUpdate (父组件回调函数)
[OUTPUT] ：分类管理界面，支持分类的增删改操作
[POS]    ：设置页面的子组件，与主进程通信保存分类并同步归属 rules
[DECISION]：集成 emoji-picker-react 以提供更全面的图标选择，并修复了弹出层导致的布局变形问题。
*/
import React, { useState, useEffect } from 'react';
import { Plus, Trash2, List, Zap, X, Search, Image as ImageIcon, Smile, Upload } from 'lucide-react';
import EmojiPicker, { Theme as EmojiTheme } from 'emoji-picker-react';
import { UIcolor } from '../UIcolor';
import Modal from './ui/Modal';
import { tauriAPI } from '../tauriAPI';

const COLORS = [
    '#4ECDC4', // Seedo Green
    '#CC7A73', // Seedo Red
    '#8E9CB0', // Seedo Blue
    '#D9C688', // Seedo Gold
    '#B5AEC4', // Seedo Purple
    '#D1E3ED', // Muted Sky
    '#D1EDE1', // Soft Mint
    '#EDD1D1', // Dusty Rose
    '#F2E7C3', // Pale Gold
    '#E1D1ED', // Lavender
    '#E8D5C4', // Soft Clay
    '#FFFFFF'  // Pure White
];

const CategoryManager = ({ t, onUpdate }) => {
    const [categories, setCategories] = useState([]);
    const [allRules, setAllRules] = useState([]);
    const [isEditing, setIsEditing] = useState(null); // ID of category being edited
    const [newCategory, setNewCategory] = useState({
        name: '',
        color: UIcolor.基础色.绿.主,
        iconImage: null,
        description: '',
        iconType: 'emoji', // 'image', 'emoji'
        iconValue: '📦',
        keywords: '' // Comma separated string for rules
    });
    const [showAdd, setShowAdd] = useState(false);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        const catData = await tauriAPI.getCategories();
        const ruleData = await tauriAPI.getAttributionRules();
        setCategories(catData || []);
        setAllRules(ruleData || []);
    };

    const handleImageUpload = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                setNewCategory(prev => ({
                    ...prev,
                    iconImage: reader.result,
                    iconType: 'image'
                }));
                setShowEmojiPicker(false);
            };
            reader.readAsDataURL(file);
        }
    };

    const resetForm = () => {
        setNewCategory({
            name: '',
            color: UIcolor.基础色.绿.主,
            iconImage: null,
            description: '',
            iconType: 'emoji',
            iconValue: '📦',
            keywords: ''
        });
        setIsEditing(null);
        setShowAdd(false);
        setShowEmojiPicker(false);
    };

    const openEditModal = (cat) => {
        // Extract keywords from current rules for this category
        const catRules = allRules.filter(r => r.category === cat.id);
        const keywords = catRules.map(r => {
            try {
                const c = JSON.parse(r.match_criteria);
                return c.keyword || c.process_name || '';
            } catch (e) {
                return r.match_criteria;
            }
        }).filter(k => k).join(', ');

        setIsEditing(cat.id);
        setNewCategory({
            name: cat.name,
            color: cat.color,
            iconImage: cat.iconImage,
            description: cat.description || '',
            iconType: cat.iconType || (cat.iconImage ? 'image' : 'emoji'),
            iconValue: cat.iconValue || '📦',
            keywords: keywords
        });
        setShowAdd(true);
    };

    const saveCategory = async () => {
        if (!newCategory.name) return;

        let id = isEditing;
        if (!id) {
            // Generate simple ID for new category
            id = newCategory.name.toLowerCase().replace(/\s+/g, '_');
        }

        // 1. Save Primary Category Data
        let newList;
        if (isEditing) {
            newList = categories.map(c => c.id === id ? { ...c, ...newCategory, id } : c);
        } else {
            if (categories.some(c => c.id === id)) {
                alert(t.categoryExists || 'Category already exists!');
                return;
            }
            newList = [...categories, { ...newCategory, id }];
        }
        await tauriAPI.saveCategories(newList);

        // 2. Sync Keywords with Attribution Rules
        const newKeywords = newCategory.keywords.split(',').map(k => k.trim()).filter(k => k);
        const oldCatRules = allRules.filter(r => r.category === id);

        // Identify rules to delete
        for (const rule of oldCatRules) {
            let kw = '';
            try {
                const c = JSON.parse(rule.match_criteria);
                kw = c.keyword || c.process_name || '';
            } catch (e) { }
            if (!newKeywords.includes(kw)) {
                await tauriAPI.deleteRule(rule.id);
            }
        }

        // Identify and create new rules
        for (const kw of newKeywords) {
            const exists = oldCatRules.some(r => {
                try {
                    const c = JSON.parse(r.match_criteria);
                    return (c.keyword || c.process_name) === kw;
                } catch (e) { return false; }
            });

            if (!exists) {
                const criteria = JSON.stringify({ keyword: kw });
                await tauriAPI.createRule(`${newCategory.name} - ${kw}`, id, 0, criteria);
            }
        }

        await loadData();
        if (onUpdate) onUpdate();
        resetForm();
    };

    const deleteCategory = async (id) => {
        if (confirm(t.deleteConfirmDesc || 'Are you sure you want to delete this category?')) {
            const newList = categories.filter(c => c.id !== id);
            // Also delete associated rules (optional, but cleaner)
            const catRules = allRules.filter(r => r.category === id);
            for (const rule of catRules) {
                await tauriAPI.deleteRule(rule.id);
            }
            await tauriAPI.saveCategories(newList);
            await loadData();
            if (onUpdate) onUpdate();
        }
    };

    const renderIcon = (cat, size = '1.2rem') => {
        if (cat.iconType === 'image' && cat.iconImage) {
            return <img src={cat.iconImage} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />;
        }
        return <span style={{ fontSize: size }}>{cat.iconValue || '📦'}</span>;
    };

    return (
        <div style={{ padding: '32px' }}>
            {/* Category Cards List - Grid */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '24px'
            }}>
                {categories.map(cat => {
                    if (['Offline', 'offline', 'Unclassified', 'unclassified'].includes(cat.id)) return null;
                    return (
                        <div
                            key={cat.id}
                            className="brutalist-card"
                            onClick={() => openEditModal(cat)}
                            style={{
                                padding: '20px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '16px',
                                cursor: 'pointer',
                                transition: 'all 0.1s ease',
                                background: 'var(--bg-secondary)',
                                position: 'relative',
                                minHeight: '80px'
                            }}
                        >
                            {/* 1. Color Block */}
                            <div style={{
                                width: 16, height: 16,
                                background: cat.color,
                                border: `2px solid ${UIcolor.基础色.纯黑}`,
                                flexShrink: 0
                            }}></div>

                            {/* 2. Icon */}
                            <div style={{
                                width: 40, height: 40,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                background: 'var(--bg-tertiary)',
                                border: `2px solid ${UIcolor.基础色.纯黑}`,
                                flexShrink: 0
                            }}>
                                {renderIcon(cat, '1.4rem')}
                            </div>

                            {/* 3. Name */}
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div className="text-ellipsis" style={{ fontWeight: 800, fontSize: '1.1rem' }}>{cat.name}</div>
                                {cat.description && (
                                    <div className="text-ellipsis" style={{ fontSize: '0.75rem', opacity: 0.6, fontWeight: 600 }}>{cat.description}</div>
                                )}
                            </div>

                            {/* 4. Delete Action */}
                            {!['Offline', 'offline', 'Unclassified', 'unclassified'].includes(cat.id) && (
                                <button
                                    onClick={(e) => { e.stopPropagation(); deleteCategory(cat.id); }}
                                    style={{
                                        width: 32, height: 32,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        background: 'var(--bg-secondary)',
                                        border: `2px solid ${UIcolor.基础色.纯黑}`,
                                        cursor: 'pointer',
                                        color: '#E64A2E',
                                        flexShrink: 0
                                    }}
                                >
                                    <Trash2 size={16} />
                                </button>
                            )}
                        </div>
                    );
                })}

                {/* New Category Card Button */}
                <div
                    className="brutalist-card"
                    onClick={() => { resetForm(); setShowAdd(true); }}
                    style={{
                        padding: '20px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '12px',
                        cursor: 'pointer',
                        background: 'rgba(0,0,0,0.02)',
                        border: `2px dashed ${UIcolor.基础色.纯黑}`,
                        boxShadow: 'none',
                        minHeight: '80px'
                    }}
                >
                    <Plus size={24} />
                    <span style={{ fontWeight: 800 }}>{t.addCategory || '新建分类'}</span>
                </div>
            </div>

            {categories.length === 0 && (
                <div style={{ textAlign: 'center', padding: '60px', borderRadius: '12px', border: '2px dashed #ccc', opacity: 0.5, marginTop: '20px' }}>
                    {t.noData || 'No Categories Found'}
                </div>
            )}

            {/* Redesigned Edit/Add Category Modal */}
            <Modal
                isOpen={showAdd}
                onClose={resetForm}
                title={isEditing ? (t.editCategory || '编辑分类') : (t.newCategory || '添加分类')}
                style={{
                    width: '550px',
                    padding: '30px',
                    background: newCategory.color,
                    transition: 'background-color 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
                    overflow: 'visible'
                }}
            >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    {/* Name Input */}
                    <input
                        type="text"
                        placeholder={t.categoryName || "分类名称"}
                        value={newCategory.name}
                        onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
                        style={{
                            width: '100%',
                            padding: '16px',
                            border: `2px solid ${UIcolor.基础色.纯黑}`,
                            fontWeight: 800,
                            fontSize: '1.4rem',
                            background: 'rgba(255, 255, 255, 0.9)',
                            outline: 'none',
                            boxShadow: '4px 4px 0 rgba(0,0,0,0.1)'
                        }}
                    />

                    {/* Description Input */}
                    <input
                        type="text"
                        placeholder={t.description || "描述 (可选)"}
                        value={newCategory.description}
                        onChange={(e) => setNewCategory({ ...newCategory, description: e.target.value })}
                        style={{
                            width: '100%',
                            padding: '12px 16px',
                            border: `2px solid ${UIcolor.基础色.纯黑}`,
                            fontWeight: 600,
                            fontSize: '1rem',
                            background: 'rgba(255, 255, 255, 0.8)',
                            outline: 'none',
                            color: '#4b5563',
                            boxShadow: '4px 4px 0 rgba(0,0,0,0.05)'
                        }}
                    />

                    {/* Icon & Color Selection Row */}
                    <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start' }}>
                        {/* Left: Icon Selector */}
                        <div style={{ position: 'relative', flexShrink: 0 }}>
                            <div
                                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                                style={{
                                    width: 80, height: 80,
                                    background: 'var(--bg-secondary)',
                                    border: `2px solid ${UIcolor.基础色.纯黑}`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    cursor: 'pointer',
                                    fontSize: '2.5rem',
                                    boxShadow: '4px 4px 0 rgba(0,0,0,0.1)',
                                    transition: 'all 0.1s ease',
                                    position: 'relative'
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.transform = 'translate(-2px, -2px)'}
                                onMouseLeave={(e) => e.currentTarget.style.transform = 'translate(0, 0)'}
                            >
                                {renderIcon(newCategory, '2.5rem')}
                            </div>

                            {/* Emoji Picker Dropdown */}
                            {showEmojiPicker && (
                                <>
                                    <div
                                        style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 99 }}
                                        onClick={() => setShowEmojiPicker(false)}
                                    />
                                    <div style={{
                                        position: 'absolute', top: 0, left: '95px', zIndex: 100,
                                        background: 'var(--bg-secondary)', border: `2px solid ${UIcolor.基础色.纯黑}`,
                                        boxShadow: '10px 10px 0 rgba(0,0,0,0.3)',
                                        animation: 'fadeIn 0.2s ease',
                                        width: '320px'
                                    }}>
                                        <EmojiPicker
                                            onEmojiClick={(emojiData) => {
                                                setNewCategory({ ...newCategory, iconType: 'emoji', iconValue: emojiData.emoji });
                                                setShowEmojiPicker(false);
                                            }}
                                            width="100%"
                                            height={350}
                                            previewConfig={{ showPreview: false }}
                                            skinTonesDisabled
                                            searchPlaceholder={t.searchEmoji || "搜索图标..."}
                                            theme={EmojiTheme.LIGHT}
                                        />
                                        <label style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '8px',
                                            padding: '10px',
                                            borderTop: `2px solid ${UIcolor.基础色.纯黑}`,
                                            fontSize: '0.85rem',
                                            cursor: 'pointer',
                                            fontWeight: 800,
                                            background: '#f8fafc'
                                        }}>
                                            <Upload size={14} /> {t.uploadCustom || '上传自定义图片'}
                                            <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
                                        </label>
                                    </div>
                                </>
                            )}
                        </div>

                        {/* Right: Color Palette */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '12px', flex: 1, padding: '8px' }}>
                            {COLORS.map(c => (
                                <div
                                    key={c}
                                    onClick={() => setNewCategory({ ...newCategory, color: c })}
                                    style={{
                                        width: 32, height: 32,
                                        borderRadius: '50%',
                                        background: c,
                                        border: newCategory.color === c ? `3px solid ${UIcolor.基础色.纯黑}` : '2px solid rgba(0,0,0,0.1)',
                                        boxShadow: newCategory.color === c
                                            ? `0 0 10px ${c}, inset 0 0 4px rgba(0,0,0,0.2)`
                                            : 'inset 0 0 5px rgba(0,0,0,0.1)',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
                                        transform: newCategory.color === c ? 'scale(1.25)' : 'scale(1)'
                                    }}
                                    onMouseEnter={(e) => {
                                        if (newCategory.color !== c) e.currentTarget.style.transform = 'scale(1.15)';
                                    }}
                                    onMouseLeave={(e) => {
                                        if (newCategory.color !== c) e.currentTarget.style.transform = 'scale(1)';
                                    }}
                                />
                            ))}
                        </div>
                    </div>

                    {/* Keywords Section */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{ fontWeight: 800, fontSize: '0.9rem', color: '#1f2937' }}>匹配关键词 (进程名)</div>
                        <textarea
                            placeholder="e.g. Code, Chrome, Spotify, ..."
                            value={newCategory.keywords}
                            onChange={(e) => setNewCategory({ ...newCategory, keywords: e.target.value })}
                            style={{
                                width: '100%',
                                height: '80px',
                                padding: '12px',
                                border: `2px solid ${UIcolor.基础色.纯黑}`,
                                background: 'rgba(255, 255, 255, 0.6)',
                                fontWeight: 700,
                                fontSize: '0.9rem',
                                outline: 'none',
                                resize: 'none',
                                boxShadow: 'inset 2px 2px 5px rgba(0,0,0,0.05)'
                            }}
                        />
                    </div>

                    {/* Action Bar */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '16px', marginTop: '10px' }}>
                        <button
                            className="brutalist-btn"
                            style={{ background: 'rgba(0,0,0,0.2)', color: '#fff', border: '1px solid #000' }}
                            onClick={resetForm}
                        >
                            {t.cancel || '取消'}
                        </button>
                        <button
                            className="brutalist-btn"
                            style={{ background: '#fff', color: '#000', padding: '10px 40px', fontSize: '1.1rem' }}
                            onClick={saveCategory}
                        >
                            {t.save || '保存'}
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default CategoryManager;

