/*
[INPUT]  ：AppHandle, Connection
[OUTPUT] ：DbManager 初始化、连接、种子数据
[POS]    ：db 模块核心 — 数据库生命周期管理
[DECISION]：init() 在 new() 时自动调用，确保表结构和种子数据始终就绪
*/
use super::*;

impl DbManager {
    /// 创建 DbManager 实例
    /// 功能：根据 Tauri AppHandle 获取 AppData 路径，初始化 SQLite 数据库
    /// 输入：Tauri AppHandle
    /// 输出：DbManager 实例
    /// 常见错误：AppData 目录不存在 → 自动创建；数据库文件损坏 → panic
    pub fn new(app: &AppHandle) -> Self {
        let app_dir = app.path().app_data_dir().expect("failed to get app data dir");
        let path = app_dir.join("seedo.db");
        if !app_dir.exists() {
            std::fs::create_dir_all(&app_dir).expect("failed to create app data dir");
        }

        let manager = Self {
            path: path.to_string_lossy().to_string()
        };
        manager.init().expect("failed to init db");
        manager
    }

    #[cfg(test)]
    pub(crate) fn new_for_test(path: String) -> Self {
        let path_buf = std::path::PathBuf::from(&path);
        if let Some(parent) = path_buf.parent() {
            if !parent.exists() {
                std::fs::create_dir_all(parent).expect("failed to create test db dir");
            }
        }

        let manager = Self { path };
        manager.init().expect("failed to init test db");
        manager
    }

    /// 获取数据库连接
    /// 功能：打开 SQLite 文件并返回连接
    /// 输入：无
    /// 输出：rusqlite::Connection
    /// 常见错误：文件被锁定 → 返回 Err
    pub(crate) fn connect(&self) -> Result<Connection> {
        Connection::open(&self.path)
    }

    /// 初始化数据库表结构
    /// 功能：创建所有必要表、索引，执行迁移，播种默认数据
    /// 输入：无
    /// 输出：Ok(()) 或错误
    /// 常见错误：SQL 语法错误 → 返回 Err；迁移失败 → 返回 Err
    pub fn init(&self) -> Result<()> {
        let mut conn = self.connect()?;

        // 事件表
        conn.execute(
            "CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source TEXT NOT NULL,
                start_ts INTEGER NOT NULL,
                end_ts INTEGER NOT NULL,
                app_or_domain TEXT NOT NULL,
                title TEXT NOT NULL,
                url TEXT,
                path TEXT,
                page_type TEXT DEFAULT 'unknown',
                is_redacted INTEGER DEFAULT 0,
                created_at INTEGER DEFAULT (cast(strftime('%s','now') as int))
            )",
            [],
        )?;

        // 兼容旧数据库的列迁移
        let _ = conn.execute("ALTER TABLE events ADD COLUMN path TEXT", []);
        let _ = conn.execute("ALTER TABLE events ADD COLUMN page_type TEXT DEFAULT 'unknown'", []);

        // 索引
        let _ = conn.execute("CREATE INDEX IF NOT EXISTS idx_events_start_ts ON events(start_ts DESC)", []);
        let _ = conn.execute("CREATE INDEX IF NOT EXISTS idx_events_source_start_ts ON events(source, start_ts DESC)", []);
        let _ = conn.execute("CREATE INDEX IF NOT EXISTS idx_events_app_domain ON events(app_or_domain, start_ts DESC)", []);
        let _ = conn.execute("CREATE INDEX IF NOT EXISTS idx_events_redacted ON events(is_redacted, start_ts DESC)", []);

