/** Windows 路径非法字符（category 目录名安全化时替换） */
const WINDOWS_ILLEGAL = /[\\/:*?"<>|]/g;

/**
 * 分类目录名：中文保留，仅做路径安全化（Q-R5）
 * @example "AI 工程" → "AI 工程"
 * @example "个人/成长" → "个人-成长"
 */
export function sanitizeCategoryDir(name: string): string {
  return name.trim().replace(WINDOWS_ILLEGAL, '-').replace(/\s+/g, ' ') || 'uncategorized';
}
