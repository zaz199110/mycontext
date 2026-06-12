# MyContext MVP 开发规格

> 面向实现的单一事实来源。历史 shaping 见 `../shaping/`，本文仅保留 MVP 必做项。

| 版本 | v0.1 MVP |
| 状态 | 可开发 |
| 代码仓 | `mycontext/` |

---

## 1. 产品边界

**做什么**：提交 md/txt/图片/文件夹 → 萃取实体与关系 → 写 Obsidian `Vault/` + SQLite 索引 → Desktop 管理 + CLI `explore`。

**不做**：SaaS、多用户、Word/PDF、embedding、文件夹 watch、紧凑入库小窗、改 `mycontext/` 外目录。

---

## 2. 仓库与模块

```
mycontext/
├── apps/desktop/       # Electron Main + React（5 页）
├── packages/
│   ├── shared/         # 类型、常量、DTO → 前后端共用
│   ├── db/             # schema.sql、initDatabase()
│   ├── core/           # 入库管道、Admission、LLM、Vault、explore
│   ├── server/         # Fastify REST
│   └── cli/            # mycontext 命令
└── skills/mycontext/   # Agent Skill
```

**实现归属**

| 模块 | 路径 | 职责 |
| --- | --- | --- |
| 扫描/复制 | `core/scanner/` | 递归收集、复制到 origin-document、size/hash 检查 |
| 准入 | `core/admission/` | 启发式评分 |
| LLM | `core/llm/` | OpenAI 兼容 fetch；Vision；长文分段 |
| 萃取 | `core/extract/` | 实体/关系/摘要/分类；幻觉过滤 |
| Vault | `core/vault/` | 写 md、wikilink、实体卡、摘要 |
| 图谱 | `core/graph/` | nodes/edges/FTS 写入 |
| 队列 | `core/queue/` | JobRunner，concurrency 1–3 |
| explore | `core/explore/` | FTS + 图谱扩散 + 输出预算 |

---

## 3. 路径与配置

### 3.1 Obsidian 目录

```
D:\Obsidian\MyBrain\
└── mycontext\
    ├── origin-document\    # 原件（外部提交时复制到此）
    └── Vault\              # 系统唯一自动写入区
```

### 3.2 应用数据

| 文件 | 路径 |
| --- | --- |
| 配置 | `%APPDATA%\MyContext\config.json` |
| API Key（密文） | `%APPDATA%\MyContext\secrets.json` |
| SQLite | `%APPDATA%\MyContext\mycontext.db` |

### 3.3 config.json 结构

与 `@mycontext/shared` 的 `AppConfig` 一致（camelCase）：

```json
{
  "llm": { "baseUrl": "https://api.openai.com/v1", "model": "gpt-4o" },
  "paths": {
    "originDocument": "D:\\Obsidian\\MyBrain\\mycontext\\origin-document",
    "vaultOutput": "D:\\Obsidian\\MyBrain\\mycontext\\Vault"
  },
  "queue": { "concurrency": 1 },
  "server": { "port": 3721 }
}
```

- API Key **不在** config.json；`secrets.json` 用 AES-256-GCM，密钥 = 机器 ID + 应用盐（无用户主密码）。
- 常量见 `shared/src/index.ts`：`MAX_*_FILE_BYTES`、`EXPLORE_*`、`ENTITY_CARD_MIN_MENTIONS`。

### 3.4 已锁定业务规则

| 规则 | 行为 |
| --- | --- |
| dropped | 不写 Vault；仅 Job / job_files 记录 |
| hash 不变 | 跳过 LLM，`skipped` |
| hash 变 | 重新萃取，**覆盖** Vault 同 slug |
| category 目录 | **中文保留**；`sanitizeCategoryDir()` 替换非法路径字符 |
| 单文件上限 | 文本/图片各 **10MB**；超限 `skipped` + `file_too_large` |
| 长文 | Vault **1 篇**；LLM **内部分段**后合并实体/关系/摘要 |
| 实体卡 | `mention_count ≥ 2` 才写 `Vault/entities/` |

---

## 4. Desktop（单一应用）

| 路由 | 页面 | 必做功能 |
| --- | --- | --- |
| `/` | 概览 | `GET /api/stats` |
| `/ingest` | 快速入库 | 拖拽 → scan → 确认 → submit |
| `/jobs` | 任务列表 | `GET /api/jobs`、重试 |
| `/jobs/:id` | 任务详情 | files、admission、日志、打开 Vault |
| `/logs` | 日志 | `GET /api/logs` |
| `/settings` | 设置 | config、test-llm、Vault 骨架初始化 |

托盘 MVP：**打开** / **退出**（无紧凑窗）。

拖拽需 Electron IPC 解析 Windows `file.path`（renderer 当前为 stub）。

---

## 5. HTTP API

Base：`http://127.0.0.1:{port}`，仅 localhost，无鉴权。

### 5.1 端点

