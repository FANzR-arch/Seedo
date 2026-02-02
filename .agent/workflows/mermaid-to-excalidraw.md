---
description: "将 Markdown 中的 Mermaid 图表转换为 Excalidraw 源文件，以便进行手绘风格美化和替换。"
---

<!--
[INPUT]  ：Markdown 文件中的 Mermaid 代码块
[OUTPUT] ：对应的 Excalidraw 源文件 (.excalidraw) 和图片 (.png)
[POS]    ：.agent/workflows, 本地辅助工作流
[DECISION]：将图表转换流程标准化，支持“先代码后设计”的工作流
-->

# Mermaid to Excalidraw Workflow

此工作流用于帮助用户将文档中的标准 Mermaid 代码块转换为 Excalidraw 文件。
这允许用户先用代码快速绘图，然后转换为 Excalidraw 进行“高颜值”美化，最后导出图片替换原文。

## 1. 环境准备 (Workspace Preparation)

1.  **确定目标文件**：
    -   获取用户当前活动的 Markdown 文件路径。
    -   确定该文件所在的 `docs` 目录（如果没有，则以文件所在目录为准）。

2.  **创建目录结构**：
    -   在文档同级目录下确保存在以下文件夹：
        -   `src_mermaid/` (存放提取出的 .mmd 源码)
        -   `src_excalidraw/` (存放生成的 .excalidraw 文件)
        -   `image/excalidraw/` (用于存放用户最终导出的图片)

## 2. 提取与生成 (Extraction & Generation)

1.  **扫描 Markdown 文件**：
    -   读取文件内容。
    -   正则匹配所有的 ` ```mermaid ... ``` ` 代码块。

2.  **处理每个图表**：
    -   **命名**：尝试从代码块上方的标题 (`### Title` 或 `#### Title`) 或注释 (`<!-- id: name -->`) 中推断文件名。如果无法推断，使用 `diagram_1`, `diagram_2` 等命名。
    -   **保存源码**：将 Mermaid 代码写入 `src_mermaid/[filename].mmd`。
    -   **创建绘图文件**：创建一个标准空的 Excalidraw JSON 文件写入 `src_excalidraw/[filename].excalidraw`。
        -   *Empty Template*:
            ```json
            {
              "type": "excalidraw",
              "version": 2,
              "source": "https://excalidraw.com",
              "elements": [],
              "appState": {
                "gridSize": null,
                "viewBackgroundColor": "#ffffff"
              },
              "files": {}
            }
            ```

## 3. 用户指引 (User Guidance)

向用户输出清晰的操作步骤：

1.  **打开文件**：在 VS Code 中打开生成的 `src_excalidraw/[filename].excalidraw` 文件。
2.  **导入图表**：
    -   打开对应的 `.mmd` 文件复制 Mermaid 代码。
    -   在 Excalidraw 中使用 `Command Palette` (F1) -> `Excalidraw: Insert Mermaid Diagram`。
    -   或者直接粘贴代码 (如果插件支持)。
3.  **美化与导出**：
    -   调整配色、手绘风格。
    -   点击右上角导出为 PNG/SVG。
    -   **保存路径**：`image/excalidraw/[filename].png`。

## 4. 链接替换 (Link Replacement)

当用户确认图片已准备好后（再次触发或在对话中确认）：

1.  **扫描图片目录**：检查 `image/excalidraw/` 下的文件。
2.  **替换源码**：
    -   回到原始 Markdown 文件。
    -   将原始的 Mermaid 代码块替换为图片链接：
        `![[filename]](./image/excalidraw/[filename].png)`
3.  **清理文件名**（可选）：如果导出的文件名包含特殊字符，进行重命名和清理。
