/** Shared types for MyContext MVP */

export type JobStatus = 'pending' | 'running' | 'completed' | 'failed' | 'partial' | 'cancelled';

export type FileAdmission = 'admitted' | 'borderline' | 'dropped' | 'skipped';

export type SourceType = 'file' | 'folder' | 'image';

export type NodeKind =
  | 'document'
  | 'person'
  | 'organization'
  | 'project'
  | 'concept'
  | 'tool'
  | 'date'
  | 'location'
  | 'event'
  | 'topic';

export type EdgeKind =
  | 'WORKS_ON'
  | 'BELONGS_TO'
  | 'USES'
  | 'DECIDES'
  | 'RELATED_TO'
  | 'REFERENCES'
  | 'PART_OF';

export interface AppConfig {
  llm: {
    baseUrl: string;
    model: string;
  };
  paths: {
    originDocument: string;
    vaultOutput: string;
  };
  queue: {
    concurrency: number; // 1-3, default 1
  };
  server: {
    port: number; // default 3721
  };
}

export const DEFAULT_CONFIG: AppConfig = {
  llm: {
    // Token Plan 二选一（Key 格式 tp-xxx，见 plan-manage）：
    // Anthropic 兼容: https://token-plan-cn.xiaomimimo.com/anthropic
    // OpenAI 兼容:    https://token-plan-cn.xiaomimimo.com/v1
    baseUrl: 'https://token-plan-cn.xiaomimimo.com/anthropic',
    model: 'mimo-v2.5', // 多模态（文本 + 图片），模型名须小写
  },
  paths: {
    originDocument: 'D:\\Obsidian\\MyBrain\\mycontext\\origin-document',
    vaultOutput: 'D:\\Obsidian\\MyBrain\\mycontext\\Vault',
  },
  queue: { concurrency: 1 },
  server: { port: 3721 },
};

export interface IngestScanRequest {
  paths: string[];
}

export interface IngestScanFilePreview {
  path: string;
  willCopy: boolean;
  sourceType: SourceType;
  admission?: FileAdmission;
  score?: number;
  skipReason?: string;
}

export interface IngestScanResponse {
  files: IngestScanFilePreview[];
  summary: {
    total: number;
    toCopy: number;
    admitted: number;
    borderline: number;
    dropped: number;
    skipped: number;
  };
}

export interface IngestSubmitRequest {
  paths: string[];
  confirm: true;
}

export interface IngestSubmitResponse {
  jobId: string;
}

export interface StatsResponse {
  objectCount: number;
  entityCount: number;
  documentCount: number;
  categoryDistribution: Array<{ category: string; count: number }>;
  recentJobs: JobSummary[];
}

export interface JobSummary {
  id: string;
  status: JobStatus;
  sourcePath: string;
  fileCount: number;
  createdAt: string;
  completedAt?: string;
}

export interface ExploreResponse {
  query: string;
  markdown: string;
  meta: {
    nodeCount: number;
    charCount: number;
    budget: number;
  };
}

/** Desktop 客户端页面路由 */
export const DESKTOP_ROUTES = {
  overview: '/',
  ingest: '/ingest',
  jobs: '/jobs',
  jobDetail: (id: string) => `/jobs/${id}`,
  logs: '/logs',
  settings: '/settings',
} as const;

export const SUPPORTED_TEXT_EXT = ['.md', '.txt'] as const;
export const SUPPORTED_IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.gif'] as const;

export const EXPLORE_CHAR_BUDGET = 24_000;
export const EXPLORE_GRAPH_DEPTH = 1;
export const EXPLORE_MAX_NODES = 20;
export const ENTITY_CARD_MIN_MENTIONS = 2;

/** 单文件大小上限（Q-R6） */
export const MAX_TEXT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export { sanitizeCategoryDir } from './paths.js';
