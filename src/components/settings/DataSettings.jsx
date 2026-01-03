/*
[INPUT]  ：onExport, onImport, onBackup, t
[OUTPUT] ：Data management UI
[POS]    ：Settings component sub-module
*/
import React from 'react';
import { Database } from 'lucide-react';
import OfflineTagManager from '../OfflineTagManager';

const DataSettings = ({ onExport, onImport, onBackup, t }) => {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Data Management */}
            <div className="brutalist-card" style={{ padding: '24px' }}>
                <h3 style={{ marginBottom: '16px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Database size={20} /> 数据管理
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <button className="brutalist-btn" onClick={() => onExport('xlsx')}>导出 Excel</button>
                    <button className="brutalist-btn" onClick={() => onExport('csv')}>导出 CSV</button>
                    <button className="brutalist-btn" onClick={onImport}>导入数据</button>
                    <button className="brutalist-btn" onClick={onBackup}>创建备份</button>
                </div>
            </div>

            {/* Offline Tags Manager */}
            <OfflineTagManager t={t} />
        </div>
    );
};

export default DataSettings;
