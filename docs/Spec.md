# Tech Spec - Seedo

## 1. 技术栈选择
- **框架**: Electron (考虑到跨平台潜力及成熟的 Node.js 系统 API 访问)。
- **前端**: React + Vite (快速开发，生态丰富)。
- **样式**: Vanilla CSS (极简设计，高性能)。
- **数据库**: SQLite (通过 `better-sqlite3`，本地持久化首选)。
- **底层通信**: `node-ffi-rs` 或 `powershell` 调用 (由于用户要求低占用，我们优先使用 Node.js 直接调用 Windows API)。

## 2. 模块划分
- **Main Process (后台监控)**:
    - `Tracker`: 轮询活跃窗口，包含 **Idle Detection** 及 **System Media State** 检查。
    - `Database`: 动态连接到用户指定的 SQLite 文件；执行 `VACUUM` 维护性能。
    - `AutoLauncher`: 处理 Windows 注册表/开机启动项。
    - `ConfigManager`: 管理用户自定义的数据库路径、黑名单、标签。
    - `Tray`: 系统托盘图标管理（双击唤起主窗口，右键退出）。
- **Renderer Process (数据面板)**:
    - `Dashboard`: 柱状图展示。
    - `Settings`: 管理黑名单和自定义标签。

## 3. 数据结构草案
### `activities` 表
- `id`: INTEGER PRIMARY KEY
- `process_name`: STRING (如 chrome.exe)
- `window_title`: STRING
- `start_time`: TIMESTAMP
- `end_time`: TIMESTAMP
- `duration`: INTEGER (秒)

## 4. 性能策略
- **轮询频率**: 默认 5 秒一次。
- **内存优化**: 渲染进程仅在用户查看界面时运行，后台监控仅依靠主进程，保持最小脚印。

## 5. 测试与验证点
- 切换窗口是否立即识别。
- 重启应用数据是否连续。
- 黑名单是否生效。
