/*
[INPUT]  ：t (翻译字典)
[OUTPUT] ：离线标签管理界面，用于配置回归弹窗的快捷标签列表
[POS]    ：设置页面的子组件，管理离线活动标签配置
[DECISION]：标签以字符串数组形式存储，简单高效，满足 MVP 需求
*/
import React, { useState, useEffect } from 'react';
import { Plus, X, Tag } from 'lucide-react';
import { UIcolor } from '../UIcolor';

const OfflineTagManager = ({ t }) => {
    const [tags, setTags] = useState([]);
    const [newTag, setNewTag] = useState('');

    useEffect(() => {
        loadTags();
    }, []);

    const loadTags = async () => {
        if (window.electronAPI) {
            const data = await window.electronAPI.getOfflineTags();
            setTags(data || []);
        }
    };

    const handleSave = async (updatedList) => {
        if (window.electronAPI) {
            await window.electronAPI.saveOfflineTags(updatedList);
            setTags(updatedList);
        }
    };

    const addTag = async () => {
        if (!newTag || tags.includes(newTag)) return;
        const newList = [...tags, newTag];
        await handleSave(newList);
        setNewTag('');
    };

    const deleteTag = async (tagToDelete) => {
        if (confirm(t.deleteConfirm || 'Are you sure?')) {
            const newList = tags.filter(t => t !== tagToDelete);
            await handleSave(newList);
        }
    };

    return (
        <div className="brutalist-card" style={{ padding: '24px', marginTop: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
                <Tag size={24} />
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>{t.offlineTags || 'Offline Tags'}</h3>
            </div>

            <div style={{ display: 'flex', gap: '12px', marginBottom: '20px' }}>
                <input
                    type="text"
                    placeholder={t.newTagPlaceholder || "New Tag (e.g. Gym)"}
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addTag()}
                    style={{
                        flex: 1,
                        padding: '10px 16px',
                        border: `2px solid ${UIcolor.基础色.纯黑}`,
                        borderRadius: '0px',
                        fontWeight: 600,
                        outline: 'none'
                    }}
                />
                <button
                    className="brutalist-btn"
                    onClick={addTag}
                    disabled={!newTag}
                >
                    <Plus size={18} />
                </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                {tags.map(tag => (
                    <div key={tag} style={{
                        display: 'flex', alignItems: 'center', gap: '8px',
                        padding: '6px 14px',
                        background: UIcolor.基础色.纯白,
                        border: `2px solid ${UIcolor.基础色.纯黑}`,
                        boxShadow: `3px 3px 0 ${UIcolor.基础色.纯黑}`,
                        borderRadius: '0px',
                        fontWeight: 700
                    }}>
                        <span>{tag}</span>
                        <X
                            size={14}
                            style={{ cursor: 'pointer', opacity: 0.6 }}
                            onClick={() => deleteTag(tag)}
                        />
                    </div>
                ))}
            </div>
        </div>
    );
};

export default OfflineTagManager;
