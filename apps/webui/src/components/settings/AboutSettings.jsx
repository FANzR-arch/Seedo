/*
[INPUT]  ：None
[OUTPUT] ：展示应用名称、版本号及 GitHub 源码仓库链接
[POS]    ：设置页 (Settings.jsx) 的“关于”子组件
[DECISION]：版本号升至 3.9.1，显式指引用户前往开源仓库。
*/
import React from 'react';

const AboutSettings = () => {
    return (
        <div className="brutalist-card" style={{ padding: '24px', textAlign: 'center' }}>
            <h2 style={{ fontSize: '2rem', fontWeight: 800, marginBottom: '8px' }}>SEEDO</h2>
            <p style={{ color: 'var(--text-dim)', marginBottom: '24px' }}>时间种子 · 点滴记录，皆为成长的养分</p>
            <p style={{ marginBottom: '8px' }}>版本号 v3.9.1 (Phase 9)</p>
            <div style={{ marginTop: '24px' }}>
                <a href="https://github.com/FANzR-arch/20260110_Seedo_v2" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-primary)', textDecoration: 'none', fontWeight: 700 }}>
                    开源 · GitHub
                </a>
            </div>
        </div>
    );
};

export default AboutSettings;
