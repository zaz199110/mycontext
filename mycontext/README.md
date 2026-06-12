# MyContext

**个人上下文外挂大脑** — 把笔记、文档、图片自动变成可检索的知识图谱，供 Obsidian 阅读、供 AI Agent 查询。

> 本仓库 = 产品代码 [`mycontext/`](./mycontext/) + 规格文档 [`MyContext-workspace/`](./MyContext-workspace/)

---

## 解决什么问题

你有很多 md、txt、截图、文件夹，但：

- Cursor / Claude **读不到**你 Obsidian 里的全部上下文
- 手动整理实体、关系、摘要 **费时且难维护**
- Agent 直接扫 Vault **又慢又容易跑偏**

MyContext 在中间做一层 **自动入库管道**：

```
你的文件 → LLM 萃取（实体 / 关系 / 摘要）→ Obsidian Vault + SQLite 图谱 → Desktop 管理 / CLI 检索
```

**一句话**：提交文件，系统自动写进 Obsidian，Agent 用 `mycontext explore` 查知识，而不是乱翻文件夹。

---

## 核心能力（MVP）

| 能力 | 说明 |
| --- | --- |
| 多格式入库 | md、txt、图片；支持单文件或整个文件夹 |
| LLM 萃取 | 实体、关系、主题、摘要；长文自动分段 |
| 双写输出 | Obsidian `Vault/`（人类阅读）+ SQLite 图谱（机器检索） |
| Desktop 管理 | 概览、入库、任务、日志、设置 |
| CLI / Agent | `mycontext explore`、`ingest`、`status`；见 [Agent Skill](./mycontext/skills/mycontext/SKILL.md) |
| 本地优先 | 数据在本地；API Key 加密存 `%APPDATA%`，不进 Git |

---

## 架构一览

```mermaid
flowchart LR
  subgraph input [输入]
    Files[md / txt / 图片 / 文件夹]
  end
  subgraph app [MyContext 本地]
    Desktop[Electron Desktop]
    API[Fastify API :3721]
    Core[core 萃取引擎]
    DB[(SQLite)]
  end
  subgraph output [输出]
    Vault[Obsidian Vault]
    CLI[CLI explore]
  end
  Files --> Desktop
  Desktop --> API
  API --> Core
  Core --> DB
  Core --> Vault
  CLI --> API
```

- **Desktop** 负责 UI；**API** 以独立 Node 进程运行（避免 Electron 与 SQLite 原生模块冲突）
- **Agent** 通过 CLI 调 API，不直接读 Vault 目录

---

## 快速部署（5 分钟）

### 环境要求

- **Node.js** ≥ 20
- **pnpm** 9（`npm i -g pnpm`）
- **Windows**（当前 MVP 主路径；macOS 理论可用，未充分验证）
- **LLM**：推荐 [MiMo Token Plan](https://platform.xiaomimimo.com/console/plan-manage)（`tp-` 开头 Key，模型 `mimo-v2.5`）

### 安装与启动

```powershell
cd mycontext
pnpm install
pnpm build
pnpm dev
```

浏览器/Electron 窗口打开后：

1. **设置** → 填 LLM Base URL、Model、API Key → **测试 LLM**（显示「连接成功」）
2. **快速入库** → 选择或拖入文件 → **确认入库**
3. **任务** → 等待 `completed`
4. **概览** → 查看文档数 / 实体数

### 仅跑 API（无 Desktop）

```powershell
cd mycontext
pnpm build
node packages/server/dist/index.js
# 健康检查：http://127.0.0.1:3721/health
```

---

## 配置 API Key（三选一）

| 方式 | 适用 |
| --- | --- |
| Desktop **设置页** | 最直观；测试成功可自动保存 |
| 环境变量 `MYCONTEXT_API_KEY` | 脚本 / CI |
| 复制 `dev-key.local.example.ts` → `dev-key.local.ts` | 本地开发（已 gitignore） |

```powershell
$env:MYCONTEXT_API_KEY="tp-your-key"
pnpm setup:local   # 可选：写入 config + 加密 secrets.json
```

**切勿**把真实 Key 提交到 Git。

---

## 默认 LLM（MiMo Token Plan）

| 项 | 值 |
| --- | --- |
| Anthropic 兼容 | `https://token-plan-cn.xiaomimimo.com/anthropic` |
| OpenAI 兼容 | `https://token-plan-cn.xiaomimimo.com/v1` |
| 模型 | `mimo-v2.5`（须小写，支持文本 + 图片） |
| Key 格式 | `tp-xxxxx`（与按量 `sk-` 不可混用） |

---

## 数据落在哪里

| 内容 | 路径（可在设置页修改） |
| --- | --- |
| 原件归档 | `{origin-document}/`（默认 Obsidian 下 `mycontext/origin-document`） |
| 知识输出 | `{vaultOutput}/`（默认 `mycontext/Vault`） |
| 应用配置 | `%APPDATA%\MyContext\config.json` |
| 加密 Key | `%APPDATA%\MyContext\secrets.json` |
| 图谱数据库 | `%APPDATA%\MyContext\mycontext.db` |

---

## CLI 常用命令

在 `mycontext/` 目录、且 Desktop 或 API 已启动时：

```powershell
pnpm cli -- status
pnpm cli -- ingest path\to\note.md
pnpm cli -- jobs list
pnpm cli -- explore 关键词
```

---

## 仓库结构

```
mycontext/
├── apps/desktop/       Electron + React（概览 / 入库 / 任务 / 日志 / 设置）
├── packages/
│   ├── shared/         类型与常量
│   ├── db/             SQLite schema
│   ├── core/           扫描、LLM、Vault、图谱、队列
│   ├── server/         Fastify REST API
│   └── cli/            mycontext 命令行
├── docs/               萃取提示词
├── skills/mycontext/   Cursor Agent Skill
└── test-fixtures/      测试样例
```

---

## 文档

| 文档 | 说明 |
| --- | --- |
| [PRD（MVP 规格）](../MyContext-workspace/prd/PRD.md) | API、管道、Vault 的单一事实来源 |
| [萃取提示词](./docs/prompts.md) | LLM JSON 与 category 扩展 |
| [Agent Skill](./skills/mycontext/SKILL.md) | Agent 如何调用 CLI |

---

## 常见问题

**`better-sqlite3` 编译失败**

```powershell
cd node_modules\.pnpm\better-sqlite3@*\node_modules\better-sqlite3
npm run build-release
```

**测试 LLM 报 401**

- 确认 Key 为 Token Plan 的 `tp-` 格式，且 Base URL 与 [套餐页](https://platform.xiaomimimo.com/console/plan-manage) 一致
- 重启 `pnpm dev`（开发模式会自动重启 API，避免旧进程）

**入库后实体数为 0**

- 看 **任务** 是否 `failed`；**日志** 页查 LLM 报错
- 同一文件 hash 已入库会被跳过，可改内容或换新文件

**Agent 该怎么用**

- 优先 `pnpm cli -- explore <query>`，不要直接 grep Obsidian Vault

---

## License

暂未指定；使用前请自行评估。
