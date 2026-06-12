# 产品定型

## 一句话定位

**MyContext** 是为「重度知识工作者 + AI 协作者」打造的**个人上下文外挂大脑**：通过拖拽或 CLI 提交资料，自动萃取实体与关系，写入 Obsidian 供人浏览、写入本地图谱索引供 Agent 一次查询对齐认知。

## 目标用户

| 用户类型 | 特征 | 核心诉求 | 决策权/影响 |
| --- | --- | --- | --- |
| **主用户**（产品拥有者） | 日常阅读、思考、收集大量 md/笔记/截图；同时使用 Cursor 等 Agent 协作 | 把散落信息变成「可回顾的自我认知」+「Agent 可用的结构化上下文」 | 完全决策 |
| **协作 Agent** | 通过 CLI / Skill 调用 | 用最少工具调用获取与用户对齐的上下文，而非反复 grep/read | 被动消费者 |
| **影响者**（可选） | 未来的「共享上下文」协作者 | [待确认: MVP 是否涉及多人] | 暂无 |

## 核心场景

| 场景 | 触发条件 | 当前做法 | 痛点 | 成功标准 |
| --- | --- | --- | --- | --- |
| **快速入库** | 读完文章、保存截图、整理文件夹 | 手动复制到 Obsidian 或散落各处 | 入库 friction 高，结构化靠自觉 | 拖拽 → 确认 → 后台完成；5 秒内完成提交 |
| **回顾自我** | 想了解「我最近在想什么」 | 翻 Obsidian 笔记或靠记忆 | 笔记平铺，缺少「我-项目-概念」全景 | Obsidian 图谱 + 分类目录 + 全局摘要可浏览 |
| **Agent 对齐** | Agent 需要了解某项目/概念背景 | 用户粘贴大段文字或 Agent 多次搜索 | Token 浪费、上下文不全、易漏关联 | 一条 CLI 命令返回相关实体、关系链、摘要 |
| **增量更新** | 原文件修改或新增资料 | 重复手动整理 | 旧笔记与源文件脱节 | hash 变更自动识别，可重新萃取 |
| **运维监控** | 想知道萃取是否在跑、跑了多少 | 无统一视图 | 黑盒、无法排错 | 看板展示对象/实体数、任务状态、日志 |

## 产品形态

| 组件 | 形态 | 说明 |
| --- | --- | --- |
| **MyContext Desktop** | 单一 Electron 客户端 | 内嵌 API；主窗口含概览/入库/任务/日志/设置；托盘仅打开/退出 |
| CLI | 随应用安装的命令行工具 | `mycontext ingest` / `explore` / `status` 等，调同一 API |
| Agent Skill | Cursor/Claude Skill 文档 | 教 Agent 何时、如何调用 CLI |
| 存储 | Obsidian Vault + SQLite | 双写：人类可读 Markdown + 机器可查询图谱 |
| 萃取引擎 | 本地后台服务 | 队列消费、LLM 调用、写入双存储 |

## 核心数据对象

| 对象 | 定义 | 示例 |
| --- | --- | --- |
| **Ingestion Object（入库对象）** | 用户一次提交的单位 | 一个文件夹 / 一个 md 文件 / 一张图片 |
| **Document** | 标准化后的可萃取文档 | 转换后的 md + front-matter |
| **Entity** | 萃取出的命名实体 | person、project、concept、tool… |
| **Relation** | 实体间关系 | WORKS_ON、REFERENCES、RELATED_TO… |
| **Category** | 萃取时生成的分类 | 「AI 工程」「个人成长」 |
| **Extraction Job** | 一次萃取任务 | pending → running → completed / failed |

## 差异化价值

| 对比 | 传统笔记 / Obsidian 纯手动 | 纯 RAG 向量库 | MyContext |
| --- | --- | --- | --- |
| 结构化 | 靠用户自觉打 tag/link | 无显式关系 | 自动实体 + 关系 + 分类 |
| Agent 友好 | 需多次 read/search | 模糊相似度检索 | 图谱 explore 一次返回 |
| 人类友好 | 已有 Obsidian 习惯 | 通常无图谱 UI | 原生 Obsidian 消费 |
| 溯源 | 不一定保留源路径 | 常丢失来源 | 强制 source_path 链路 |
| 成本 | 人力高 | embedding + 向量库 | 本地 SQLite；LLM 仅萃取时调用 |
