/*
[INPUT]  ：t (翻译字典), onUpdate (父组件回调函数)
[OUTPUT] ：分类管理界面，支持分类的增删改操作
[POS]    ：设置页面的子组件，通过 IPC 与主进程通信保存分类配置
[DECISION]：使用本地状态管理，仅在保存时同步到数据库，减少频繁 IPC 调用
*/
import React, { useState, useEffect } from 'react';
import { Plus, X, Check, Trash2, Edit2 } from 'lucide-react';

const CategoryManager = ({ t, onUpdate }) => {
    const [categories, setCategories] = useState([]);
    const [isEditing, setIsEditing] = useState(null); // ID of category being edited
    const [newCategory, setNewCategory] = useState({ name: '', color: '#a7f3d0', iconImage: null });
    const [showAdd, setShowAdd] = useState(false);

    // Helper to read file as base64
    const handleImageUpload = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                setNewCategory(prev => ({ ...prev, iconImage: reader.result }));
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

    const addCategory = async () => {
        if (!newCategory.name) return;
        const id = newCategory.name.toLowerCase().replace(/\s+/g, '_');
        const newList = [...categories, { ...newCategory, id, icon: 'box' }];
        await handleSave(newList);
        setNewCategory({ name: '', color: '#a7f3d0', iconImage: null });
        setShowAdd(false);
    };

    const deleteCategory = async (id) => {
        if (confirm(t.deleteConfirm || 'Are you sure?')) {
            const newList = categories.filter(c => c.id !== id);
            await handleSave(newList);
        }
    };

    const COLORS = ['#a7f3d0', '#fde68a', '#fbcfe8', '#bae6fd', '#e9d5ff', '#cbd5e1', '#fecaca'];

    return (
        <div style={{ padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
                <h2 style={{ fontSize: '1.5rem', fontWeight: 800 }}>{t.categories || 'Categories'}</h2>
                <button
                    className="brutalist-btn"
                    onClick={() => setShowAdd(!showAdd)}
                    style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                >
                    <Plus size={20} />
                    {t.addCategory || 'Add Category'}
                </button>
            </div>

            {showAdd && (
                <div className="brutalist-card" style={{ padding: '24px', marginBottom: '32px', background: 'var(--color-yellow)' }}>
                    <h3 style={{ marginBottom: '16px', fontWeight: 800 }}>New Category</h3>
                    <div style={{ display: 'flex', gap: '16px', marginBottom: '16px' }}>
                        <input
                            type="text"
                            placeholder="Category Name"
                            value={newCategory.name}
                            onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
                            style={{
                                flex: 1,
                                padding: '12px',
                                border: '2px solid #000',
                                borderRadius: '8px',
                                fontWeight: 700
                            }}
                        />
                        <div style={{ display: 'flex', gap: '8px' }}>
                            {COLORS.map(c => (
                                <button
                                    key={c}
                                    onClick={() => setNewCategory({ ...newCategory, color: c })}
                                    style={{
                                        width: 32, height: 32,
                                        borderRadius: '50%',
                                        background: c,
                                        border: newCategory.color === c ? '2px solid #000' : '2px solid transparent',
                                        cursor: 'pointer'
                                    }}
                                />
                            ))}
                        </div>
                    </div>
                    <div style={{ marginTop: '16px' }}>
                        <label style={{ display: 'block', fontWeight: 700, marginBottom: '8px' }}>Custom Logo (Optional)</label>
                        <input 
                            type="file" 
                            accept="image/*" 
                            onChange={handleImageUpload}
                            style={{ display: 'block', width: '100%', fontSize: '0.9rem' }}
                        />
                        {newCategory.iconImage && (
                            <div style={{ marginTop: '8px', border: '2px solid #000', borderRadius: '8px', width: '48px', height: '48px', overflow: 'hidden' }}>
                                <img src={newCategory.iconImage} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            </div>
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '16px' }}>
                        <button className="brutalist-btn" style={{ background: '#fff' }} onClick={() => setShowAdd(false)}>{t.cancel || 'Cancel'}</button>
                        <button className="brutalist-btn" onClick={addCategory}>{t.save || 'Save'}</button>
                    </div>
                </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '24px' }}>
                {categories.map(cat => (
                    <div key={cat.id} className="brutalist-card" style={{ padding: '20px', position: 'relative' }}>
                        <div style={{
                            width: 12, height: 12, borderRadius: '50%', background: cat.color, border: '2px solid #000',
                            position: 'absolute', top: 12, right: 12
                        }} />
                        <h3 style={{ marginTop: '8px', marginBottom: '16px', fontWeight: 800, fontSize: '1.2rem' }}>{cat.name}</h3>

                        <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
                            <button
                                onClick={() => deleteCategory(cat.id)}
                                style={{
                                    padding: '8px', border: '2px solid #000', borderRadius: '6px',
                                    background: '#ff6b6b', color: '#fff', cursor: 'pointer'
                                }}
                            >
                                <Trash2 size={16} />
                            </button>
                            {/* Edit button placeholder - for MVP simplicty can omit or implement later */}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default CategoryManager;
