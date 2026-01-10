/*
[INPUT]  ：None
[OUTPUT] ：Application information UI
[POS]    ：Settings component sub-module
*/
import React from 'react';

const AboutSettings = () => {
    return (
        <div className="brutalist-card" style={{ padding: '24px', textAlign: 'center' }}>
            <h2 style={{ fontSize: '2rem', fontWeight: 800, marginBottom: '8px' }}>SEEDO</h2>
            <p style={{ color: 'var(--text-dim)', marginBottom: '24px' }}>时间种子 · 点滴记录，皆为成长的养分</p>
            <p style={{ marginBottom: '8px' }}>版本号 v3.9 (Phase 9)</p>
            <div style={{ marginTop: '24px' }}>
                <a href="https://github.com" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-primary)', textDecoration: 'none', fontWeight: 700 }}>
                    开源 · GitHub
                </a>
            </div>
        </div>
    );
};

export default AboutSettings;
