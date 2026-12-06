# PromptLab — 提示词实验室 (V2.0 MVP)

> **让每一次提问，都接近专业水平。**

PromptLab 是一套面向大学生、内容创作者、程序员、科研人员及通用 AI 用户的专业提示词工程平台，集 **智能优化工作台、多维诊断、A/B 对照实验室、提示词反向工程、本地变量模板引擎、模板广场与版本化资产管理** 于一体。

---

## 1. 技术架构说明

应用采用 Next.js App Router + TypeScript + Tailwind CSS 全栈架构，所有 AI 推理请求均经过服务端 API 路由，严格遵循职责分离原则：

- **UI 视图层 (`components/views/*`, `components/PromptLabShell.tsx`)**：极简黑白灰 + 克制紫色点缀，支持深色/浅色双主题与桌面端/平板/移动端自适应布局。
- **安全与渲染组件 (`components/SafeMarkdown.tsx`, `components/RadarChart.tsx`, `components/DiffViewer.tsx`, `components/VariablePanel.tsx`)**：基于 `react-markdown`（禁用原生 HTML 注入并过滤危险 URL 协议）安全渲染 Markdown；纯本地变量替换零 API 消耗。
- **领域策略与数据 (`lib/scenarios.ts`, `lib/models.ts`, `lib/templates.ts`, `lib/pricing.ts`, `lib/variables.ts`, `lib/diff.ts`)**：
  - 12 套独立场景优化策略配置（自媒体、长文章、软件开发、Agent、数学、科研、商业、金融、英语、职场、AI 绘画提示词、AI 视频提示词）。
  - 11 类目标模型适配规则（仅优化提示词写法，视觉模型第一阶段仅生成提示词文本）。
  - 32 套原创质量检查模板，覆盖 8 大核心分类。
- **本地存储抽象层 (`lib/storage.ts`)**：定义 `IPromptStorage` 接口，当前实现 `BrowserPromptStorage`（IndexedDB 为主，自动降级 `localStorage`），支持版本历史、一键恢复、JSON/MD/TXT 导出与 Zod 校验导入，为 P2 阶段迁移至云端数据库预留无缝切换能力。
- **服务端安全与 DeepSeek 引擎 (`lib/server/*`, `app/api/*`)**：
  - `lib/server/deepseek.ts`：仅调用 DeepSeek 官方接口 `https://api.deepseek.com/chat/completions`，支持 SSE 流式输出、`stream_options.include_usage` 真实用量统计、请求超时、用户主动取消（`AbortSignal`）、有限退避重试与安全错误归一化；流中断时如实标记 `unknown_interrupted`（用量待核算），严禁伪造为 0 或生成模拟结果。
  - `lib/server/auth.ts`：服务端内测访问控制，支持环境变量 `BETA_ACCESS_CODE` 或首次运行一次性 `scrypt` 哈希初始化，签发 HMAC-SHA256 Bearer 会话令牌（前端仅存内存，不写 `localStorage`）。
  - `lib/server/quota.ts`：服务端频率限制、并发限制、防重复提交、客户端日请求/Token 上限与全站总消耗保护。
  - `lib/validation.ts`：全路由 Zod 参数校验。

---

## 2. DeepSeek API 配置指南

1. 前往 DeepSeek 官方开放平台申请 API Key（官方文档：`https://api-docs.deepseek.com/`）。
2. 复制 `.env.example` 为 `.env.local`（或在部署平台的 Secrets 面板配置环境变量）：

```env
DEEPSEEK_API_KEY="sk-your-deepseek-key"
DEEPSEEK_BASE_URL="https://api.deepseek.com"
DEEPSEEK_MODEL="deepseek-flash"
DEEPSEEK_REASONER_MODEL="deepseek-reasoner"

# 强烈建议在公网部署前设置固定内测口令
BETA_ACCESS_CODE="your-strong-beta-passcode"

MAX_INPUT_LENGTH="6000"
MAX_OUTPUT_TOKENS="2048"
DAILY_REQUEST_LIMIT="60"
DAILY_TOKEN_LIMIT="150000"
SITE_DAILY_TOKEN_LIMIT="1000000"
MAX_CONCURRENT_REQUESTS="3"
```

> 安全红线：`DEEPSEEK_API_KEY` 与 `BETA_ACCESS_CODE` **仅在服务端读取**，切勿添加 `NEXT_PUBLIC_` 前缀。未配置 `DEEPSEEK_API_KEY` 时，服务端将直接返回 HTTP 503 提示，不会生成虚假 AI 响应。

---

## 3. Google AI Studio / Node.js 部署指南

1. 在 AI Studio 或 Cloud Run 的 **Secrets / 环境变量** 中配置 `DEEPSEEK_API_KEY` 与 `BETA_ACCESS_CODE`（及其他可选额度变量）。
2. 安装依赖并执行生产构建：
   ```bash
   npm install
   npm run build
   npm run start
   ```
3. 开发环境监听端口 `3000`。
4. 如需运行自动化测试：
   ```bash
   npx --yes tsx --test tests/promptlab.test.ts
   ```

---

## 4. 已知限制与 P2 正式商业化升级说明

当前版本为 **MVP 内测版（P0 + P1 已完整实现）**，**尚未具备直接对外公开商业售卖条件**：

1. **配额持久化**：当前每日请求数、Token 用量与全站总预算保护采用单实例服务端内存存储，多实例水平扩容或重启后计数会重置。P2 阶段需替换为 Redis + 关系型数据库实现跨实例强一致配额与全站预算熔断。
2. **账号与 HumanText 统一会员体系**：当前采用内测访问口令隔离匿名流量，用户资产仅存浏览器本地（非跨设备云同步）。P2 阶段需接入统一身份认证系统（支持与 HumanText 共享账号与会员权益）、云端资产表（复用 `IPromptStorage` 接口）、服务端用户级额度 ledger、真实支付/订单回调验签、管理后台与服务条款/隐私合规及账号注销数据删除流程。
3. **真实在线 DeepSeek 集成测试**：若当前运行环境未注入真实 `DEEPSEEK_API_KEY`，所有单元/接口测试仅覆盖配置缺失（503）及模拟网络层行为，真实线上推理表现需在注入有效 Key 后进行端到端验收。
