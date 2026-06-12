# 页面与流程

## 系统架构（逻辑）

**单一 Desktop 客户端**：看板与快速入库均为同一 Electron 应用内的页面；CLI 与 Skill 为独立入口，共用内嵌 API。

```mermaid
flowchart LR
  subgraph desktop [MyContext Desktop - 单一 Electron 应用]
    UI[主窗口 React]
    UI --> Overview[概览]
    UI --> Ingest[快速入库]
    UI --> Jobs[任务]
    UI --> Logs[日志]
    UI --> Settings[设置]
    Tray[系统托盘 - 打开/退出]
  end

  subgraph core [内嵌后端]
    API[Local API]
    Queue[任务队列]
    Engine[萃取引擎]
    DB[(SQLite + FTS5)]
  end

  subgraph agent [Agent 入口]
    CLI[CLI]
    Skill[Agent Skill]
  end

  Tray --> UI
  UI --> API
  CLI -->|ingest/explore| API
  Skill -.-> CLI
  API --> Queue --> Engine
  Engine -->|写入 Vault| Obs[Obsidian]
  Engine --> DB
```

## 页面清单

### MyContext Desktop（单一客户端，左侧导航）

| 页面 | 路由 | 用户任务 | 核心信息 | 主要操作 |
| --- | --- | --- | --- | --- |
| **概览** | `/` | 了解知识库全貌 | 对象数、实体数、最近 Job | 跳转任务 |
| **快速入库** | `/ingest` | 拖拽提交资料 | 扫描预览、准入预估 | 确认萃取 |
| **任务** | `/jobs` | 查看进度 | 状态、源路径、耗时 | 重试、详情 |
| **任务详情** | `/jobs/:id` | 排查单次萃取 | 文件清单、日志 | 打开 Vault |
| **日志** | `/logs` | 排错 | LLM 调用记录 | 筛选 |
| **设置** | `/settings` | 配置 | LLM、路径、并发 | 保存、测试 |

> MVP 入库入口：**仅**主窗口「快速入库」页；托盘无紧凑小窗（Q-R4）。

## CLI 命令清单

| 命令 | 用途 | 典型 Agent 场景 |
| --- | --- | --- |
| `mycontext explore "<query>"` | FTS + 图谱扩展，返回 Markdown 上下文包 | 「了解用户关于 Phoenix 项目的背景」 |
| `mycontext ingest <path>` | 提交入库（与浮窗等价） | Agent 帮用户提交新生成的 md |
| `mycontext entity <name>` | 查看单实体及其关系 | 精确查某人/某项目 |
| `mycontext status` | 队列、统计 | 检查是否有未完成萃取 |
| `mycontext config get/set` | 读写在 CLI 侧的配置 | 自动化脚本 |

## 主流程

### 流程 1：主窗口入库（核心）

```mermaid
flowchart TD
  A[拖入文件/文件夹/图片] --> B{类型判断}
  B -->|md/txt| C[扫描 + 准入评分]
  B -->|图片| D[Vision 描述 → md]
  B -->|文件夹| E[递归扫描 md/txt + 结构清单]
  D --> C
  E --> C
  C --> F[展示确认清单]
  F -->|取消| Z[结束]
  F -->|确认| G[创建 Ingestion Job]
  G --> H[后台队列]
  H --> I[逐步 LLM 抽取]
  I --> J[写入 Obsidian 分类目录]
  I --> K[更新 SQLite 图谱]
  J --> L[Job completed]
  K --> L
  L --> M[看板通知]
```

### 流程 2：Agent 探索上下文

```mermaid
flowchart TD
  A[Agent 收到用户问题] --> B[读 Skill: 优先 mycontext explore]
  B --> C[CLI explore keyword]
  C --> D[FTS 精确 + 语义扩展]
  D --> E[图谱扩散 depth=1]
  E --> F[按预算组装 Markdown 包]
  F --> G[返回: 实体 + 关系链 + 文档摘要 + source 链接]
  G --> H[Agent 直接回答/继续任务]
```

