# 🔄 Seedo 自动更新机制 (Auto-Updater Logic)

> 本文档解释 Seedo 如何在没有昂贵的代码签名证书的情况下，实现基于 GitHub Releases 的半自动更新机制。

## 1. 核心原理
Tauri 的更新机制依赖于两个组件：
1.  **更新源 (Update Source)**: 一个静态的 JSON 文件，告诉应用最新版本是多少。
2.  **发布库 (Release Repository)**: 存放实际 `.exe/.msi` 安装包的地方（这里使用 GitHub Releases）。

由于我们没有 EV 代码签名证书（Code Signing Certificate），更新流程如下：
*   **检测**：应用启动时，读取 `latest.json`。
*   **提示**：若发现新版本，弹窗提示用户。
*   **下载**：用户点击更新，应用会自动下载并运行新安装包。
*   **覆盖**：新安装包覆盖旧版本。

## 2. 架构图解

```mermaid
graph LR
    A[Seedo Desktop App] -->|Query Version| B[GitHub Pages (latest.json)]
    B -- Returns v4.4.0 --> A
    A -- Prompt User --> C{User Accepts?}
    C -- Yes --> D[Download .exe from GitHub Releases]
    D --> E[Run Installer (Overwrite)]
    C -- No --> F[Ignore]
```

## 3. 实现步骤（开发者侧）

每次发布新版本（如 v4.4.0）时，你需要：

1.  **构建**：运行 `npm run tauri build` 生成新的 `.exe`。
2.  **提取签名**：虽然没有 Windows 证书，但 Tauri 需要一个私钥（`TAURI_PRIVATE_KEY`）来签名 JSON，确保更新源不被篡改。
    *   构建时 Tauri 会生成 `app.x64.exe.sig`（签名文件）。
3.  **上传**：
    *   将 `.exe` 上传到 GitHub Releases。
    *   更新 `latest.json` 文件（需托管在 GitHub Pages 或 Gist 上），填入新的版本号、下载链接和签名内容。

## 4. 用户侧体验

1.  Seedo 启动。
2.  右下角弹窗：“发现新版本 v4.4.0 - 修复了若干 Bug”。
3.  点击“立即更新”。
4.  下载进度条跑完后，自动重启应用。
5.  ⚠️ **注意**：由于没有购买 Windows 签名，下载后的安装包可能会再次触发 Windows SmartScreen 的蓝色/红色拦截窗口。这是已知限制，需用户手动点击“仍要运行”。

## 5. 配置文件 (tauri.conf.json)

未来启用更新时，需在 `plugins` 字段添加：

```json
"plugins": {
  "updater": {
    "active": true,
    "endpoints": [
      "https://your-username.github.io/seedo-updater/latest.json"
    ],
    "dialog": true,
    "pubkey": "YOUR_TAURI_PUBLIC_KEY_HERE"
  }
}
```
