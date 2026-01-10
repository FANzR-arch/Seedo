/*
[INPUT]  ：t (Translations), settings (Current Settings)
[OUTPUT] ：Data Management UI (Import/Export/Clear/Backup)
[POS]    ：Settings page sub-component
*/
import React, { useState } from 'react';
import { Database, FileUp, FileDown, Trash2, Save, AlertTriangle } from 'lucide-react';
import { UIcolor } from '../../UIcolor';

const DataSettings = ({ t }) => {
    const [importing, setImporting] = useState(false);

    const handleImport = async () => {
        if (!window.electronAPI) return;
        setImporting(true);
        try {
            const result = await window.electronAPI.importData();
            if (result.canceled) {
                // User canceled, do nothing
            } else if (result.success) {
                alert(`Import Successful!\nImported: ${result.imported}\nSkipped (Duplicate): ${result.skipped}`);
                // Refresh logic if needed (e.g. reload window)
                window.location.reload();
            } else {
                alert(`Import Failed: ${result.error || result.message}`);
            }
        } catch (e) {
            alert('Import Error: ' + e.message);
        } finally {
            setImporting(false);
        }
    };

    const handleExport = async (format) => {
        if (!window.electronAPI) return;
        const result = await window.electronAPI.exportData(format);
        if (result.success) {
            alert(t.exportSuccess || 'Export Successful!');
        } else if (!result.canceled) {
            alert('Export Failed: ' + result.error);
        }
    };

    const handleBackup = async () => {
        if (!window.electronAPI) return;
        const result = await window.electronAPI.createBackup();
        alert(result.success ? (t.backupSuccess || 'Backup Created!') : (t.backupFailed || 'Backup Failed'));
    };

    return (
        <div className="brutalist-card" style={{ padding: '24px', marginTop: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
                <Database size={24} />
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>{t.dataManagement || 'Data Management'}</h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

                {/* Import Section */}
                <div style={{ padding: '16px', border: `2px dashed ${UIcolor.基础色.灰.六级}`, borderRadius: '0px' }}>
                    <h4 style={{ margin: '0 0 12px 0', fontSize: '1rem' }}>{t.importData || 'Import History'}</h4>
                    <p style={{ fontSize: '0.9rem', color: 'var(--text-dim)', marginBottom: '16px' }}>
                        Import historical data from <b>Tai</b> or <b>Seedo</b> (CSV/Excel). Duplicates will be skipped automatically.
                    </p>
                    <button
                        className="brutalist-btn"
                        onClick={handleImport}
                        disabled={importing}
                        style={{ width: '100%', justifyContent: 'center' }}
                    >
                        <FileUp size={18} />
                        {importing ? 'Importing...' : (t.importButton || 'Select File to Import')}
                    </button>
                    <div style={{ marginTop: '8px', fontSize: '0.8rem', color: 'var(--text-dim)' }}>
                        Supported: .xlsx, .csv
                    </div>
                </div>

                {/* Export / Backup Row */}
                <div style={{ display: 'flex', gap: '16px' }}>
                    <button
                        className="brutalist-btn"
                        onClick={() => handleExport('xlsx')}
                        style={{ flex: 1, justifyContent: 'center' }}
                    >
                        <FileDown size={18} />
                        Export Excel
                    </button>
                    <button
                        className="brutalist-btn"
                        onClick={handleBackup}
                        style={{ flex: 1, justifyContent: 'center' }}
                    >
                        <Save size={18} />
                        Backup DB
                    </button>
                </div>

                {/* Clear Data (Danger Zone) - Placeholder for now */}
                {/* 
                <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #eee' }}>
                    <button className="brutalist-btn" style={{ width: '100%', borderColor: 'red', color: 'red', justifyContent: 'center' }}>
                         <Trash2 size={18} />
                         Clear All Data
                    </button>
                </div> 
                */}
            </div>
        </div>
    );
};

export default DataSettings;