        // 分类表
        conn.execute(
            "CREATE TABLE IF NOT EXISTS categories (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                color TEXT NOT NULL,
                icon TEXT,
                icon_type TEXT DEFAULT 'emoji',
                icon_value TEXT DEFAULT '📦'
            )",
            [],
        )?;
        
        // 默认分类
        conn.execute(
            "INSERT OR IGNORE INTO categories (id, name, color, icon_type, icon_value) 
             VALUES ('Unclassified', '未分类', '#94a3b8', 'emoji', '📦')",
            [],
        )?;
        conn.execute(
            "INSERT OR IGNORE INTO categories (id, name, color, icon_type, icon_value) 
             VALUES ('Offline', '离座活动', '#9CA3AF', 'emoji', '⏸️')",
            [],
        )?;
        
        // 分类规则表
        conn.execute(
            "CREATE TABLE IF NOT EXISTS category_rules (
                app_or_domain TEXT PRIMARY KEY,
                category_id TEXT NOT NULL,
                is_user_defined INTEGER DEFAULT 1,
                FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
            )",
            [],
        )?;

        // 设置表
        conn.execute(
            "CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at INTEGER DEFAULT (cast(strftime('%s','now') as int))
            )",
            [],
        )?;
        
        // 清理孤立规则
        conn.execute("DELETE FROM category_rules WHERE category_id NOT IN (SELECT id FROM categories)", [])?;
        
        // 离线标签表
        conn.execute(
            "CREATE TABLE IF NOT EXISTS offline_tags (
                id TEXT PRIMARY KEY,
                label TEXT NOT NULL,
                emoji TEXT NOT NULL,
                color TEXT NOT NULL,
                is_builtin INTEGER DEFAULT 0,
                created_at INTEGER DEFAULT (cast(strftime('%s','now') as int))
            )",
            [],
        )?;

        // 执行版本迁移
        crate::migration::upgrade_db(&mut conn)?;

        // 播种默认数据
        self.seed_default_rules(&conn)?;
        self.seed_offline_tags(&conn)?;
        
        Ok(())
    }

    /// 播种默认分类规则（仅在无系统规则时执行）
    /// 功能：为常见应用设置默认分类映射
    /// 输入：数据库连接引用
    /// 输出：Ok(()) 或错误
    /// 常见错误：分类不存在 → 自动创建
    pub fn seed_default_rules(&self, conn: &Connection) -> Result<()> {
        let count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM category_rules WHERE is_user_defined = 0", [], |row| row.get(0)
        ).unwrap_or(0);
        
        if count == 0 {
            let defaults = vec![
                ("Code.exe", "开发"), ("idea64.exe", "开发"), ("devenv.exe", "开发"), ("WindowsTerminal.exe", "开发"),
                ("cursor.exe", "开发"), ("git.exe", "开发"), ("node.exe", "开发"), 
                ("chrome.exe", "工作"), ("msedge.exe", "工作"), ("Slack.exe", "工作"), ("Teams.exe", "工作"), ("Zoom.exe", "工作"),
                ("Lark.exe", "工作"), ("Feishu.exe", "工作"), ("WeChat.exe", "工作"), ("DingTalk.exe", "工作"),
                ("Spotify.exe", "娱乐"), ("steam.exe", "娱乐"), ("Discord.exe", "社交"),
                ("PotPlayerMicro64.exe", "娱乐"), ("VLC.exe", "娱乐")
            ];

            let mut stmt = conn.prepare(
                "INSERT INTO category_rules (app_or_domain, category_id, is_user_defined) 
                 VALUES (?1, ?2, 0)
                 ON CONFLICT(app_or_domain) DO NOTHING"
            )?;

            for (name, cat) in defaults {
                conn.execute(
                    "INSERT INTO categories (id, name, color, icon_type, icon_value) 
                     VALUES (?1, ?1, '#cbd5e1', 'emoji', '📦')
                     ON CONFLICT(id) DO UPDATE SET name=excluded.name",
                    params![cat]
                )?;
                stmt.execute(params![name, cat])?;
            }
        }
        Ok(())
    }

    /// 播种默认离线标签（仅在无标签时执行）
    /// 功能：创建休息、会议、吃饭等内置离线活动标签
    /// 输入：数据库连接引用
    /// 输出：Ok(()) 或错误
    /// 常见错误：无
    pub fn seed_offline_tags(&self, conn: &Connection) -> Result<()> {
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM offline_tags", [], |row| row.get(0)).unwrap_or(0);
        
        if count == 0 {
            let defaults = vec![
                ("rest", "休息", "🛌", "#a7f3d0"),
                ("meeting", "会议", "💬", "#fbcfe8"),
                ("food", "吃饭", "🍽️", "#fde68a"),
                ("exercise", "健身", "🏃", "#bfdbfe"),
                ("phone", "手机", "📱", "#fef3c7"),
                ("thinking", "思考", "💡", "#e0e7ff"),
                ("commute", "通勤", "🚗", "#cbd5e1"),
                ("study", "学习", "📚", "#d8b4fe"),
            ];

            let mut stmt = conn.prepare(
                "INSERT INTO offline_tags (id, label, emoji, color, is_builtin) 
                 VALUES (?1, ?2, ?3, ?4, 1)"
            )?;

            for (id, label, emoji, color) in defaults {
                stmt.execute(params![id, label, emoji, color])?;
            }
        }
        Ok(())
    }
}
