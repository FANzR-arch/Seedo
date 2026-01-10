import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
// Local Bundled Fonts
import '@fontsource/jetbrains-mono'
import '@fontsource/noto-sans-sc'
import './index.css'

import { setupMockElectron } from './mockElectron'
import { tauriAPI } from './tauriAPI'

// Inject Mock API if missing (Dev/Web Mode)
setupMockElectron();

// Always expose tauriAPI for debugging
window.tauriAPI = tauriAPI;
console.log('[Seedo] tauriAPI ready');

// Expose Tauri API for debugging
if (window.__TAURI__) {
    window.tauriAPI = tauriAPI;
    console.log('[Seedo] Tauri API ready. Try: window.tauriAPI.listEvents()');
}

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <ErrorBoundary>
            <App />
        </ErrorBoundary>
    </React.StrictMode>,
)
