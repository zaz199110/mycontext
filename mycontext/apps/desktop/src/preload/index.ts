import { contextBridge, ipcRenderer, webUtils } from 'electron';

export interface FinalizePathsResult {
  paths: string[];
  incomplete: string[];
  warnings: string[];
}

contextBridge.exposeInMainWorld('mycontext', {
  apiBase: 'http://127.0.0.1:3721',

  resolveDroppedPaths: async (files: File[]): Promise<FinalizePathsResult> => {
    const raw = files.map((file) => webUtils.getPathForFile(file)).filter(Boolean);
    return ipcRenderer.invoke('mycontext:finalize-paths', raw) as Promise<FinalizePathsResult>;
  },

  pickFiles: (): Promise<string[]> => ipcRenderer.invoke('mycontext:pick-files') as Promise<string[]>,

  pickFolder: (): Promise<string[]> => ipcRenderer.invoke('mycontext:pick-folder') as Promise<string[]>,
});
