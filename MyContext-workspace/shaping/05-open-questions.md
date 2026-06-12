# 待确认问题

| 编号 | 问题 | 影响范围 | 优先级 | 结论 |
| --- | --- | --- | --- | --- |
| Q1 | **技术栈**：Electron 一体 vs Tauri / Python daemon？ | 架构 | 高 | ✅ **Electron 一体**（内嵌服务 + 看板 + 浮窗） |
| Q2 | **Vision 模型**：与文本 LLM 共用同一 model 还是独立配置？ | Settings | 高 | ✅ **不分开**，共用 base_url / model / key |
| Q3 | **实体卡片阈值** | Vault 体积 | 中 | ✅ **mention_count ≥ 2** 才生成 `entities/` 页 |
| Q4 | **分类粒度** | Obsidian IA | 中 | ✅ **多分类**：主分类存正文，副分类 wikilink 索引 |
| Q5 | **源文件与 Vault 关系** | 配置默认值 | 中 | ✅ 见下方「双目录方案」 |
| Q6 | **CLI explore 检索** | 检索 | 中 | ✅ **FTS + 图谱**，暂缓 embedding |
| Q7 | **入库入口** | 发布形态 | 中 | ✅ **主窗口「快速入库」**；无紧凑小窗 |
| Q8 | **LLM Key 存储** | 安全 | 高 | ✅ **本地加密文件**（应用数据目录，非明文） |
| Q9 | **LLM 并发** | 费用/速度 | 低 | ✅ **默认 1**，Settings 可调 **1–3** |
| Q10 | **产品命名** | 品牌 | 低 | ✅ 暂定 **MyContext** |
| Q11 | **文件夹 watch 自动入库** | 范围 | 中 | ✅ **暂缓**，手动/浮窗/CLI 优先 |
| Q12 | **MVP 交付顺序** | 排期 | 高 | ✅ **三端齐发** |

## Q5 双目录方案（已确认）

在现有 Obsidian 仓库 `D:\Obsidian\MyBrain\` 下，用 `mycontext/` 划两块专用区域：

| 目录 | 路径 | 职责 | 系统是否自动写入 |
| --- | --- | --- | --- |
| **源文件区** | `mycontext/origin-document/` | 入库资料的** canonical 原件**（复制或用户手动放入） | 入库时**可复制**到此；用户也可直接放文件 |
| **萃取输出区** | `mycontext/Vault/` | 实体、关系、分类文档、摘要等萃取结果 | ✅ **仅此目录**自动写入 |

**规则**

1. MyContext **只自动写入** `mycontext/Vault/`，不改动 `MyBrain` 其他目录。
2. 浮窗/CLI 从**外部路径**拖入时：复制到 `origin-document/`（保留文件名，冲突则加后缀）→ 以复制后的路径作为 `source_path` 萃取。
3. 从 `origin-document/` 内提交时：不重复复制，直接萃取。
4. front-matter 记录：`source_path`（origin-document 内路径）、可选 `original_path`（外部拖入时的原路径）。
5. Obsidian 打开 `MyBrain` 即可同时浏览原件与萃取结果；图谱以 `Vault/` 内 wikilink 为主。

**Settings 默认项**

- `origin_document_path` → `D:\Obsidian\MyBrain\mycontext\origin-document`
- `vault_output_path` → `D:\Obsidian\MyBrain\mycontext\Vault`
