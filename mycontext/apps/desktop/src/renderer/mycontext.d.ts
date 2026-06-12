export interface FinalizePathsResult {
  paths: string[];
  incomplete: string[];
  warnings: string[];
}

export interface MyContextBridge {
  apiBase: string;
  resolveDroppedPaths: (files: File[]) => Promise<FinalizePathsResult>;
  pickFiles: () => Promise<string[]>;
  pickFolder: () => Promise<string[]>;
}

declare global {
  interface Window {
    mycontext: MyContextBridge;
  }
}

export {};
