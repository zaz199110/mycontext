# MyContext

## 项目描述

**MyContext** 是一款运行在本地、面向个人知识工作者的 **上下文外挂大脑**。

它把你散落的 Markdown、纯文本、图片和文件夹，通过 LLM 自动萃取为 **实体、关系、主题与摘要**，并双写到 **Obsidian Vault**（供人阅读）和 **SQLite 知识图谱**（供机器检索）。你可以用 Electron 桌面端管理入库任务，也可以让 Cursor / Claude 等 Agent 通过 CLI 的 `mycontext explore` 查询，而不必每次手动粘贴笔记或全盘扫描 Vault。

**适用场景**

- 用 Obsidian 维护个人知识库，希望 AI 编程助手能 **稳定引用** 你的私有上下文
- 有大量会议记录、项目文档、截图需要 **结构化沉淀**，而不是堆在文件夹里
- 需要 **本地优先**：数据与 Key 留在本机，不依赖 SaaS

**技术形态**：pnpm monorepo · Electron Desktop · Fastify API · SQLite · 可选 MiMo Token Plan（`mimo-v2.5` 多模态）

> **GitHub 仓库简介（About，可整段复制）**  
> 本地个人上下文系统：md/txt/图片入库 → LLM 萃取实体与关系 → 写入 Obsidian Vault + SQLite 图谱；Electron 管理 + CLI explore 供 Agent 检索。本地优先，Obsidian 友好。

---

## 本仓库包含

| 目录 | 说明 |
| --- | --- |
| [mycontext/](./mycontext/) | **主代码**：Electron Desktop + Fastify API + CLI |
| [MyContext-workspace/](./MyContext-workspace/) | PRD、Shaping 等产品文档 |

完整 **部署步骤、配置、CLI 用法、排错** 见 **[mycontext/README.md](./mycontext/README.md)**。

---

## 快速开始

```powershell
cd mycontext
pnpm install
pnpm build
pnpm dev
```

1. **设置** → 配置 LLM Key → **测试 LLM**
2. **快速入库** → 选择 `test-fixtures/sample-note.md`
3. **任务** 完成后在 Obsidian Vault 查看输出

---

## 文档

| 文档 | 说明 |
| --- | --- |
| [mycontext/README.md](./mycontext/README.md) | 部署与使用（主文档） |
| [PRD](./MyContext-workspace/prd/PRD.md) | MVP 开发规格 |
| [Agent Skill](./mycontext/skills/mycontext/SKILL.md) | Cursor Agent 集成 |

---

## 其他说明

`PM-Make/`、`MyContext-docs/` 为本地工具目录，未纳入 Git。
