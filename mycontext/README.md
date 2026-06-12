# MyContext

个人上下文外挂大脑 — Electron Desktop + 内嵌 API + CLI。

## 文档

| 文档 | 用途 |
| --- | --- |
| [PRD（MVP 开发规格）](../MyContext-workspace/prd/PRD.md) | **实现单一事实来源**：API、管道、Vault、缺口清单 |
| [萃取提示词](./docs/prompts.md) | LLM JSON 与 category 扩展 |
| [Agent Skill](./skills/mycontext/SKILL.md) | Cursor/Claude Agent 调用 CLI 指南 |

## 仓库

```
apps/desktop/       Electron + React（/ /ingest /jobs /logs /settings）
packages/shared/    类型与常量（改接口先改这里）
packages/db/        schema.sql
packages/core/      萃取引擎（scanner / LLM / Vault / graph / jobs）
packages/server/    Fastify API
packages/cli/       mycontext 命令
```

## 开发

```powershell
pnpm install
# 若 better-sqlite3 报错，在 pnpm 目录下编译原生模块：
# cd node_modules\.pnpm\better-sqlite3@*\node_modules\better-sqlite3; npm run build-release

# 三选一配置 API Key（均不会进入 Git）：
# 1. Desktop 设置页填写并测试
# 2. 环境变量：$env:MYCONTEXT_API_KEY="tp-xxxx"
# 3. 复制 dev-key.local.example.ts → dev-key.local.ts 填入 Key 后 build

$env:MYCONTEXT_API_KEY="your-tp-key"
pnpm setup:local   # 可选：写入 config + 加密 secrets.json

pnpm build
pnpm dev          # Electron + 内嵌 API
pnpm cli -- status
pnpm typecheck
```

默认 LLM（Token Plan，多模态 **mimo-v2.5**）：

| 项 | 值 |
| --- | --- |
| Anthropic 兼容 baseUrl | `https://token-plan-cn.xiaomimimo.com/anthropic` |
| OpenAI 兼容 baseUrl | `https://token-plan-cn.xiaomimimo.com/v1` |
| model | `mimo-v2.5`（须小写；`mimo-V2.5` 会报不支持） |
| Key 格式 | `tp-xxxxx`（Token Plan 专用，与按量 `sk-` 不可混用） |
| Key 管理 | [MiMo 控制台 · 套餐管理](https://platform.xiaomimimo.com/console/plan-manage) |

MiMo Token Plan 鉴权使用 `api-key` + `Authorization: Bearer`（见 `packages/core/src/llm/client.ts`）。

文本与图片入库共用同一模型；图片走 Anthropic Messages 的 `image` 块。也可在 Desktop **设置**页填写 Key 并测试连接。

## 默认路径

| 项 | 值 |
| --- | --- |
| origin-document | `D:\Obsidian\MyBrain\mycontext\origin-document` |
| Vault | `D:\Obsidian\MyBrain\mycontext\Vault` |
| API | `http://127.0.0.1:3721` |
| 数据目录 | `%APPDATA%\MyContext\` |

## MVP 实现检查（摘要）

详见 PRD §14。当前已具备：monorepo 全量构建、SQLite schema、Fastify API、Job 管道、Desktop 五页 UI、CLI 基础命令。

详见 PRD §14。Desktop ingest 支持拖拽路径解析（`webUtils.getPathForFile`）、main 侧校验与选择文件/文件夹对话框。
