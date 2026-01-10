// Mock Data for consistent UI testing
const MOCK_DATA = {
    stats: [
        { process_name: 'Code.exe', total_duration: 3600, category: 'dev', path: 'C:\\VSCode\\Code.exe' },
        { process_name: 'chrome.exe', total_duration: 1800, category: 'work', path: 'C:\\Chrome\\chrome.exe' },
        { process_name: 'Spotify.exe', total_duration: 1200, category: 'entertainment', path: 'C:\\Spotify\\Spotify.exe' }
    ],
    categories: {
        'dev': 3600,
        'work': 1800,
        'entertainment': 1200
    },
    settings: {
        general: { language: 'zh', theme: 'light', autoStart: false },
        behavior: { idleThreshold: 300, minimizeToTray: true }
    },
    hourly: Array(24).fill(0).map((_, i) => ({ hour: i, dev: i * 60, work: i * 30, entertainment: 0 }))
};


export const setupMockElectron = async () => {
    // Check if running in Tauri - test by attempting import
    let isTauri = false;
    try {
        await import('@tauri-apps/api');
        isTauri = true;
        console.log('[Seedo] Running in Tauri environment');
    } catch {
        console.log('[Seedo] Not in Tauri, checking for Electron...');
    }

    if (isTauri) {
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
            minimize: () => tauriAPI.minimize(),
            maximize: () => tauriAPI.maximize(),
            close: () => tauriAPI.close(),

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
        getCategories: async () => {
            const stored = localStorage.getItem('seedo-mock-categories');
            if (stored) return JSON.parse(stored);
            return [
                { id: 'dev', name: 'Dev', color: '#a7f3d0', icon: 'code', iconType: 'emoji', iconValue: '💻' },
                { id: 'work', name: 'Work', color: '#fde68a', icon: 'briefcase', iconType: 'emoji', iconValue: '💼' },
                { id: 'entertainment', name: 'Entertainment', color: '#fbcfe8', icon: 'tv', iconType: 'emoji', iconValue: '🎮' }
            ];
        },
        saveCategories: async (cats) => {
            localStorage.setItem('seedo-mock-categories', JSON.stringify(cats));
            return true;
        },
        setCategory: async (appOrDomain, categoryId) => {
            console.log(`[Mock] setCategory: ${appOrDomain} -> ${categoryId}`);
            return true;
        },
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
