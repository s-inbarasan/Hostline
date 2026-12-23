/**
 * Allowlisted filesystem, terminal session, and process management contracts.
 */

export interface AllowlistedRoot {
  id: string;
  path: string;
  label: string;
  access: 'read-only' | 'read-write';
  allowDelete: boolean;
  clientIds: string[];
  addedAt: string;
}

export interface FileEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory' | 'symlink';
  sizeBytes: number;
  modifiedAt: string;
  readOnly: boolean;
  extension?: string;
}

export interface DirectoryListingRequest {
  path: string;
  includeHidden?: boolean;
  cursor?: string;
  limit?: number;
}

export interface DirectoryListingResponse {
  rootId: string;
  currentPath: string;
  parentPath: string | null;
  entries: FileEntry[];
  nextCursor: string | null;
}

export type ShellKind = 'pwsh' | 'powershell' | 'cmd' | 'wsl';

export interface TerminalSession {
  sessionId: string;
  title: string;
  shell: ShellKind;
  cwd: string;
  ownerClientId: string | null;
  pid: number;
  status: 'active' | 'idle' | 'closed' | 'error';
  createdAt: string;
  lastActivityAt: string;
  lineCount: number;
}

export interface ProcessEntry {
  pid: number;
  ppid: number;
  name: string;
  executablePath: string;
  user: string;
  cpuPercent: number;
  memoryBytes: number;
  threads: number;
  status: 'running' | 'suspended' | 'responding' | 'not-responding';
  managedByHostline: boolean;
  ownerClientId: string | null;
  startedAt: string;
  commandLine: string;
}
