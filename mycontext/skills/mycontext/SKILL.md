---
name: mycontext
description: >-
  Query the user's personal knowledge graph via local CLI. Use when you need
  background on the user's projects, concepts, or people, or when the user
  mentions MyContext / 我的上下文 / 入库的资料. Requires MyContext Desktop running.
  Always prefer `mycontext explore` over reading Obsidian Vault files directly.
---

# MyContext CLI

本地个人上下文外挂大脑。数据在 Obsidian `mycontext/Vault/` + SQLite；Agent 通过 CLI 查询，**不要**直接遍历 Vault。

## 前置条件

1. **MyContext Desktop 已启动**（内嵌 API，默认 `http://127.0.0.1:3721`）
2. 验证：`mycontext status` 返回 JSON；失败则提示用户启动 Desktop

## 命令（MVP）

| 命令 | 用途 |
| --- | --- |
| `mycontext explore "<query>"` | **首选**。FTS+图谱，stdout 输出 Markdown 上下文包 |
| `mycontext ingest <path...>` | 提交文件/文件夹入库（等同 UI「快速入库」） |
| `mycontext status` | 统计与最近任务（JSON） |
| `mycontext jobs list` | 任务列表 |
| `mycontext jobs get <id>` | 任务详情 |
| `mycontext jobs retry <id>` | 重试失败任务 |

配置读写（少用）：`mycontext config get [key]` / `mycontext config set <key> <json>`

## 工作流

```
用户问题涉及历史项目/概念/决策
  → mycontext explore "完整中文短语，如 Phoenix 项目背景"
  → 阅读 stdout Markdown
  → 基于返回内容回答（含 source_path 时可引用来源）
```

**不要**：

- 用 `Read`/`grep` 扫 `D:\Obsidian\MyBrain\mycontext\Vault\` 代替 explore
- 对同一主题链式多次 explore 拆词（一次用更完整的 query）
- explore 后再 grep「验证」（结果已含 FTS+图谱）
- Desktop 未启动时强行读盘（应提示启动应用）

## explore 输出结构

```markdown
# MyContext Explore: {query}

## 匹配实体
- **{name}** ({kind}) — mention: {n}

## 关系链
{source} --[{edge_kind}]--> {target}

## 相关文档
### {title}
{short_summary}
source: {source_path}

---
_budget: {chars}/24000_
```

- 输出上限约 **24000** 字符；不够时优先信任已返回的高 mention 实体
- 若几乎为空：告知用户可能尚未入库相关资料，或建议换关键词

## 路径（供理解，非 Agent 主入口）

| 路径 | 含义 |
| --- | --- |
| `...\mycontext\origin-document\` | 用户原件 |
| `...\mycontext\Vault\` | 萃取结果（实体、分类文档、摘要） |
| `%APPDATA%\MyContext\` | 应用 DB、config、加密 Key |

Agent **查询**走 CLI；**入库**通常由用户在 Desktop「快速入库」完成，必要时可用 `mycontext ingest`。

## 错误处理

| 现象 | 动作 |
| --- | --- |
| `MyContext 未运行` | 请用户启动 Desktop；不要读 Vault 替代 |
| explore 无结果 | 说明无匹配；可建议用户入库或换 query |
| ingest 失败 | 检查路径与 Desktop 状态 |

## 开发规格

完整 API、数据结构、萃取规则见：`MyContext-workspace/prd/PRD.md`
