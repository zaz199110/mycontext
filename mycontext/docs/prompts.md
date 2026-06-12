# LLM 萃取提示词（MVP）

基础模板来源：`MyContext-docs/local-memory-wiki/references/extraction-prompts.md`

## MVP 扩展：摘要步骤额外字段

在「摘要生成」返回 JSON 中增加：

```json
{
  "short_summary": "string",
  "detailed_summary": "string",
  "primary_category": "主分类（中文）",
  "secondary_categories": ["副分类1", "副分类2"],
  "key_decisions": ["string"],
  "key_dates": ["string"],
  "key_people": ["string"]
}
```

## 分类规则

- `primary_category` 必填；无法判断时用 `uncategorized`
- `secondary_categories` 可为空数组
- 写入路径前调用 `sanitizeCategoryDir()`（`@mycontext/shared`）

## 幻觉防护

实体提取后：`content.includes(entity.text)`，否则丢弃该实体。

## 长文

分段逐步提取实体/关系 → 合并去重 → **一次**摘要+分类终稿。
