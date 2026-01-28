/*
[INPUT]  ：t (翻译字典), onUpdate (父组件回调函数)
[OUTPUT] ：分类管理界面，支持分类的增删改操作
[POS]    ：设置页面的子组件，通过 IPC 与主进程通信保存分类配置
[DECISION]：使用本地状态管理，仅在保存时同步到数据库，减少频繁 IPC 调用
*/
import React, { useState, useEffect } from 'react';
import { Plus, X, Check, Trash2, Edit2, List, Zap } from 'lucide-react';
import { UIcolor } from '../UIcolor';
import Modal from './ui/Modal';
import RuleManager from './RuleManager';


const EMOJI_LIST = [
    '📅', '✅', '❌', '⏰', '🛌', '🧘', '🍳', '🧹',
    '💻', '⌨️', '🖱️', '🧠', '💼', '📈', '🔧', '🛠️', '🐛', '🚀',
    '📚', '🎓', '✏️', '📝', '🔬', '🎨', '🎵',
    '🎮', '🕹️', '🎲', '🎬', '🍿', '🎧', '📷', '🚲', '🏋️', '⚽',
    '💰', '🛒', '🎁', '📦', '🏠', '🚗', '✈️', '🌍',
    '💡', '🔥', '⭐', '❤️', '⚠️', '🔒', '🔑', '🌈'
];

