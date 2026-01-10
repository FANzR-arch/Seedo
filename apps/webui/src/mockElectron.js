// Mock Data for consistent UI testing
const MOCK_DATA = {
    stats: [
        { process_name: 'Code.exe', total_duration: 3600, category: 'Dev', path: 'C:\\VSCode\\Code.exe' },
        { process_name: 'chrome.exe', total_duration: 1800, category: 'Work', path: 'C:\\Chrome\\chrome.exe' },
        { process_name: 'Spotify.exe', total_duration: 1200, category: 'Entertainment', path: 'C:\\Spotify\\Spotify.exe' }
    ],
    categories: {
        'Dev': 3600,
        'Work': 1800,
        'Entertainment': 1200
    },
    settings: {
        general: { language: 'zh', theme: 'light', autoStart: false },
        behavior: { idleThreshold: 300, minimizeToTray: true }
    },
    hourly: Array(24).fill(0).map((_, i) => ({ hour: i, Dev: i * 60, Work: i * 30, Entertainment: 0 }))
};

export const setupMockElectron = async () => {
    // Check if running in Tauri - use real backend
    if (window.__TAURI__) {
        console.log('[Seedo] Running in Tauri environment');

        // Import tauriAPI dynamically
        const { tauriAPI } = await import('./tauriAPI.js');

        // Create electronAPI adapter that maps to Tauri commands
        window.electronAPI = {
            // Stats
            getTodayStats: async () => tauriAPI.getTodayStats(),
            getStatsByRange: async (range) => tauriAPI.getStatsByRange(range),
            getStatsByDate: async (date) => {
                // Check if date is today
                const today = new Date().toISOString().split('T')[0];
                if (date === today) {
                    return await tauriAPI.getTodayStats();
                }
                // For other dates, return empty (not implemented yet)
                return { stats: [], categories: {}, hourly: [], total: 0 };
            },
            getHeatmapData: async () => ({}),

            // Categories & Settings  
            getCategories: async () => tauriAPI.getCategories(),
            saveCategories: async (cats) => tauriAPI.saveCategories(cats),
            setCategory: async (appOrDomain, categoryId) => tauriAPI.setCategoryRule(appOrDomain, categoryId),
            getOfflineTags: async () => [],
            saveOfflineTags: async () => true,

            getSettings: async () => ({
                general: { topDisplayCount: 10, moreDisplayCount: 20 },
                behavior: { idleThreshold: 300, minimizeToTray: true }
            }),
            saveSettings: async () => true,
            setAutoStart: async () => true,

            // Window Controls
            minimize: () => console.log('minimize'),
            maximize: () => console.log('maximize'),
            close: () => console.log('close'),

            // Events
            onDataUpdate: (cb) => {
                // Poll every 5s for updates
                const interval = setInterval(async () => {
                    const data = await tauriAPI.getTodayStats();
                    cb(data);
                }, 5000);
                return () => clearInterval(interval);
            },
            getAppIcon: async () => null
        };

        return;
    }

    // Check if Electron API exists
    if (window.electronAPI) {
        console.log('[Seedo] Running in Electron, using real backend');
        return;
    }

    console.warn('[Seedo] No backend detected, using Mock Electron API');

    window.electronAPI = {
        // Stats
        getTodayStats: async () => ({
            stats: MOCK_DATA.stats,
            categories: MOCK_DATA.categories,
            hourly: MOCK_DATA.hourly,
            total: 6600
        }),
        getStatsByRange: async (range) => ({
            stats: MOCK_DATA.stats,
            categories: MOCK_DATA.categories,
            trend: [],
            total: 6600
        }),
        getStatsByDate: async (date) => ({
            stats: MOCK_DATA.stats,
            categories: MOCK_DATA.categories,
            hourly: MOCK_DATA.hourly,
            total: 6600
        }),
        getHeatmapData: async () => ({ '2025-01-01': 5000 }),

        // Categories & Settings
        getCategories: async () => [
            { id: 'dev', name: 'Dev', color: '#a7f3d0', icon: 'code' },
            { id: 'work', name: 'Work', color: '#fde68a', icon: 'briefcase' },
            { id: 'entertainment', name: 'Entertainment', color: '#fbcfe8', icon: 'tv' }
        ],
        saveCategories: async () => true,
        getOfflineTags: async () => ['Fitness', 'Reading', 'Meeting'],
        saveOfflineTags: async () => true,

        getSettings: async () => MOCK_DATA.settings,
        saveSettings: async () => true,
        setAutoStart: async () => true,

        // Window Controls
        minimize: () => console.log('minimize'),
        maximize: () => console.log('maximize'),
        close: () => console.log('close'),

        // Events
        onDataUpdate: (cb) => {
            // Simulate live update every 5s
            setInterval(() => {
                cb({ ...MOCK_DATA, total: MOCK_DATA.total + 60 });
            }, 5000);
            return () => { };
        },
        getAppIcon: async () => null // Return null to trigger fallback
    };
};
