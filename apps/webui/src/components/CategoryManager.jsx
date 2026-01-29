/*
[INPUT]  ：t (翻译字典), onUpdate (父组件回调函数)
[OUTPUT] ：分类管理界面，支持分类的增删改操作
[POS]    ：设置页面的子组件，通过 IPC 与主进程通信保存分类配置
[DECISION]：使用本地状态管理，仅在保存时同步到数据库，减少频繁 IPC 调用
*/
import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, List, Zap } from 'lucide-react';
import { UIcolor } from '../UIcolor';
import Modal from './ui/Modal';
import RuleManager from './RuleManager';
import { tauriAPI } from '../tauriAPI';


const EMOJI_LIST = [
    '📅', '✅', '❌', '⏰', '🛌', '🧘', '🍳', '🧹',
    '💻', '⌨️', '🖱️', '🧠', '💼', '📈', '🔧', '🛠️', '🐛', '🚀',
    '📚', '🎓', '✏️', '📝', '🔬', '🎨', '🎵',
    '🎮', '🕹️', '🎲', '🎬', '🍿', '🎧', '📷', '🚲', '🏋️', '⚽',
    '💰', '🛒', '🎁', '📦', '🏠', '🚗', '✈️', '🌍',
    '💡', '🔥', '⭐', '❤️', '⚠️', '🔒', '🔑', '🌈'
];