| Method | Path | 说明 |
| --- | --- | --- |
| GET | `/health` | `{ ok: true }` |
| GET | `/api/stats` | `StatsResponse` |
| POST | `/api/ingest/scan` | 预扫描 |
| POST | `/api/ingest/submit` | 创建 Job |
| GET | `/api/jobs` | `?status=&limit=` |
| GET | `/api/jobs/:id` | Job + job_files |
| POST | `/api/jobs/:id/retry` | 重试 failed |
| POST | `/api/jobs/:id/cancel` | 取消 pending |
| GET | `/api/logs` | `?jobId=&level=` |
| GET | `/api/config` | 脱敏配置 |
| PUT | `/api/config` | 写配置 |
| POST | `/api/config/test-llm` | 测试连接 |
| GET | `/api/explore` | `?q=&depth=1&budget=24000` |

### 5.2 请求/响应

**POST /api/ingest/scan**

```json
{ "paths": ["D:\\tmp\\note.md"] }
```

```json
{
  "files": [{
    "path": "D:\\tmp\\note.md",
    "willCopy": true,
    "sourceType": "file",
    "admission": "admitted",
    "score": 0.85,
    "skipReason": null
  }],
  "summary": { "total": 1, "toCopy": 1, "admitted": 1, "borderline": 0, "dropped": 0, "skipped": 0 }
}
```

`skipReason` 枚举：`file_too_large` | `hash_unchanged` | `unsupported_type` | `null`

**POST /api/ingest/submit**

```json
{ "paths": ["D:\\tmp\\note.md"], "confirm": true }
```

→ `{ "jobId": "uuid" }`

**GET /api/explore?q=Phoenix**

→ `ExploreResponse`（`markdown` 字段供 CLI stdout）

---

## 6. 入库管道

```
submit → Job(pending)
  → 复制外部文件到 origin-document（冲突: {name}-{hash8}{ext}）
  → 逐文件: size检查 → hash检查 → admission
  → admitted/borderline: LLM 萃取 → Vault + graph
  → dropped: 仅写 job_files
  → Job(completed|partial|failed)
```

**Job 状态**：`pending` → `running` → `completed` | `failed` | `partial` | `cancelled`

**文件状态**：`pending` → `done` | `skipped` | `error`

---

## 7. Admission Gate

| 信号 | 权重 |
| --- | --- |
| word_count | 1.0（<50 扣分，500–5000 加分） |
| has_structure | 1.5 |
| metadata_quality | 1.5 |
| content_density | 1.0 |

| 总分 | admission | LLM |
| --- | --- | --- |
| ≥ 0.7 | admitted | 实体 + 关系 + 摘要 + 分类 |
| 0.3–0.7 | borderline | 仅摘要 |
| < 0.3 | dropped | 无 |

---

## 8. LLM 萃取

**提示词模板**：`mycontext/docs/prompts.md`（基于 local-memory-wiki，含 category 扩展）

### 8.1 三步 + 合并

1. **实体** → 过滤：`entity.text` 必须在对应段原文中存在  
2. **关系** → 需 `evidence`  
3. **摘要+分类** → 长文时在合并实体后执行 **一次** 终稿

### 8.2 长文内部分段

- 触发：单文件 token 估计超过模型上下文安全阈值（实现时配置，建议留 30% 给输出）  
- 切分：优先 `#` / `##`；否则固定字符窗 + 重叠  
- 输出：仍 **1** 个 `Vault/{category}/documents/{slug}.md`

### 8.3 萃取 JSON Schema（摘要步骤）

```json
{
  "short_summary": "string",
  "detailed_summary": "string",
  "primary_category": "AI 工程",
  "secondary_categories": ["个人成长"],
  "key_decisions": ["string"],
  "key_dates": ["string"],
  "key_people": ["string"]
}
```

实体/关系 schema 同 local-memory-wiki 提示词文件。

---

## 9. Vault 输出

### 9.1 目录结构

```
Vault/
├── _index.md
├── summaries/_global-summary.md, topic-{name}.md
├── entities/{kind}-{text}.md          # mention_count ≥ 2
├── relations/_knowledge-graph.md
└── {primary_category}/documents/{slug}.md
    {secondary_category}/documents/{slug}.md   # wikilink 索引页
```

### 9.2 文档 front-matter

```yaml
---
mycontext_version: 1
job_id: "{uuid}"
source_path: "D:/Obsidian/MyBrain/mycontext/origin-document/note.md"
original_path: "D:/Downloads/note.md"   # 外部拖入时有
source_type: file | image
content_hash: "{sha256前16位}"
ingested_at: "2026-06-11T12:00:00Z"
primary_category: "AI 工程"
secondary_categories: ["个人成长"]
admission: admitted
entities: [{ kind: person, text: "张三" }]
short_summary: "..."
---
```

### 9.3 副分类索引页

```markdown
---
mycontext_version: 1
kind: category_index
canonical: "[[AI 工程/documents/note|note]]"
---

# note

[[AI 工程/documents/note|查看正文]]

> {short_summary}
```

### 9.4 Job 完成后

- 更新 `summaries/topic-*.md`、`_global-summary.md`、`_index.md`、`_knowledge-graph.md`

---

## 10. SQLite

权威 DDL：`mycontext/packages/db/schema.sql`

