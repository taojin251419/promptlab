# Third-Party Notices

PromptLab（提示词实验室）由独立编写的原创代码与原创模板构成。本文件记录项目实际引入的第三方开源依赖，并对项目参考说明作出合规与事实声明。

## 1. 关于外部参考仓库的说明

需求中列举了若干公开提示词工程项目（如 `prompt-optimizer`、`LangGPT`、`PromptWizard`、`prompts.chat`、`promptfoo`、`prompt-ops`）作为设计思想参考方向。

- **访问声明**：本开发环境未直接拉取或读取上述外部 GitHub 仓库源码。
- **版权合规**：本项目未复制任何上述仓库的代码、核心模板、受保护资源、品牌标识或视觉资产（尤其是采用 AGPL-3.0 许可的项目代码或模板）。
- **原创模板许可**：`lib/templates.ts` 中内置的 32 套模板均为面向 PromptLab 独立编写的原创模板，采用 MIT 许可发布。

## 2. 实际引入的第三方开源软件包

| 软件包 | 用途 | 许可证 |
| :--- | :--- | :--- |
| `next` | React 全栈框架与服务端 API 路由 | MIT |
| `react` / `react-dom` | 前端组件与渲染引擎 | MIT |
| `typescript` | 静态类型系统 | Apache-2.0 |
| `tailwindcss` / `@tailwindcss/postcss` / `@tailwindcss/typography` | 原子化样式与排版引擎 | MIT |
| `zod` | 服务端请求与导入 JSON 的运行时数据校验 | MIT |
| `react-markdown` | XSS 安全的 Markdown 渲染组件（未启用 raw HTML 解析） | MIT |
| `remark-gfm` | GitHub Flavored Markdown（表格、删除线等）支持 | MIT |
| `lucide-react` | 界面功能图标库 | ISC |
| `motion` | 克制的界面路由与交互动效 | MIT |
| `clsx` / `tailwind-merge` / `class-variance-authority` | 样式类名组合工具 | MIT / Apache-2.0 |

> 注：`package.json` 模板初始自带的 `@google/genai` 未在 PromptLab 运行时业务代码中导入或调用；PromptLab 全部运行时 AI 推理均严格仅调用 DeepSeek 官方 API（`https://api.deepseek.com/chat/completions`）。