const CategoryManager = ({ t, onUpdate }) => {
    // const [activeTab, setActiveTab] = useState('categories'); // REMOVED: Redundant
    // const [showRulesModal, setShowRulesModal] = useState(false); // REMOVED: Redundant
    const [categories, setCategories] = useState([]);
    const [isEditing, setIsEditing] = useState(null); // ID of category being edited
    const [newCategory, setNewCategory] = useState({
        name: '',
        color: UIcolor.基础色.绿.主,
        iconImage: null,
        description: '',
        iconType: 'emoji', // 'image', 'emoji'
        iconValue: '📦'    // Default emoji
    });
    const [showAdd, setShowAdd] = useState(false);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [selectedCategoryForRule, setSelectedCategoryForRule] = useState(null); // Which category id's rules to manage

    // Helper to read file as base64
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
            };
            reader.readAsDataURL(file);
        }
    };

    useEffect(() => {
        loadCategories();
    }, []);

    const loadCategories = async () => {
        const data = await tauriAPI.getCategories();
        setCategories(data || []);
    };

    const handleSave = async (updatedList) => {
        await tauriAPI.saveCategories(updatedList);
        setCategories(updatedList);
        if (onUpdate) onUpdate(); // Trigger parent refresh
    };

    const saveCategory = async () => {
        if (!newCategory.name) return;

        let id = isEditing;
        if (!id) {
            id = newCategory.name.toLowerCase().replace(/\s+/g, '_');
        }

        let newList;
        if (isEditing) {
            // Update existing
            newList = categories.map(c => c.id === id ? { ...c, ...newCategory, id } : c);
        } else {
            // Create new (prevent duplicate ID)
            if (categories.some(c => c.id === id)) {
                alert(t.categoryExists || 'Category already exists!');
                return;
            }
            newList = [...categories, { ...newCategory, id }];
        }

        await handleSave(newList);
        resetForm();
    };

    const resetForm = () => {
        setNewCategory({ name: '', color: UIcolor.基础色.绿.主, iconImage: null, description: '', iconType: 'emoji', iconValue: '📦' });
        setIsEditing(null);
        setShowAdd(false);
        setShowEmojiPicker(false);
        setSelectedCategoryForRule(null);
    };

    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [itemToDelete, setItemToDelete] = useState(null);

    const deleteCategory = async (id) => {
        setItemToDelete(id);
        setShowDeleteConfirm(true);
    };

    const confirmDelete = async () => {
        if (itemToDelete) {
            const newList = categories.filter(c => c.id !== itemToDelete);
            await handleSave(newList);
            setShowDeleteConfirm(false);
            setItemToDelete(null);
        }
    };

    const handleContextMenu = (e, cat) => {
        e.preventDefault();
        openEditModal(cat);
    };

    const openEditModal = (cat) => {
        setIsEditing(cat.id);
        setNewCategory({
            name: cat.name,
            color: cat.color,
            iconImage: cat.iconImage,
            description: cat.description || '',
            iconType: cat.iconType || (cat.iconImage ? 'image' : 'emoji'),
            iconValue: cat.iconValue || '📦'
        });
        setShowAdd(true);
    };

    const COLORS = [
        '#ffadad', '#ffd6a5', '#fdffb6', '#caffbf', '#9bf6ff', '#a0c4ff', '#bdb2ff', '#ffc6ff',
        '#fcd5ce', '#e2ece9', '#dfe7fd', '#fde2e4', '#fff1e6', '#eae4e9', '#bee1e6', '#e63946',
        '#f4a261', '#2a9d8f', '#264653', '#e9c46a'
    ];
    const PRESET_ICONS = ['Box', 'Briefcase', 'Code', 'Coffee', 'Gamepad2', 'Headphones', 'BookOpen', 'Zap'];

    // Icon Rendering Helper
    const renderIcon = (cat) => {
        if (cat.iconType === 'image' && cat.iconImage) {
            return <img src={cat.iconImage} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />;
        }
        // For 'emoji' or 'preset' (if preset was implemented as text/emoji)
        return <span style={{ fontSize: '1.2rem' }}>{cat.iconValue || '📦'}</span>;
    };

    return (
        <div style={{ padding: '24px' }}>
            {/* Header / Tabs */}
            <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', marginBottom: '32px' }}>
                <h2 style={{ fontWeight: 800, fontSize: '1.5rem', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <List size={28} />
                    {t.categories || 'Category Management'}
                </h2>
            </div>

            {/* Per-Category Rules Modal */}
            <Modal
                isOpen={!!selectedCategoryForRule}
                onClose={() => setSelectedCategoryForRule(null)}
                title={`${t.smartRules || "Smart Rules"}: ${categories.find(c => c.id === selectedCategoryForRule)?.name}`}
                style={{ width: '600px', maxHeight: '85vh', overflowY: 'auto' }}
            >
                {selectedCategoryForRule && (
                    <RuleManager t={t} categories={categories} filterCategory={selectedCategoryForRule} />
                )}
            </Modal>

            <>
                {/* Edit/Add Category Modal ... (Existing) */}
                <Modal
                    isOpen={showAdd}
                    onClose={resetForm}
                    title={isEditing ? (t.editCategory || 'Edit Category') : (t.newCategory || 'New Category')}
                    style={{
                        background: newCategory.color, // Dynamic Background
                        width: '400px',
                        transition: 'background 0.3s ease'
                    }}
                >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        {/* ... form content ... */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <input
                                type="text"
                                placeholder={t.categoryName || "Category Name"}
                                value={newCategory.name}
                                onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
                                style={{
                                    width: '100%',
                                    padding: '12px',
                                    border: `2px solid ${UIcolor.基础色.纯黑}`,
                                    borderRadius: '8px',
                                    fontWeight: 800,
                                    fontSize: '1.1rem',
                                    background: 'rgba(255,255,255,0.5)'
                                }}
                            />
                        </div>

                        {/* Color Picker */}
                        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                            {COLORS.map(c => (
                                <button
                                    key={c}
                                    onClick={() => setNewCategory({ ...newCategory, color: c })}
                                    style={{
                                        width: 32, height: 32,
                                        borderRadius: '50%',
                                        background: c,
                                        border: newCategory.color === c ? `2px solid ${UIcolor.基础色.纯黑}` : '2px solid rgba(0,0,0,0.1)',
                                        cursor: 'pointer',
                                        transform: newCategory.color === c ? 'scale(1.1)' : 'scale(1)',
                                        transition: 'all 0.2s ease'
                                    }}
                                />
                            ))}
                        </div>

                        {/* Description */}
                        <input
                            type="text"
                            placeholder={t.description || "Description (Optional)"}
                            value={newCategory.description}
                            onChange={(e) => setNewCategory({ ...newCategory, description: e.target.value })}
                            style={{
                                width: '100%',
                                padding: '10px 16px',
                                border: `2px solid ${UIcolor.基础色.纯黑}`,
                                borderRadius: '0px',
                                fontWeight: 600,
                                fontSize: '0.9rem',
                                outline: 'none',
                                background: 'rgba(255,255,255,0.5)'
                            }}
                        />

                        {/* Icon Selection */}
                        <div className="brutalist-card" style={{ padding: '16px', background: 'rgba(255,255,255,0.4)', borderRadius: '8px' }}>
                            <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <button
                                        className="brutalist-btn"
                                        style={{ padding: '6px 12px', fontSize: '0.8rem', background: newCategory.iconType === 'emoji' ? UIcolor.基础色.纯白 : 'transparent' }}
                                        onClick={() => setNewCategory({ ...newCategory, iconType: 'emoji' })}
                                    >
                                        Emoji
                                    </button>
                                    <button
                                        className="brutalist-btn"
                                        style={{ padding: '6px 12px', fontSize: '0.8rem', background: newCategory.iconType === 'image' ? UIcolor.基础色.纯白 : 'transparent' }}
                                        onClick={() => setNewCategory({ ...newCategory, iconType: 'image' })}
                                    >
                                        Image
                                    </button>
                                </div>
                                <div style={{ flex: 1 }}>
                                    {newCategory.iconType === 'emoji' ? (
                                        <button
                                            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                                            style={{
                                                width: '100%', padding: '8px', borderRadius: '6px', border: `2px solid ${UIcolor.基础色.纯黑}`,
                                                textAlign: 'center', fontSize: '1.2rem', background: UIcolor.基础色.纯白,
                                                cursor: 'pointer'
                                            }}
                                        >
                                            {newCategory.iconValue || '📦'}
                                        </button>
                                    ) : (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <input id="icon-upload-modal" type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
                                            <label htmlFor="icon-upload-modal" style={{ cursor: 'pointer', fontSize: '0.85rem', fontWeight: 700, textDecoration: 'underline' }}>{t.upload || 'Upload'}</label>
                                            {newCategory.iconImage && <div style={{ width: 32, height: 32, borderRadius: 6, border: `2px solid ${UIcolor.基础色.纯黑}`, overflow: 'hidden' }}><img src={newCategory.iconImage} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Actions */}
                        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '12px' }}>
                            <button className="brutalist-btn" style={{ background: '#fff' }} onClick={resetForm}>{t.cancel || 'Cancel'}</button>
                            <button className="brutalist-btn" onClick={saveCategory} style={{ background: UIcolor.基础色.纯黑, color: UIcolor.基础色.纯白 }}>{t.save || 'Save'}</button>
                        </div>
                    </div>
                </Modal>


                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '24px' }}>
                    {categories.map(cat => (
                        <div
                            key={cat.id}
                            className="brutalist-card"
                            style={{ padding: '20px', position: 'relative', minHeight: '130px', display: 'flex', flexDirection: 'column' }}
                        >
                            {/* Header: Icon + Name */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                                <div style={{
                                    width: 36, height: 36,
                                    borderRadius: '4px',
                                    background: UIcolor.基础色.纯白,
                                    border: `2px solid ${UIcolor.基础色.纯黑}`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}>
                                    {renderIcon(cat)}
                                </div>
                                <h3 style={{ fontWeight: 800, fontSize: '1.2rem' }}>{cat.name}</h3>
                            </div>

                            <p style={{ fontSize: '0.8rem', fontWeight: 600, opacity: 0.7, marginBottom: '20px', flex: 1 }}>{cat.description}</p>

                            {/* Status Dot */}
                            <div style={{
                                width: 12, height: 12, borderRadius: '50%', background: cat.color, border: `2px solid ${UIcolor.基础色.纯黑}`,
                                position: 'absolute', top: 12, right: 12
                            }} />

                            <div style={{ display: 'flex', gap: '10px', marginTop: 'auto' }}>
                                <button
                                    onClick={() => openEditModal(cat)}
                                    style={{
                                        flex: 1, padding: '8px', border: `2px solid ${UIcolor.基础色.纯黑}`, borderRadius: '4px',
                                        background: UIcolor.基础色.纯白, fontWeight: 700, cursor: 'pointer', fontSize: '0.8rem'
                                    }}
                                >
                                    {t.edit || 'Edit'}
                                </button>
                                <button
                                    onClick={() => setSelectedCategoryForRule(cat.id)}
                                    style={{
                                        padding: '8px', border: `2px solid ${UIcolor.基础色.纯黑}`, borderRadius: '4px',
                                        background: UIcolor.基础色.纯白, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
                                    }}
                                    title={t.smartRules || "Smart Rules"}
                                >
                                    <Zap size={16} />
                                </button>
                                <button
                                    onClick={(e) => { e.stopPropagation(); deleteCategory(cat.id); }}
                                    style={{
                                        padding: '8px', border: `2px solid ${UIcolor.基础色.纯黑}`, borderRadius: '4px',
                                        background: UIcolor.基础色.红.副, color: UIcolor.基础色.红.主, cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                                    }}
                                >
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        </div>
                    ))}

                    {/* New Category Placeholder Card */}
                    <div
                        className="brutalist-card"
                        style={{
                            padding: '20px',
                            minHeight: '130px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            background: 'rgba(0,0,0,0.02)',
                            border: `1px dashed ${UIcolor.基础色.纯黑}`,
                            transition: 'all 0.2s ease',
                            gap: '8px'
                        }}
                        onClick={() => {
                            resetForm();
                            setShowAdd(true);
                        }}
                        onMouseEnter={e => {
                            e.currentTarget.style.background = 'rgba(0,0,0,0.05)';
                            e.currentTarget.style.borderStyle = 'solid';
                        }}
                        onMouseLeave={e => {
                            e.currentTarget.style.background = 'rgba(0,0,0,0.02)';
                            e.currentTarget.style.borderStyle = 'dashed';
                        }}
                    >
                        <Plus size={32} strokeWidth={2} color={UIcolor.基础色.纯黑} />
                        <span style={{ fontWeight: 800, fontSize: '1rem', color: UIcolor.基础色.纯黑 }}>{t.addCategory || 'New Category'}</span>
                    </div>
                </div>

                {/* Delete Confirmation Modal */}
                <Modal
                    isOpen={showDeleteConfirm}
                    onClose={() => setShowDeleteConfirm(false)}
                    title={null}
                    showCloseIcon={false}
                    style={{
                        width: '320px',
                        textAlign: 'center'
                    }}
                >
                    <Trash2 size={48} style={{ color: '#ff6b6b', marginBottom: '16px' }} />
                    <h3 style={{ marginBottom: '12px', fontWeight: 800, fontSize: '1.2rem' }}>
                        {t.deleteConfirmTitle || 'Confirm Delete'}
                    </h3>
                    <p style={{ marginBottom: '24px', fontWeight: 600, opacity: 0.7, fontSize: '0.9rem' }}>
                        {t.deleteConfirmDesc || 'Are you sure you want to delete this category?'}
                    </p>
                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
                        <button
                            className="brutalist-btn"
                            style={{ background: '#fff', flex: 1 }}
                            onClick={() => setShowDeleteConfirm(false)}
                        >
                            {t.cancel || 'Cancel'}
                        </button>
                        <button
                            className="brutalist-btn"
                            style={{ background: '#ff6b6b', color: '#fff', flex: 1 }}
                            onClick={confirmDelete}
                        >
                            {t.confirmDelete || 'Delete'}
                        </button>
                    </div>
                </Modal>

            </>


        </div >
    );
};

export default CategoryManager;
