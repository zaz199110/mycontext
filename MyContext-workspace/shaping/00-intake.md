# 输入材料

| 项目 | 内容 |
| --- | --- |
| 产品名 | MyContext |
| 产品类型 | 个人上下文管理系统 |
| 创建日期 | 2026-06-11 |

## 用户原始想法

### 核心价值

把用户提供的信息萃取成**结构化实体与关系**，抽象出「用户是谁、在干什么、掌握哪些知识」的**外挂大脑**。把每天思考、获取的信息显化、结构化，一方面帮助用户回顾和了解自己，另一方面让协作 Agent 更容易与用户对齐认知和上下文。

### 产品组成

1. **管理后台 & 看板客户端**（人看）— 知识概貌、配置、日志
2. **浮窗客户端**（人用）— 拖拽文件夹/文档/图片，快速触发萃取
3. **CLI**（Agent 用）— 独立可用，以 Skill 形式提供使用教学

### 萃取规则

| 输入类型 | 处理方式 |
| --- | --- |
| Markdown / txt | 直接萃取文档内容 |
| 图片 | 先理解图片内容，生成描述性文档再萃取 |
| 文件夹 | 抽取文件结构，仅萃取 md/txt 纯文本 |
| 输出 | 单独保存在 Obsidian 仓库，可溯源到原始资料位置 |

### 消费方式

- **人类**：Obsidian 关系图谱 + 分类目录浏览
- **Agent**：CLI 按关键词串联所有相关知识（一次调用返回结构化上下文，而非多次搜索）

### 交互要点

- 看板：对象数（一次萃取提交 = 一个对象）、实体数、萃取历史/日志；配置 LLM（base_url、model_name、KEY）、Obsidian 仓库路径
- 浮窗：拖拽 → 确认 → 后台萃取
- Obsidian 仓库按**萃取时生成的分类**存放，不平铺
- CLI 对 Agent 友好，配套 Skill 文档

## 已有材料

| 材料 | 路径 | 借鉴要点 |
| --- | --- | --- |
| local-memory-wiki | `MyContext-docs/local-memory-wiki/` | 准入评分、content_hash 去重、实体/关系/摘要抽取、Obsidian Vault 结构、幻觉防护、分批断点续传 |
| CodeGraph 拆解 | `MyContext-docs/learn-from-codeGraph.md` | SQLite+FTS5 索引、Node/Edge 图谱、一次 explore 替代多次搜索、增量同步、自适应输出预算、Agent 指令设计 |

## 参考材料取舍

### 从 local-memory-wiki 保留

- **Admission Gate**：廉价启发式评分，LLM 只处理高价值内容
- **content_hash 去重**：同内容不重复萃取
- **三步 LLM 抽取**：实体 → 关系 → 摘要
- **幻觉防护**：实体必须在原文中可验证
- **Obsidian 输出结构**：documents / entities / summaries / relations + wikilink
- **层级摘要**：L0 原文 → L1 主题 → L2 全局
- **front-matter 溯源**：source_path、converted_at 等

### 从 local-memory-wiki 暂缓或简化

- cronjob 定时批处理 → MVP 改为看板队列 + 手动/后台 worker
- Word/PDF 转换 → MVP 仅 md/txt/图片；PDF/Word 列入暂缓
- 大文档集（>100）专用协议 → MVP 简化为队列 + 进度条

### 从 CodeGraph 保留

- **SQLite + FTS5** 作为 Agent 查询层（Obsidian 为人类视图，DB 为机器视图）
- **Node / Edge 模型**：note、concept、person、project 等 + references、works_on 等关系
- **`context explore <keyword>`**：一次调用返回相关知识子图 + 摘要
- **增量同步**：文件 hash / mtime 变更检测
- **输出预算控制**：单次 CLI 返回控制在 Agent 可读范围内（~24K 字符量级）
- **Skill 内嵌 CLI 使用指南**：明确工具选型与反模式

### 从 CodeGraph 不适用

- tree-sitter AST 确定性提取（个人知识以 LLM 抽取为主，辅以 Markdown 结构解析）
- 框架路由识别、callback 合成边等代码专用逻辑