const CategoryManager = ({ t, onUpdate }) => {
    const [activeTab, setActiveTab] = useState('categories'); // 'categories' (Main View)
    const [showRulesModal, setShowRulesModal] = useState(false); // Global Rules Modal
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
        if (window.electronAPI) {
            const data = await window.electronAPI.getCategories();
            setCategories(data || []);
        }
    };

    const handleSave = async (updatedList) => {
        if (window.electronAPI) {
            await window.electronAPI.saveCategories(updatedList);
            setCategories(updatedList);
            if (onUpdate) onUpdate(); // Trigger parent refresh
        }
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
            {/* Header / Tabs */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <List size={24} color={UIcolor.基础色.纯黑} />
                    <span style={{ fontSize: '1.5rem', fontWeight: 800, color: UIcolor.基础色.纯黑 }}>{t.categories || 'Categories'}</span>
                </div>

                <div style={{ display: 'flex', gap: '16px' }}>
                    {/* Smart Rules Trigger (Modal) */}
                    <button
                        onClick={() => setShowRulesModal(true)}
                        style={{
                            background: UIcolor.基础色.纯白,
                            border: `2px solid ${UIcolor.基础色.纯黑}`,
                            borderRadius: '24px',
                            padding: '6px 16px',
                            fontSize: '0.9rem', fontWeight: 700,
                            color: UIcolor.基础色.纯黑,
                            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px',
                            transition: 'all 0.2s'
                        }}
                    >
                        <Zap size={16} /> {t.smartRules || 'Smart Rules'}
                    </button>

                    <button
                        className="brutalist-btn"
                        onClick={() => {
                            resetForm();
                            setShowAdd(true);
                        }}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                    >
                        <Plus size={20} />
                        {t.addCategory || 'New Category'}
                    </button>
                </div>
            </div>

            {/* Global Rules Modal */}
            <Modal
                isOpen={showRulesModal}
                onClose={() => setShowRulesModal(false)}
                title={t.smartRules || "Smart Rules"}
                style={{ width: '600px', maxHeight: '85vh', overflowY: 'auto' }}
            >
                <RuleManager t={t} categories={categories} />
            </Modal>
                /* Existing Category Grid (Wrapped in Fragment or just render) */
            <>

                {/* Modal Overlay */}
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

                        {/* Name Input (Smaller) */}
                        <div>
                            <input
                                type="text"
                                placeholder={t.categoryName || "Category Name"}
                                value={newCategory.name}
                                onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
                                style={{
                                    width: '100%',
                                    padding: '12px', // Slightly reduced
                                    border: `2px solid ${UIcolor.基础色.纯黑}`,
                                    borderRadius: '8px',
                                    fontWeight: 800,
                                    fontSize: '1.1rem', // Smaller than before
                                    background: 'rgba(255,255,255,0.5)'
                                }}
                            />
                        </div>

                        {/* Color Picker (Horizontal, Below Name) */}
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

                        {/* Icon Selection (Image or Emoji) */}
                        <div className="brutalist-card" style={{ padding: '16px', background: 'rgba(255,255,255,0.4)', borderRadius: '8px' }}>
                            <label style={{ display: 'block', fontWeight: 700, marginBottom: '12px', fontSize: '0.9rem' }}>{t.iconLogo || "Icon / Logo"}</label>

                            <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                                {/* Type Toggle/Selection */}
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <button
                                        className="brutalist-btn"
                                        style={{ padding: '6px 12px', fontSize: '0.8rem', background: newCategory.iconType === 'emoji' ? UIcolor.基础色.纯白 : 'transparent' }}
                                        onClick={() => setNewCategory({ ...newCategory, iconType: 'emoji' })}
                                    >
                                        {t.emoji || "Emoji"}
                                    </button>
                                    <button
                                        className="brutalist-btn"
                                        style={{ padding: '6px 12px', fontSize: '0.8rem', background: newCategory.iconType === 'image' ? UIcolor.基础色.纯白 : 'transparent' }}
                                        onClick={() => setNewCategory({ ...newCategory, iconType: 'image' })}
                                    >
                                        {t.image || "Image"}
                                    </button>
                                </div>

                                <div style={{ width: '2px', height: '24px', background: UIcolor.基础色.纯黑, opacity: 0.2 }} />

                                {/* Input Area based on Type */}
                                {newCategory.iconType === 'image' ? (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                                        <input
                                            id="icon-upload-modal"
                                            type="file"
                                            accept="image/*"
                                            onChange={handleImageUpload}
                                            style={{ display: 'none' }}
                                        />
                                        <label
                                            htmlFor="icon-upload-modal"
                                            style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', fontWeight: 700, textDecoration: 'underline' }}
                                        >
                                            <Edit2 size={14} /> {t.upload || "Upload"}
                                        </label>
                                        {newCategory.iconImage && (
                                            <div style={{ width: 32, height: 32, borderRadius: 6, border: `2px solid ${UIcolor.基础色.纯黑}`, overflow: 'hidden' }}>
                                                <img src={newCategory.iconImage} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div style={{ flex: 1, position: 'relative' }}>
                                        <button
                                            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                                            style={{
                                                width: '100%', padding: '8px', borderRadius: '6px', border: `2px solid ${UIcolor.基础色.纯黑}`,
                                                textAlign: 'center', fontSize: '1.2rem', background: UIcolor.基础色.纯白,
                                                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                                            }}
                                        >
                                            <span>{newCategory.iconValue || '📦'}</span>
                                            <span style={{ fontSize: '0.8rem', opacity: 0.5 }}>▼</span>
                                        </button>

                                        {/* Emoji Picker Popover */}
                                        {showEmojiPicker && (
                                            <>
                                                {/* Backdrop to close */}
                                                <div
                                                    style={{ position: 'fixed', inset: 0, zIndex: 10 }}
                                                    onClick={() => setShowEmojiPicker(false)}
                                                />

                                                {/* Picker Grid */}
                                                <div className="brutalist-card" style={{
                                                    position: 'absolute', top: '110%', left: 0, width: '312px', zIndex: 20,
                                                    background: '#fff', padding: '12px',
                                                    display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: '4px',
                                                    maxHeight: '200px', overflowY: 'auto',
                                                    justifyItems: 'center', boxSizing: 'border-box'
                                                }}>
                                                    {EMOJI_LIST.map(emoji => (
                                                        <button
                                                            key={emoji}
                                                            onClick={() => {
                                                                setNewCategory(prev => ({ ...prev, iconValue: emoji }));
                                                                setShowEmojiPicker(false);
                                                            }}
                                                            style={{
                                                                border: 'none', background: 'transparent', fontSize: '1.2rem', padding: '6px',
                                                                cursor: 'pointer', borderRadius: '0px', width: '32px', height: '32px',
                                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                                transition: 'background 0.1s'
                                                            }}
                                                            onMouseEnter={e => e.target.style.background = '#eee'}
                                                            onMouseLeave={e => e.target.style.background = 'transparent'}
                                                        >
                                                            {emoji}
                                                        </button>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Actions */}
                        <div style={{ display: 'flex', gap: '12px', justifyContent: 'space-between', marginTop: '12px' }}>
                            {/* Smart Rule Inside Modal - Only for Existing Categories */}
                            {isEditing && (
                                <button
                                    type="button"
                                    className="brutalist-btn"
                                    style={{ background: 'transparent', padding: '8px 12px', fontSize: '0.85rem' }}
                                    onClick={() => {
                                        // Close this modal, Open Rules modal?
                                        // Or better: Pass 'defaultCategory' to Rules Modal.
                                        // Implementation for now: Close this, open Rules with filter?
                                        // MVP: Just open Global Rules. Ideally should filter.
                                        resetForm();
                                        setShowRulesModal(true);
                                    }}
                                >
                                    <Zap size={14} style={{ marginRight: 6 }} /> {t.manageRules || 'Smart Rules'}
                                </button>
                            )}
                            {!isEditing && <div />} {/* Spacer */}

                            <div style={{ display: 'flex', gap: '12px' }}>
                                <button className="brutalist-btn" style={{ background: UIcolor.基础色.纯白 }} onClick={resetForm}>{t.cancel || 'Cancel'}</button>
                                <button className="brutalist-btn" onClick={saveCategory} style={{ background: UIcolor.基础色.纯黑, color: UIcolor.基础色.纯白 }}>{t.save || 'Save'}</button>
                            </div>
                        </div>
                    </div>
                </Modal>


                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '24px' }}>
                    {categories.map(cat => (
                        <div
                            key={cat.id}
                            className="brutalist-card"
                            style={{ padding: '20px', position: 'relative', minHeight: '120px', display: 'flex', flexDirection: 'column', cursor: 'pointer' }}
                            onClick={() => openEditModal(cat)}
                            onContextMenu={(e) => handleContextMenu(e, cat)}
                        >
                            {/* Header: Icon + Name */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                                <div style={{
                                    width: 36, height: 36,
                                    borderRadius: '0px',
                                    background: UIcolor.基础色.纯白,
                                    border: `2px solid ${UIcolor.基础色.纯黑}`,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    overflow: 'hidden',
                                    flexShrink: 0
                                }}>
                                    {renderIcon(cat)}
                                </div>
                                <h3 style={{
                                    fontWeight: 800, fontSize: '1.2rem', lineHeight: '1.2',
                                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                    flex: 1
                                }}>
                                    {cat.name}
                                </h3>
                            </div>

                            {/* Description */}
                            {cat.description && (
                                <p style={{ fontSize: '0.75rem', fontWeight: 600, opacity: 0.6, marginBottom: '16px', lineHeight: 1.4 }}>
                                    {cat.description}
                                </p>
                            )}

                            {/* Status Dot */}
                            <div style={{
                                width: 10, height: 10, borderRadius: '0px', background: cat.color, border: `1.5px solid ${UIcolor.基础色.纯黑}`,
                                position: 'absolute', top: 12, right: 12
                            }} />

                            <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
                                <button
                                    onClick={() => deleteCategory(cat.id)}
                                    style={{
                                        padding: '8px', border: `2px solid ${UIcolor.基础色.纯黑}`, borderRadius: '0px',
                                        background: UIcolor.基础色.红.主, color: UIcolor.基础色.纯白, cursor: 'pointer',
                                        marginTop: 'auto',
                                        marginLeft: 'auto' // Push to right
                                    }}
                                >
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        </div>
                    ))}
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
