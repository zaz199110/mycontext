# 定型摘要记录

> 每次用户确认后，把摘要追加到本文件末尾，不覆盖历史版本。

---

## v1 · 2026-06-11 · 用户确认

### 产品定位

**MyContext** 是为「重度知识工作者 + AI 协作者」打造的个人上下文外挂大脑：拖拽或 CLI 提交资料，自动萃取实体与关系，Obsidian 供人浏览，SQLite 图谱供 Agent 一次查询对齐认知。

### 目标用户

- **主用户**：日常收集 md/截图/文件夹，并用 Cursor 等 Agent 协作
- **协作 Agent**：通过 CLI + Skill 消费结构化上下文

### 核心场景

1. 浮窗拖拽 → 确认 → 后台萃取
2. Obsidian 图谱 + 分类目录回顾自我认知
3. `mycontext explore <关键词>` Agent 对齐
4. 看板监控任务、实体数、日志与 LLM 配置

### 核心价值

- 对人：显化、结构化日常思考与资料
- 对 Agent：图谱 + FTS 一次返回，替代多次搜索
- 对信任：每条知识可溯源到 `source_path`

### MVP 范围

**做**：md/txt/图片/文件夹萃取；Admission Gate + hash 去重；实体/关系/摘要；Obsidian + SQLite 双写；**Electron 一体三端齐发**（看板 + 浮窗 + CLI + Skill）；异步任务队列

**暂缓**：Word/PDF、embedding 检索、cron 批处理、文件夹 watch、MCP Server、多用户

**不做**：云端 SaaS、纯向量 RAG 主路径、改用户源文件、代码 AST 图谱

### 主流程

提交 → 扫描准入 → 队列 LLM 抽取 → 写入 Obsidian（主/副分类）+ SQLite → Agent `explore` 查询

### 关键规则（含本次确认）

| 决策项 | 结论 |
| --- | --- |
| 交付节奏 | **三端齐发** |
| 技术栈 | **Electron 一体**（内嵌 API + 看板 + 托盘浮窗） |
| 实体卡片 | **mention_count ≥ 2** 才生成独立 entity 页 |
| 分类 | **多分类**：主分类存正文，副分类 wikilink 索引 |
| CLI 检索 | **FTS + 图谱扩散**，不做 embedding |

### 待确认问题（进入 PRD 前可选澄清）

- ~~Q2~~：✅ Vision 与文本 LLM **不分开**配置
- Q5：Vault 与源文件路径关系（见下方 v1.1 说明）
- ~~Q8~~：✅ API Key **本地加密文件**
- Q9：LLM 并发默认值（见下方 v1.1 说明）

---

## v1.1 · 2026-06-11 · 部分决策更新

| 决策项 | 结论 |
| --- | --- |
| Vision 配置 | 与文本 LLM **共用** base_url / model / key |
| API Key 存储 | **本地加密文件**（应用数据目录） |
| Vault 路径 (Q5) | ✅ **双目录**：`origin-document/` 存原件，`Vault/` 仅存萃取结果 |
| LLM 并发 (Q9) | ✅ **默认 1**，Settings 可调 **1–3** |

### Obsidian 目录（Q5）

```
D:\Obsidian\MyBrain\mycontext\
├── origin-document\    # 源文件区（入库复制 / 用户手动放置）
└── Vault\              # 萃取输出（系统唯一自动写入目标）
```

- 外部拖入 → 复制到 `origin-document/` → 萃取 → 写入 `Vault/`
- front-matter：`source_path` + 可选 `original_path`
- Obsidian 打开 `MyBrain` 即可同时看原件与图谱

---

## v1.2 · 2026-06-11 · 定型闭合

全部待确认项已决策，**可进入 PRD / 技术方案**。

| 决策项 | 结论 |
| --- | --- |
| Vision 配置 | 与文本 LLM **共用** base_url / model / key |
| API Key 存储 | **本地加密文件** |
| Obsidian 目录 | `mycontext/origin-document/` + `mycontext/Vault/` |
| LLM 并发 | **默认 1**，用户可配 **1–3** |

### 客户端统一（2026-06-11）

看板与上传入库均为 **MyContext Desktop 同一应用** 内不同页面；不再作为两个客户端产品。

### PRD 决策（2026-06-11）

| 项 | 结论 |
| --- | --- |
| Q-R1 dropped 归档 | **不留** Vault 索引；仅在 Job 日志 / 任务详情可见 |
| Q-R2 hash 变更 | **覆盖** Vault 同 slug 文档，更新 DB（不新建版本） |
| Q-R3 API Key | **机器派生密钥**加密 secrets.json，启动自动解密，无需主密码 |
| Q-R4 紧凑小窗 | **MVP 不做**；入库仅主窗口「快速入库」页；托盘仅打开/退出 |
| Q-R5 category 目录 | **中文保留**；仅替换 Windows 路径非法字符 |
| Q-R6 文件上限 | 文本 **10MB** / 图片 **10MB**；超限拒绝、不自动拆分 |
| Q-R6 长文策略 | Vault **1 篇**；LLM **内部分段**萃取后合并 |

### 默认实现约定（2026-06-11，已写入 PRD §14）

node/edge/content id 规则、slug、LLM 70% 分段、Vision OpenAI 格式、Job 轮询、文件夹清单路径等均已确认。

### 定型状态

✅ **PRD 决策已全部闭合，可进入 M1 开发**
