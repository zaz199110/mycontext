# MVP 范围

## 做（MVP 必须有）

### 萃取引擎

- [ ] 支持输入：**单个 md/txt**、**单个图片**、**文件夹**（递归扫描，仅 md/txt）
- [ ] 图片：Vision LLM → 生成描述性 md → 走文本萃取流程
- [ ] 文件夹：输出结构清单 + 逐文件萃取
- [ ] **Admission Gate**（启发式评分，低价值文件降级或跳过 LLM）
- [ ] **content_hash 去重**，已处理且未变更则跳过
- [ ] LLM 三步抽取：实体 → 关系 → 摘要（含幻觉防护）
- [ ] **自动分类**：萃取时生成 1 个主 category + 0–N 个副 category；主分类存正文，副分类存 wikilink 索引页指向正文
- [ ] **溯源 front-matter**：source_path（origin-document 内路径）、original_path（外部来源时）、source_type、ingested_at、content_hash、job_id

### 存储双写

- [ ] **Obsidian 双目录输出**（见 Q5）：
  - 源文件区 `mycontext/origin-document/` — 入库原件
  - 萃取区 `mycontext/Vault/` — **仅此处**自动写入：
  - `{category}/documents/` — 文档
  - `entities/` — 实体卡片（**仅 mention_count ≥ 2** 生成独立页；单次出现的实体仍写入 DB 与 front-matter）
  - `relations/` — 关系总览
  - `summaries/` — 主题摘要 + 全局摘要
  - `_index.md` — 统计索引
- [ ] **SQLite + FTS5** 索引：nodes、edges、files、ingestion_jobs 表；供 CLI 查询

### 人类入口（MVP 齐发）

- [ ] **MyContext Desktop（单一 Electron 应用）**
  - 主窗口 5 页：概览 / **快速入库** / 任务 / 日志 / 设置
  - 托盘：打开主窗口 / 退出（**无**紧凑入库小窗）
- [ ] **CLI** + **Agent Skill**

### 任务系统

- [ ] 异步队列：pending → running → completed / failed
- [ ] 失败可重试；日志可回看

## 暂缓（V1.1+）

- Word / PDF / docx 转换入库（local-memory-wiki 已有脚本可复用）
- cron 定时批处理 / 夜间自动跑队列
- 大文档集（>100 文件）优先级协议与分批 cron
- Obsidian 双向同步（Vault 内手工编辑 → 回写 DB）
- 多 Vault / 多用户 / 权限
- MCP Server 封装（CLI 先行，MCP 可后做）
- embedding 混合检索（MVP 用 FTS + 图谱）
- 「影响分析」：`impact` 命令（改某概念后哪些笔记需更新）
- 飞书 / Notion 等在线源 API 拉取
- OCR 扫描版 PDF
- 托盘紧凑入库小窗、全局快捷键（Q-R4：MVP 不做）
- 主题摘要 L2 全局摘要的定时合并（MVP 可在每批 job 完成后触发）

## 不做（本期明确排除）

- 云端 SaaS 多租户服务
- 替代 Obsidian 自带编辑器
- 纯向量 RAG 作为主检索路径（FTS + 图谱优先）
- 自动修改用户原始源文件
- 未经确认的自动删除 Obsidian 笔记
- 代码仓库 AST 级图谱（那是 CodeGraph 领域，非本产品 MVP）

## 成功指标

| 指标 | 定义 | MVP 目标 | 数据来源 |
| --- | --- | --- | --- |
| 入库摩擦 | 从拖拽到提交成功 | ≤ 5 秒 | 浮窗埋点 / 日志 |
| 萃取完成率 | completed / total jobs | ≥ 95% | jobs 表 |
| Agent 查询效率 | explore 一次返回可用上下文 | 用户主观「不用反复粘贴」 | 自用验证 |
| 溯源完整率 | 每篇 document 有 source_path | 100% | Vault 校验 |
| 幻觉实体率 | 无法在原文找到的实体占比 | < 5% | 抽检 + 防护日志 |
| 重复萃取率 | 同 hash 重复 LLM 调用 | 0% | processed_hashes |

## MVP 技术边界（已确认）

| 层级 | 决策 |
| --- | --- |
| 应用形态 | **单一 Electron Desktop**：看板 + 入库同一主窗口；CLI + Skill 独立入口 |
| CLI | 随应用安装，调用同一 localhost API；独立 Skill 供 Agent 使用 |
| 检索 | **FTS5 + 图谱扩散**，不做 embedding |
| LLM | 用户自配 OpenAI 兼容 API（base_url + model + key） |
| Vision | **与文本 LLM 共用**同一 base_url / model / key（不单独配置 Vision） |
| API Key | **本地加密文件**存储于应用数据目录 |
| 交付节奏 | **三端齐发**（看板 + 浮窗 + CLI + Skill 同版 MVP） |
| LLM 并发 | **默认 1**，Settings 可调 **1–3** |
