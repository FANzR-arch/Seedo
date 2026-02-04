# 🐛 故障排查与日志指南 (Debug Guide)

## 📌 日志文件位置

程序运行时的所有日志（包括错误、奔溃）将存储在以下标准 Windows 路径：

```
C:\Users\{你的用户名}\AppData\Roaming\com.seedo.desktop\logs\
```

**快速打开方式**：
1. 按 `Win + R` 打开运行。
2. 输入 `%APPDATA%\com.seedo.desktop\logs` 并回车。

## 📝 日志文件说明

*   **seedo-desktop.log**: 最新的运行日志。
*   **seedo-desktop.2026-xx-xx.log**: 历史归档日志（保留最近 5 个）。

## 🔥 如何报告崩溃 (Crash)

如果遇到程序白屏、闪退或无响应，请：

1. 打开日志目录。
2. 找到最新的 `.log` 文件。
3. 搜索关键词 `CRASH OBSERVED` 或 `ERROR`.
4. 将相关日志片段截图或作为附件发送反馈。

---

## 🛠️ 常见问题自查

### 1. 数据库被锁定
> Error: `database is locked`
*   **原因**: 可能开启了多个 Seedo 实例，或者另一个进程正在占用 SQLite 文件。
*   **解决**: 在任务管理器结束所有 `Seedo.exe` 进程后重启。

### 2. AI 复盘失败
> Error: `Please configure AI API Key`
*   **解决**: 进入设置页面，检查 OpenAI/DeepSeek Key 是否正确保存（需要点击保存按钮）。

### 3. 浏览器扩展未连接
> Log: `Failed to start HTTP server`
*   **原因**: 端口 `16123` 被占用。
*   **解决**: 检查是否有其他应用占用了该端口。