**node kinds**：`document`, `person`, `organization`, `project`, `concept`, `tool`, `date`, `location`, `event`, `topic`

**edge kinds**：`WORKS_ON`, `BELONGS_TO`, `USES`, `DECIDES`, `RELATED_TO`, `REFERENCES`, `PART_OF`

**待补**：~~`nodes_fts` 与 `nodes` 同步 trigger~~（已在 schema.sql）

---

## 11. explore

1. FTS `nodes_fts` → top 5  
2. 从命中节点沿 `edges` 扩散 `depth=1`，最多 20 nodes  
3. 组装 Markdown，上限 `EXPLORE_CHAR_BUDGET`（24000）  
4. CLI 只输出 `markdown` 字段  

输出模板见 §5.2 / Skill 文档。

---

## 12. CLI（MVP 必实现）

```bash
mycontext explore "<query>"     # 首选；stdout = markdown
mycontext ingest <path...>      # 等同 UI submit
mycontext status                # JSON stats
mycontext jobs list             # GET /api/jobs
mycontext jobs get <id>
mycontext jobs retry <id>
mycontext config get [key]
mycontext config set <key> <json>
```

Desktop 未运行 → stderr：`MyContext 未运行。请先启动 MyContext Desktop。` → exit 1

---

## 13. 验收标准

| ID | 标准 |
| --- | --- |
| AC-1 | 主窗口：拖拽 → scan 预览 → submit → jobs 可见进度 |
| AC-2 | Vault 出现分类文档 + wikilink 可跳转 |
| AC-3 | `mycontext explore` 返回相关 Markdown（≤30s） |
| AC-4 | 同 hash 不重复调 LLM |
| AC-5 | test-llm 成功 |
| AC-6 | 外部文件复制到 origin-document；front-matter 含双路径 |
| AC-7 | mention≥2 有 entity 卡 |
| AC-8 | >10MB 文件 scan 阶段标记 `file_too_large` |

---

## 14. 默认实现约定（已确认）

以下约定为 MVP **默认实现**，代码以 `@mycontext/shared` 与 PRD 为准。

| 项 | 约定 |
| --- | --- |
| **node id** | `sha256(kind + ":" + name + ":" + slug).slice(0, 16)` → `shared/src/ids.ts` `nodeId()` |
| **edge id** | `sha256(sourceId + ":" + targetId + ":" + kind).slice(0, 16)` → `edgeId()` |
| **content_hash** | `sha256(文件内容).slice(0, 16)` → `contentHash()` |
| **document slug** | 源文件名 stem（`fileSlug()`）；Vault 已存在同路径时加 `-{hash8}` 后缀 |
| **LLM 内部分段阈值** | 估算输入 token > 模型 context 的 **70%** 时触发；优先按 `#` / `##` 切，否则定长窗 + 重叠 |
| **Vision 请求** | OpenAI 兼容 `chat/completions`；`content` 数组含 `{ type: "text" }` + `{ type: "image_url", image_url: { url: "data:image/...;base64,..." } }`；与文本共用 `baseUrl` / `model` / Key |
| **Job 进度** | MVP **轮询** `GET /api/jobs/:id`；不做 SSE/WebSocket |
| **文件夹结构清单** | 写入 `Vault/uncategorized/documents/_folder-{jobId}.md`（仅结构树 + 源路径，不走 LLM 实体萃取） |
| **origin 复制冲突** | `{stem}-{hash8(sourcePath)}{ext}` |

---

## 15. 实现缺口与进度

| 优先级 | 项 | 状态 | 位置 |
| --- | --- | --- | --- |
| P0 | FTS sync triggers | ✅ | `db/schema.sql` |
| P0 | ids / contentHash / fileSlug | ✅ | `shared/src/ids.ts` |
| P0 | secrets AES 加解密 | ✅ | `core/config/secrets.ts` |
| P0 | walk + copy + size/hash | 🔧 | `core/scanner/` |
| P0 | admission 评分 | 🔧 | `core/admission/score.ts` |
| P0 | LLM client + 分段合并 | ⬜ | `core/llm/`, `core/extract/` |
| P0 | Vault writer | ⬜ | `core/vault/` |
| P0 | graph indexer | ⬜ | `core/graph/` |
| P0 | JobRunner 完整管道 | ⬜ | `core/queue/job-runner.ts` |
| P0 | explore FTS+图谱 | ⬜ | `core/explore/` |
| P0 | API jobs/logs/config | ⬜ | `server/` |
| P0 | Desktop 拖拽 + 五页接线 | ⬜ | `apps/desktop/` |
| P0 | CLI jobs/config | ⬜ | `cli/bin.ts` |

**实现顺序**：M1 → M2 → M3 → M4 → M5 → M6（见上表自上而下）。

---

## 16. 开发命令

```powershell
cd mycontext
pnpm install
pnpm dev          # Electron + API
pnpm cli -- status
pnpm typecheck
```

类型与常量以 `packages/shared/src/index.ts` 为准；改接口时 **先改 shared，再改 server/core/cli/desktop**。
