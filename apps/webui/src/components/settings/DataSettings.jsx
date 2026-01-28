/*
[INPUT]  ：t (Translations)
[OUTPUT] ：Data Management UI (Import/Export/Clear/Backup)
[POS]    ：Settings page sub-component
[DECISION]：使用 t 翻译字典实现中英文切换
*/
import React, { useState } from 'react';
import { Database, FileUp, FileDown, Save } from 'lucide-react';
import { UIcolor } from '../../UIcolor';

import ExportCenter from '../ExportCenter';

const DataSettings = ({ t }) => {
    const [importing, setImporting] = useState(false);

    const handleImport = async () => {
        if (!window.electronAPI) return;
        setImporting(true);
        try {
            const result = await window.electronAPI.importData();
            if (result.canceled) {
                // User canceled
            } else if (result.success) {
                alert(`${t.importSuccessMsg || 'Import Success'}\nCount: ${result.imported}`);
                window.location.reload();
            } else {
                alert(`${t.importFailedMsg}: ${result.error}`);
            }
        } catch (e) {
            alert(`${t.importError}: ` + e.message);
        } finally {
            setImporting(false);
        }
    };

    const handleBackup = async () => {
        if (!window.electronAPI) return;
        const result = await window.electronAPI.createBackup();
        alert(result.success ? (t.backupSuccess || 'Backup Created!') : (t.backupFailed || 'Backup Failed'));
    };

    return (
        <>
            {/* New v4.3 Export Center */}
            <ExportCenter t={t} />

            {/* Legacy Data Management (Import & Backup) */}
            <div className="brutalist-card" style={{ padding: '24px', marginTop: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
                    <Database size={24} />
                    <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>{t.dataManagement}</h3>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

                    {/* Import Section */}
                    <div style={{ padding: '16px', border: `2px dashed ${UIcolor.基础色.灰.六级}`, borderRadius: '0px' }}>
                        <h4 style={{ margin: '0 0 12px 0', fontSize: '1rem' }}>{t.importHistory}</h4>
                        <p style={{ fontSize: '0.9rem', color: 'var(--text-dim)', marginBottom: '16px' }}>
                            {t.importDesc}
                        </p>
                        <button
                            className="brutalist-btn"
                            onClick={handleImport}
                            disabled={importing}
                            style={{ width: '100%', justifyContent: 'center' }}
                        >
                            <FileUp size={18} />
                            {importing ? (t.importing || 'Importing...') : t.selectFileImport}
                        </button>
                    </div>

                    {/* Simple Backup Button */}
                    <button
                        className="brutalist-btn"
                        onClick={handleBackup}
                        style={{ width: '100%', justifyContent: 'center' }}
                    >
                        <Save size={18} />
                        {t.backupDb}
                    </button>
                </div>
            </div>
        </>
    );
};

export default DataSettings;
