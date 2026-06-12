import type { FileAdmission } from '@mycontext/shared';

export interface AdmissionInput {
  text: string;
  hasFrontMatter: boolean;
  hasHeadings: boolean;
  hasLists: boolean;
}

export interface AdmissionResult {
  score: number;
  admission: FileAdmission;
}

function uniqueWordRatio(text: string): number {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;
  return new Set(words).size / words.length;
}

export function scoreAdmission(input: AdmissionInput): AdmissionResult {
  const wordCount = input.text.split(/\s+/).filter(Boolean).length;
  let score = 0;

  if (wordCount < 50) score += 0.1;
  else if (wordCount >= 500 && wordCount <= 5000) score += 1.0;
  else if (wordCount >= 50) score += 0.6;

  if (input.hasHeadings || input.hasLists) score += 0.35;
  if (input.hasFrontMatter) score += 0.35;

  score += uniqueWordRatio(input.text) * 0.4;

  const normalized = Math.min(score / 2.5, 1);

  let admission: FileAdmission;
  if (normalized >= 0.7) admission = 'admitted';
  else if (normalized >= 0.3) admission = 'borderline';
  else admission = 'dropped';

  return { score: normalized, admission };
}

export function analyzeMarkdown(text: string): AdmissionInput {
  return {
    text,
    hasFrontMatter: text.startsWith('---'),
    hasHeadings: /^#{1,6}\s/m.test(text),
    hasLists: /^[\s]*[-*]\s/m.test(text) || /^\d+\.\s/m.test(text),
  };
}
