# Tai 1.5.0.6 深度审计与复刻计划

> **审计对象**: Tai v1.5.0.6 (.NET Framework 4.8 / WPF)  
> **审计时间**: 2026-01-02  
> **目标**: 将 Tai 的核心能力 1:1 复刻进 Seedo v3.0

## 1. 核心架构对比 (Architecture)

| 特性 | Tai (参考对象) | Seedo (当前状态) | Seedo v3.0 目标 |
| :--- | :--- | :--- | :--- |
| **技术栈** | C# / WPF / .NET | Electron / React / Node.js | **保持 Electron (跨平台优势)** |
| **数据存储** | SQLite (`Data/data.db`) | JSON (`data/db.json`) | **保持 JSON** (够用且易读，百万级以下无需 SQLite) |
| **图标管理** | 本地缓存 (`AppIcons/*.png`) | 无 (依赖 React 即时加载) | **[复刻]** 本地 PNG 缓存系统 |
| **监测方式** | 句柄轮询 + 浏览器插件(推测) | PowerShell 轮询 | **[增强]** 增加 URL 识别能力 |

## 2. 功能复刻清单 (Feature Gap Analysis)

### ✅ 已具备 (Ready)
- [x] **应用时长追踪**: 核心记录能力已对齐。
- [x] **离座检测**: `IsSleepWatch` (Tai) vs `get_idle_time.ps1` (Seedo)。
- [x] **数据导出**: Tai 采用 NPOI 导出 Excel; Seedo v3.0 已规划 `exceljs` 支持。
- [x] **主题切换**: Tai 支持自定义色值; Seedo 支持 Light/Dark/Natural 预设。

### ⚠️ 需增强 (To Be Improved)
- **忽略清单 (Ignore List)**:
    - Tai: `AppConfig.json` 中定义 `IgnoreProcessList`。
    - Seedo: 目前仅硬编码过滤，需在 UI 中提供“右键 -> 忽略此应用”功能。
- **关联图标 (Associated Icons)**:
    - Tai: `AppIcons` 文件夹缓存了所有历史软件图标。
    - Seedo: 目前仅显示部分系统图标，需实现 `PowerShell Icon Extractor`。

### ❌ 待攻克 (Missing - Targeted for Replication)
- **网站追踪 (Web Tracking)**:
    - Tai: 记录具体 URL (如 Bilibili, Github)。
    - Seedo: 目前仅记录 Browser 进程。
    - **规划**: 将通过 PowerShell 的 API (UIAutomation) 尝试获取浏览器地址栏信息，实现对 Chrome/Edge 的支持。

- **白名单/黑名单模式 (Filter System)**:
    - Tai: 支持忽略特定应用或仅记录特定应用。
    - **规划**: 在 `tracker.js` 中实现完整的过滤逻辑，并在 UI 设置页增加管理入口。

- **应用关联 (App Association)**:
    - Tai: 能够识别进程及其对应的描述（如 `code.exe` -> `Visual Studio Code`）。
    - **规划**: 利用 PowerShell `Get-Process` 获取 `MainWindowTitle` 和 `Description` 进行更友好的展示。

## 3. 复刻执行路线 (Roadmap)

我们将按照以下顺序将 Tai 的能力“移植”到 Seedo：

### Phase 3.1: 视觉资产复刻 (Visual Assets)
- **目标**: 实现 Tai 的 `AppIcons` 机制。
- **动作**: 编写 PowerShell 脚本，自动将检测到的 `.exe` 图标提取为 PNG，存入 `/public/icons/cache/`。

### Phase 3.2: 数据互通复刻 (Data Interop)
- **目标**: 兼容 Tai 的数据格式。
- **动作**:
    1. 完善 XLSX 导出，表头与 Tai 保持一致。
    2. (可选) 编写 `import_tai_db.js`，支持直接读取 Tai 的 `data.db` (SQLite) 迁移数据。

### Phase 3.3: 交互细节复刻 (UX Refinement)
- **目标**: 补全忽略名单管理。
- **动作**: 在“活动清单”中增加“忽略”选项，写入 `db.json` 的 `settings.blacklist`。

## 4. 技术难点与解决方案 (Technical Challenges & Solutions)

从 C#/.NET (Tai) 复刻到 Electron/Node.js (Seedo)，本质是**原生性能 vs 跨平台灵活性**的挑战。

### 4.1 图标提取的“性能墙”
- **难点**: 
    - Tai 可直接调用 Windows API 获取 `HICON` 内存句柄并在 UI 渲染，零 IO。
    - Electron 无法直接使用系统句柄，必须将图标**保存为物理文件 (PNG/JPG)** 后再加载，涉及 `磁盘写入 -> 浏览器读取`，有显著延迟。
    - 频繁启动 PowerShell 进程 (`Spawn`) 会消耗大量 CPU (约 30-50ms/次)。
- **解决方案**:
    - **队列缓冲 (Queue Buffer)**: 建立提取队列，同一时间只运行一个 PS 实例，避免瞬间卡顿。
    - **持久化缓存 (Persistent Cache)**: 既然必须写盘，就建立永久的 `process_name -> icon_path` 映射，第二次启动应用时**零延迟**。
    - **占位符策略**: 首次识别时显示默认图标，后台提取完成后静默刷新，不阻塞 UI。

### 4.2 网站追踪的“高消耗”
- **难点**: 
    - 浏览器出于隐私保护，不再将 URL直接显示在窗口标题栏。
    - 获取 URL 必须使用 **UI Automation (Accessibility API)**，这是一个极其昂贵的操作。如果在主循环中每秒轮询，CPU 占用率会飙升至 10-20%。
- **解决方案**:
    - **条件触发 (Conditional Polling)**: *仅当* 检测到 `Window Title` 发生变化 *且* 进程为浏览器时，才由子进程单次调用 UI Automation 获取 URL。
    - **多级降级**: 优先匹配窗口标题 -> 失败后尝试 UI Automation -> 再失败则仅记录 "Browsing"。

### 4.3 长时运行的内存泄漏
- **难点**: 
    - Node.js 的垃圾回收机制在长期大对象（如数万条记录的数组）驻留时可能导致内存缓慢增长。
    - Tai (C#) 的结构体在内存控制上更紧凑。
- **解决方案**:
    - **每天重启 (Soft Re-launch)**: 检测到系统休眠恢复或跨天时，自动重置渲染进程的数据状态。
    - **流式写入**: 导出 Excel 时使用 Stream 而非将整个 JSON 读入内存。

### 4.4 总结
虽然 Electron 在“微操”系统 API 上不如 .NET 直接，但通过 **"异步脚本桥接 (PowerShell Bridge)" + "激进缓存"** 策略，完全可以达到甚至超越 Tai 的视觉响应速度（因为 React 的 UI 渲染上限更高）。