### 流程 3：增量更新

```mermaid
flowchart TD
  A[再次 ingest 同路径] --> B[计算 content_hash]
  B --> C{hash 已存在?}
  C -->|是| D[跳过或仅更新 mtime 记录]
  C -->|否| E[重新萃取]
  E --> F[更新 Vault 笔记 + DB 节点]
```

## 关键状态

| 对象 | 状态 | 触发条件 | 可执行操作 |
| --- | --- | --- | --- |
| **Ingestion Job** | pending | 用户确认提交 | 取消 |
| | running | worker 开始处理 | — |
| | completed | 全部文件处理完 | 查看结果、打开 Vault |
| | failed | 异常 / LLM 失败 | 重试 |
| | partial | 部分文件失败 | 重试失败项 |
| **Document** | admitted | 准入评分 ≥ 0.7 | 完整 LLM 抽取 |
| | borderline | 0.3–0.7 | 仅摘要，跳过实体 |
| | dropped | < 0.3 | 不写 Vault；仅 Job 日志记录 |
| **Entity** | active | 写入 Vault + DB | explore 可检索 |
| | merged | 去重合并 | 保留 alias [暂缓] |

## Obsidian 目录布局（已确认）

用户 Obsidian 仓库根：`D:\Obsidian\MyBrain\`（MyContext 不接管整个仓库，只使用 `mycontext/` 子树）

```
D:\Obsidian\MyBrain\
└── mycontext/
    ├── origin-document/          # 源文件区（用户 + 入库复制）
    │   └── …                     # 拖入的外部文件复制到此
    └── Vault/                    # 萃取输出区（系统唯一自动写入目标）
        ├── _index.md
        ├── summaries/
        ├── entities/
        ├── relations/
        └── {category}/
            └── documents/
```

## Vault 内部 IA（`mycontext/Vault/`）

```
{vault_output_path}/
├── _index.md                    # 全局统计与入口
├── summaries/
│   ├── _global-summary.md       # L2 全局摘要
│   └── topic-{name}.md          # L1 主题摘要
├── entities/
│   └── {kind}-{text}.md         # 实体卡片（mention_count ≥ 2）
├── relations/
│   └── _knowledge-graph.md      # 关系总览
└── {category}/                  # 主/副分类目录
    └── documents/
        └── {slug}.md            # 主分类：正文；副分类：wikilink 索引页
```

### 入库路径规则

```mermaid
flowchart TD
  A[用户拖入文件] --> B{已在 origin-document 内?}
  B -->|是| C[直接以该路径为 source_path]
  B -->|否| D[复制到 origin-document/]
  D --> E[source_path = 复制后路径]
  D --> F[original_path = 外部原路径]
  C --> G[LLM 萃取]
  E --> G
  G --> H[写入 Vault/ 下分类目录]
  H --> I[更新 SQLite]
```

**分类规则（MVP，已确认：允许多分类）**

- LLM 输出 `primary_category` + `secondary_categories[]`（0–N 个）
- **主分类**：存放完整 document 正文 + front-matter
- **副分类**：在 `{secondary}/documents/{slug}.md` 生成轻量索引页，内容为 `[[primary_category/documents/slug|标题]]` + 短摘要
- 无法判断主分类时落入 `uncategorized`
- **目录名中文保留**（Q-R5）：不转拼音；写入前替换 `\ / : * ? " < > |` 等非法字符
- SQLite 中 document 节点记录全部 category 标签，供 CLI `explore` 跨分类检索

## 失败与空状态

| 场景 | 行为 |
| --- | --- |
| 空文件夹（无 md/txt） | Job completed，提示「无可萃取文本」 |
| LLM 调用失败 | Job failed，保留日志，可重试 |
| 图片无法理解 | 写入 error 描述，标记 failed 或 borderline |
| Vault 路径不可写 | 提交前 settings 校验，拒绝启动 Job |
| explore 无结果 | 返回空结构 + 建议换关键词 |
