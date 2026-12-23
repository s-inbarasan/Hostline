/**
 * ISOLATED SAMPLE DATASET — STRICTLY FOR /html-dev PREVIEW.
 *
 * This module MUST NEVER be imported by packages/agent-stub or production
 * localhost agent code. Every value here represents realistic Windows workstation
 * data for demonstrating the full Hostline local management dashboard UI.
 */

import type {
  AllowlistedRoot,
  AuditEntry,
  ClientConnection,
  FileEntry,
  McpToolDefinition,
  NetworkStatus,
  ProcessEntry,
  SecurityPolicy,
  StorageVolume,
  SystemSnapshot,
  TerminalSession,
  ToolCallRecord,
} from '../../packages/protocol';
import { BRAND } from '../config/brand';

const now = Date.now();
const minsAgo = (m: number) => new Date(now - m * 60 * 1000).toISOString();
const secsAgo = (s: number) => new Date(now - s * 1000).toISOString();
const daysAhead = (d: number) => new Date(now + d * 86400 * 1000).toISOString();

export const PREVIEW_SYSTEM: SystemSnapshot = {
  hostname: 'DEV-WS-04',
  osName: 'Microsoft Windows 11 Pro',
  osBuild: '24H2 (26100.2894)',
  architecture: 'x64',
  kernelVersion: '10.0.26100',
  cpuModel: 'AMD Ryzen 9 7950X 16-Core Processor',
  cpuCoresPhysical: 16,
  cpuCoresLogical: 32,
  cpuUsagePercent: 24.6,
  memoryTotalBytes: 68719476736, // 64 GB
  memoryUsedBytes: 29849985024,  // ~27.8 GB
  uptimeSeconds: 418320, // ~4d 20h
  windowsUser: 'DEV-WS-04\\m.henderson',
  elevationState: 'standard',
  agentVersion: BRAND.version,
  collectedAt: secsAgo(4),
  detectedRuntimes: [
    { id: 'pwsh', name: 'PowerShell 7', version: '7.4.6', executablePath: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe', available: true, optional: false },
    { id: 'nodejs', name: 'Node.js', version: '22.12.0', executablePath: 'C:\\Program Files\\nodejs\\node.exe', available: true, optional: false },
    { id: 'git', name: 'Git for Windows', version: '2.47.1', executablePath: 'C:\\Program Files\\Git\\cmd\\git.exe', available: true, optional: true },
    { id: 'chrome', name: 'Google Chrome', version: '131.0.6778.140', executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', available: true, optional: true },
    { id: 'vscode', name: 'VS Code', version: '1.96.2', executablePath: 'C:\\Users\\m.henderson\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe', available: true, optional: true },
    { id: 'docker', name: 'Docker Desktop', version: '4.36.0', executablePath: 'C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe', available: true, optional: true },
    { id: 'wsl', name: 'WSL 2 (Ubuntu-24.04)', version: '2.3.26', executablePath: 'C:\\Windows\\System32\\wsl.exe', available: false, optional: true },
  ],
};

export const PREVIEW_VOLUMES: StorageVolume[] = [
  {
    driveLetter: 'C:',
    label: 'Windows OS',
    filesystem: 'NTFS',
    busType: 'NVMe',
    totalBytes: 1000204886016,
    usedBytes: 412891283456,
    freeBytes: 587313602560,
    healthStatus: 'Healthy',
    bitLockerEnabled: true,
    readSpeedMBps: 6840,
    writeSpeedMBps: 5210,
    allowlistedRootCount: 1,
  },
  {
    driveLetter: 'D:',
    label: 'Workspaces',
    filesystem: 'NTFS',
    busType: 'NVMe',
    totalBytes: 2000398934016,
    usedBytes: 894129897472,
    freeBytes: 1106269036544,
    healthStatus: 'Healthy',
    bitLockerEnabled: true,
    readSpeedMBps: 7120,
    writeSpeedMBps: 6190,
    allowlistedRootCount: 2,
  },
  {
    driveLetter: 'E:',
    label: 'Build Archive',
    filesystem: 'ReFS',
    busType: 'SATA',
    totalBytes: 4000787030016,
    usedBytes: 2418312347648,
    freeBytes: 1582474682368,
    healthStatus: 'Healthy',
    bitLockerEnabled: false,
    readSpeedMBps: 540,
    writeSpeedMBps: 495,
    allowlistedRootCount: 0,
  },
  {
    driveLetter: 'F:',
    label: 'Backup USB',
    filesystem: 'exFAT',
    busType: 'USB',
    totalBytes: 512110190592,
    usedBytes: 428119293952,
    freeBytes: 83990896640,
    healthStatus: 'Warning',
    bitLockerEnabled: false,
    readSpeedMBps: 185,
    writeSpeedMBps: 142,
    allowlistedRootCount: 0,
  },
];

export const PREVIEW_ROOTS: AllowlistedRoot[] = [
  {
    id: 'root-projects',
    path: 'D:\\Projects',
    label: 'Primary Engineering Workspaces',
    access: 'read-write',
    allowDelete: false,
    clientIds: ['cli-claude', 'cli-codex', 'cli-antigravity'],
    addedAt: minsAgo(2880),
  },
  {
    id: 'root-docs',
    path: 'D:\\Specs',
    label: 'Architecture & RFC Documents',
    access: 'read-only',
    allowDelete: false,
    clientIds: ['cli-chatgpt', 'cli-claude', 'cli-antigravity'],
    addedAt: minsAgo(1440),
  },
  {
    id: 'root-logs',
    path: 'C:\\ProgramData\\Hostline\\reports',
    label: 'Exported Build Diagnostics',
    access: 'read-only',
    allowDelete: false,
    clientIds: ['cli-chatgpt'],
    addedAt: minsAgo(720),
  },
];

export const PREVIEW_FILES: Record<string, FileEntry[]> = {
  'D:\\Projects': [
    { name: 'ledger-api', path: 'D:\\Projects\\ledger-api', kind: 'directory', sizeBytes: 0, modifiedAt: minsAgo(14), readOnly: false },
    { name: 'desktop-agent', path: 'D:\\Projects\\desktop-agent', kind: 'directory', sizeBytes: 0, modifiedAt: minsAgo(32), readOnly: false },
    { name: 'infra-terraform', path: 'D:\\Projects\\infra-terraform', kind: 'directory', sizeBytes: 0, modifiedAt: minsAgo(215), readOnly: false },
    { name: 'workspace.code-workspace', path: 'D:\\Projects\\workspace.code-workspace', kind: 'file', sizeBytes: 1842, modifiedAt: minsAgo(90), readOnly: false, extension: 'json' },
    { name: 'CHANGELOG.md', path: 'D:\\Projects\\CHANGELOG.md', kind: 'file', sizeBytes: 18492, modifiedAt: minsAgo(480), readOnly: false, extension: 'md' },
    { name: 'README.md', path: 'D:\\Projects\\README.md', kind: 'file', sizeBytes: 4210, modifiedAt: minsAgo(1240), readOnly: false, extension: 'md' },
  ],
  'D:\\Projects\\ledger-api': [
    { name: 'src', path: 'D:\\Projects\\ledger-api\\src', kind: 'directory', sizeBytes: 0, modifiedAt: minsAgo(14), readOnly: false },
    { name: 'tests', path: 'D:\\Projects\\ledger-api\\tests', kind: 'directory', sizeBytes: 0, modifiedAt: minsAgo(55), readOnly: false },
    { name: 'package.json', path: 'D:\\Projects\\ledger-api\\package.json', kind: 'file', sizeBytes: 2140, modifiedAt: minsAgo(42), readOnly: false, extension: 'json' },
    { name: 'tsconfig.json', path: 'D:\\Projects\\ledger-api\\tsconfig.json', kind: 'file', sizeBytes: 685, modifiedAt: minsAgo(360), readOnly: false, extension: 'json' },
    { name: 'Dockerfile', path: 'D:\\Projects\\ledger-api\\Dockerfile', kind: 'file', sizeBytes: 1094, modifiedAt: minsAgo(980), readOnly: false },
    { name: 'pnpm-lock.yaml', path: 'D:\\Projects\\ledger-api\\pnpm-lock.yaml', kind: 'file', sizeBytes: 184320, modifiedAt: minsAgo(42), readOnly: true, extension: 'yaml' },
  ],
  'D:\\Projects\\desktop-agent': [
    { name: 'crates', path: 'D:\\Projects\\desktop-agent\\crates', kind: 'directory', sizeBytes: 0, modifiedAt: minsAgo(32), readOnly: false },
    { name: 'Cargo.toml', path: 'D:\\Projects\\desktop-agent\\Cargo.toml', kind: 'file', sizeBytes: 1620, modifiedAt: minsAgo(120), readOnly: false, extension: 'toml' },
    { name: 'policy.defaults.json', path: 'D:\\Projects\\desktop-agent\\policy.defaults.json', kind: 'file', sizeBytes: 3812, modifiedAt: minsAgo(240), readOnly: false, extension: 'json' },
    { name: 'build-windows.ps1', path: 'D:\\Projects\\desktop-agent\\build-windows.ps1', kind: 'file', sizeBytes: 5102, modifiedAt: minsAgo(640), readOnly: false, extension: 'ps1' },
  ],
  'D:\\Specs': [
    { name: 'rfc-014-mcp-queues.md', path: 'D:\\Specs\\rfc-014-mcp-queues.md', kind: 'file', sizeBytes: 14210, modifiedAt: minsAgo(190), readOnly: true, extension: 'md' },
    { name: 'rfc-015-dpapi-vault.md', path: 'D:\\Specs\\rfc-015-dpapi-vault.md', kind: 'file', sizeBytes: 9840, modifiedAt: minsAgo(740), readOnly: true, extension: 'md' },
    { name: 'network-diagram.svg', path: 'D:\\Specs\\network-diagram.svg', kind: 'file', sizeBytes: 28412, modifiedAt: minsAgo(1320), readOnly: true, extension: 'svg' },
  ],
  'C:\\ProgramData\\Hostline\\reports': [
    { name: 'nightly-build-2026-12-22.json', path: 'C:\\ProgramData\\Hostline\\reports\\nightly-build-2026-12-22.json', kind: 'file', sizeBytes: 64210, modifiedAt: minsAgo(480), readOnly: true, extension: 'json' },
    { name: 'dependency-audit.txt', path: 'C:\\ProgramData\\Hostline\\reports\\dependency-audit.txt', kind: 'file', sizeBytes: 12084, modifiedAt: minsAgo(1120), readOnly: true, extension: 'txt' },
  ],
};

export const PREVIEW_FILE_CONTENTS: Record<string, string> = {
  'D:\\Projects\\ledger-api\\package.json': `{
  "name": "@acme/ledger-api",
  "version": "2.8.1",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "vitest run",
    "lint": "eslint src"
  }
}`,
  'D:\\Projects\\desktop-agent\\policy.defaults.json': `{
  "bindHost": "127.0.0.1",
  "port": 48721,
  "remoteTunnelEnabled": false,
  "requireOriginMatch": true,
  "requireCsrfHeader": true,
  "blockedPatterns": ["Remove-Item -Recurse -Force C:\\\\", "reg delete HKLM", "bcdedit"]
}`,
  'D:\\Specs\\rfc-014-mcp-queues.md': `# RFC 014: Per-Client MCP Execution Queues

Each connected client (ChatGPT, Claude, Codex, Gemini) owns a dedicated bounded queue.
Concurrent write calls sharing a canonical directory prefix acquire an advisory lock
to prevent overlapping partial writes.`,
};

export const PREVIEW_CLIENTS: ClientConnection[] = [
  {
    clientId: 'cli-claude',
    displayName: 'Claude Desktop',
    vendor: 'anthropic',
    iconSlug: 'claude',
    sessionId: 'sess_cl_92f8a1',
    transport: 'stdio-bridge',
    status: 'connected',
    tokenFingerprint: 'hl_tok_...8f2a',
    queueDepth: 1,
    maxConcurrentCalls: 4,
    allowedToolCategories: ['filesystem', 'terminal', 'search', 'system'],
    allowedRootIds: ['root-projects', 'root-docs'],
    lastHeartbeatAt: secsAgo(6),
    totalCalls: 418,
    errorRatePercent: 0.7,
    timeoutMs: 30000,
    tokenExpiresAt: daysAhead(24),
  },
  {
    clientId: 'cli-codex',
    displayName: 'Codex CLI',
    vendor: 'codex',
    iconSlug: 'codex',
    sessionId: 'sess_cx_44d1e0',
    transport: 'stdio-bridge',
    status: 'connected',
    tokenFingerprint: 'hl_tok_...31bc',
    queueDepth: 0,
    maxConcurrentCalls: 2,
    allowedToolCategories: ['filesystem', 'terminal', 'process', 'search'],
    allowedRootIds: ['root-projects'],
    lastHeartbeatAt: secsAgo(12),
    totalCalls: 289,
    errorRatePercent: 1.4,
    timeoutMs: 45000,
    tokenExpiresAt: daysAhead(14),
  },
  {
    clientId: 'cli-chatgpt',
    displayName: 'ChatGPT Desktop',
    vendor: 'openai',
    iconSlug: 'chatgpt',
    sessionId: 'sess_oa_17c3b9',
    transport: 'streamable-http',
    status: 'idle',
    tokenFingerprint: 'hl_tok_...7c90',
    queueDepth: 0,
    maxConcurrentCalls: 2,
    allowedToolCategories: ['filesystem', 'system', 'search'],
    allowedRootIds: ['root-docs', 'root-logs'],
    lastHeartbeatAt: secsAgo(54),
    totalCalls: 142,
    errorRatePercent: 0.0,
    timeoutMs: 20000,
    tokenExpiresAt: daysAhead(30),
  },
  {
    clientId: 'cli-antigravity',
    displayName: 'Antigravity CLI',
    vendor: 'google',
    iconSlug: 'antigravity',
    sessionId: 'sess_ag_60e4d2',
    transport: 'streamable-http',
    status: 'connected',
    tokenFingerprint: 'hl_tok_...52de',
    queueDepth: 0,
    maxConcurrentCalls: 3,
    allowedToolCategories: ['filesystem', 'search', 'system'],
    allowedRootIds: ['root-projects', 'root-docs'],
    lastHeartbeatAt: secsAgo(9),
    totalCalls: 196,
    errorRatePercent: 0.5,
    timeoutMs: 30000,
    tokenExpiresAt: daysAhead(60),
  },
];

export const PREVIEW_TOOLS: McpToolDefinition[] = [
  { name: 'fs.list_directory', category: 'filesystem', description: 'List entries within an allowlisted directory root with cursor pagination.', inputSchemaVersion: '1.2', riskLevel: 'low', requiresAllowlist: true, defaultPolicy: 'allow', enabled: true, timeoutMs: 10000 },
  { name: 'fs.read_file', category: 'filesystem', description: 'Read UTF-8 text or bounded byte slices from an allowlisted file.', inputSchemaVersion: '1.2', riskLevel: 'low', requiresAllowlist: true, defaultPolicy: 'allow', enabled: true, timeoutMs: 10000 },
  { name: 'fs.write_file', category: 'filesystem', description: 'Atomically write a file inside a read-write allowlisted root.', inputSchemaVersion: '1.2', riskLevel: 'medium', requiresAllowlist: true, defaultPolicy: 'confirm', enabled: true, timeoutMs: 15000 },
  { name: 'fs.delete_entry', category: 'filesystem', description: 'Move an approved file or empty directory to the Recycle Bin.', inputSchemaVersion: '1.1', riskLevel: 'high', requiresAllowlist: true, defaultPolicy: 'confirm', enabled: false, timeoutMs: 15000 },
  { name: 'search.ripgrep', category: 'search', description: 'Indexed regex search scoped strictly to allowlisted project roots.', inputSchemaVersion: '1.0', riskLevel: 'low', requiresAllowlist: true, defaultPolicy: 'allow', enabled: true, timeoutMs: 20000 },
  { name: 'term.create_session', category: 'terminal', description: 'Open an isolated PowerShell 7 or CMD session bound to a client.', inputSchemaVersion: '1.3', riskLevel: 'medium', requiresAllowlist: true, defaultPolicy: 'allow', enabled: true, timeoutMs: 10000 },
  { name: 'term.exec', category: 'terminal', description: 'Execute a policy-checked command inside an owned terminal session.', inputSchemaVersion: '1.3', riskLevel: 'high', requiresAllowlist: true, defaultPolicy: 'confirm', enabled: true, timeoutMs: 30000 },
  { name: 'proc.list', category: 'process', description: 'Return snapshot metadata for running Windows processes and PIDs.', inputSchemaVersion: '1.1', riskLevel: 'low', requiresAllowlist: false, defaultPolicy: 'allow', enabled: true, timeoutMs: 8000 },
  { name: 'proc.terminate', category: 'process', description: 'Send graceful stop or force terminate to a Hostline-managed PID.', inputSchemaVersion: '1.1', riskLevel: 'high', requiresAllowlist: false, defaultPolicy: 'confirm', enabled: true, timeoutMs: 10000 },
  { name: 'sys.snapshot', category: 'system', description: 'Return OS build, CPU, memory, uptime, and runtime inventory.', inputSchemaVersion: '1.0', riskLevel: 'low', requiresAllowlist: false, defaultPolicy: 'allow', enabled: true, timeoutMs: 5000 },
  { name: 'sys.volumes', category: 'system', description: 'Enumerate logical drive metadata without scanning personal files.', inputSchemaVersion: '1.0', riskLevel: 'low', requiresAllowlist: false, defaultPolicy: 'allow', enabled: true, timeoutMs: 5000 },
];

export const PREVIEW_TERMINALS: TerminalSession[] = [
  {
    sessionId: 'term-01',
    title: 'ledger-api tests',
    shell: 'pwsh',
    cwd: 'D:\\Projects\\ledger-api',
    ownerClientId: 'cli-claude',
    pid: 18420,
    status: 'active',
    createdAt: minsAgo(48),
    lastActivityAt: secsAgo(22),
    lineCount: 14,
  },
  {
    sessionId: 'term-02',
    title: 'desktop-agent build',
    shell: 'pwsh',
    cwd: 'D:\\Projects\\desktop-agent',
    ownerClientId: 'cli-codex',
    pid: 22194,
    status: 'idle',
    createdAt: minsAgo(112),
    lastActivityAt: minsAgo(6),
    lineCount: 9,
  },
  {
    sessionId: 'term-03',
    title: 'local diagnostics',
    shell: 'cmd',
    cwd: 'D:\\Projects',
    ownerClientId: null,
    pid: 9412,
    status: 'idle',
    createdAt: minsAgo(180),
    lastActivityAt: minsAgo(19),
    lineCount: 7,
  },
];

export const PREVIEW_TERMINAL_LINES: Record<string, string[]> = {
  'term-01': [
    'PowerShell 7.4.6',
    'PS D:\\Projects\\ledger-api> git status -s',
    ' M src/reconcile/batch.ts',
    ' M tests/batch.spec.ts',
    'PS D:\\Projects\\ledger-api> npm test -- --reporter=dot',
    '',
    ' RUN  v2.1.8 D:/Projects/ledger-api',
    ' ································ (32)',
    ' Test Files  7 passed (7)',
    '      Tests  32 passed (32)',
    '   Duration  1.42s',
    'PS D:\\Projects\\ledger-api> # ready for next policy-checked command',
  ],
  'term-02': [
    'PowerShell 7.4.6',
    'PS D:\\Projects\\desktop-agent> cargo check --target x86_64-pc-windows-msvc',
    '    Checking hostline-policy v0.4.2',
    '    Checking hostline-ipc v0.4.2',
    '    Checking hostline-agent v0.4.2',
    '    Finished dev [unoptimized + debuginfo] target(s) in 3.84s',
    'PS D:\\Projects\\desktop-agent> ',
  ],
  'term-03': [
    'Microsoft Windows [Version 10.0.26100.2894]',
    'D:\\Projects> netstat -ano | findstr ":48721"',
    '  TCP    127.0.0.1:48721    0.0.0.0:0    LISTENING    14208',
    'D:\\Projects> echo Loopback listener verified',
    'Loopback listener verified',
    'D:\\Projects> ',
  ],
};

export const PREVIEW_PROCESSES: ProcessEntry[] = [
  { pid: 14208, ppid: 812, name: 'hostline-agent.exe', executablePath: 'C:\\Users\\m.henderson\\AppData\\Local\\Hostline\\bin\\hostline-agent.exe', user: 'm.henderson', cpuPercent: 1.4, memoryBytes: 88080384, threads: 18, status: 'running', managedByHostline: true, ownerClientId: null, startedAt: minsAgo(6960), commandLine: 'hostline-agent.exe serve --bind 127.0.0.1 --port 48721' },
  { pid: 18420, ppid: 14208, name: 'pwsh.exe', executablePath: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe', user: 'm.henderson', cpuPercent: 0.6, memoryBytes: 112197632, threads: 11, status: 'responding', managedByHostline: true, ownerClientId: 'cli-claude', startedAt: minsAgo(48), commandLine: 'pwsh.exe -NoLogo -WorkingDirectory D:\\Projects\\ledger-api' },
  { pid: 22194, ppid: 14208, name: 'pwsh.exe', executablePath: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe', user: 'm.henderson', cpuPercent: 0.2, memoryBytes: 98566144, threads: 9, status: 'responding', managedByHostline: true, ownerClientId: 'cli-codex', startedAt: minsAgo(112), commandLine: 'pwsh.exe -NoLogo -WorkingDirectory D:\\Projects\\desktop-agent' },
  { pid: 9412, ppid: 14208, name: 'cmd.exe', executablePath: 'C:\\Windows\\System32\\cmd.exe', user: 'm.henderson', cpuPercent: 0.0, memoryBytes: 10485760, threads: 2, status: 'responding', managedByHostline: true, ownerClientId: null, startedAt: minsAgo(180), commandLine: 'cmd.exe /k cd /d D:\\Projects' },
  { pid: 6140, ppid: 1104, name: 'Code.exe', executablePath: 'C:\\Users\\m.henderson\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe', user: 'm.henderson', cpuPercent: 4.8, memoryBytes: 1287651328, threads: 46, status: 'running', managedByHostline: false, ownerClientId: null, startedAt: minsAgo(910), commandLine: 'Code.exe D:\\Projects\\workspace.code-workspace' },
  { pid: 11284, ppid: 1104, name: 'chrome.exe', executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', user: 'm.henderson', cpuPercent: 3.1, memoryBytes: 943718400, threads: 38, status: 'running', managedByHostline: false, ownerClientId: null, startedAt: minsAgo(620), commandLine: 'chrome.exe --app=http://127.0.0.1:48721' },
  { pid: 24802, ppid: 6140, name: 'node.exe', executablePath: 'C:\\Program Files\\nodejs\\node.exe', user: 'm.henderson', cpuPercent: 6.2, memoryBytes: 429916160, threads: 14, status: 'running', managedByHostline: false, ownerClientId: null, startedAt: minsAgo(36), commandLine: 'node.exe ./node_modules/vite/bin/vite.js --port 5173' },
  { pid: 5032, ppid: 812, name: 'com.docker.backend.exe', executablePath: 'C:\\Program Files\\Docker\\Docker\\resources\\com.docker.backend.exe', user: 'm.henderson', cpuPercent: 2.9, memoryBytes: 612368384, threads: 31, status: 'running', managedByHostline: false, ownerClientId: null, startedAt: minsAgo(4100), commandLine: 'com.docker.backend.exe -native-api' },
  { pid: 3420, ppid: 1104, name: 'explorer.exe', executablePath: 'C:\\Windows\\explorer.exe', user: 'm.henderson', cpuPercent: 0.9, memoryBytes: 245366784, threads: 64, status: 'responding', managedByHostline: false, ownerClientId: null, startedAt: minsAgo(6980), commandLine: 'C:\\Windows\\Explorer.EXE' },
  { pid: 19844, ppid: 14208, name: 'rg.exe', executablePath: 'C:\\Users\\m.henderson\\AppData\\Local\\Hostline\\bin\\rg.exe', user: 'm.henderson', cpuPercent: 0.4, memoryBytes: 27262976, threads: 8, status: 'running', managedByHostline: true, ownerClientId: 'cli-antigravity', startedAt: secsAgo(18), commandLine: 'rg.exe --json "AdvisoryLock" D:\\Projects\\desktop-agent' },
];

export const PREVIEW_TOOL_CALLS: ToolCallRecord[] = [
  { requestId: 'req_0194e1a', timestamp: secsAgo(18), clientId: 'cli-antigravity', clientName: 'Antigravity CLI', sessionId: 'sess_ag_60e4d2', toolName: 'search.ripgrep', category: 'search', argumentsSummary: 'pattern="AdvisoryLock" root="D:\\Projects\\desktop-agent"', status: 'running', durationMs: 142 },
  { requestId: 'req_0194e19', timestamp: secsAgo(44), clientId: 'cli-claude', clientName: 'Claude Desktop', sessionId: 'sess_cl_92f8a1', toolName: 'term.exec', category: 'terminal', argumentsSummary: 'session=term-01 cmd="npm test -- --reporter=dot"', status: 'completed', durationMs: 1488, exitCode: 0 },
  { requestId: 'req_0194e18', timestamp: minsAgo(2), clientId: 'cli-codex', clientName: 'Codex CLI', sessionId: 'sess_cx_44d1e0', toolName: 'fs.read_file', category: 'filesystem', argumentsSummary: 'path="D:\\Projects\\desktop-agent\\policy.defaults.json"', status: 'completed', durationMs: 19, exitCode: 0 },
  { requestId: 'req_0194e17', timestamp: minsAgo(4), clientId: 'cli-chatgpt', clientName: 'ChatGPT Desktop', sessionId: 'sess_oa_17c3b9', toolName: 'fs.list_directory', category: 'filesystem', argumentsSummary: 'path="D:\\Specs" limit=50', status: 'completed', durationMs: 11, exitCode: 0 },
  { requestId: 'req_0194e16', timestamp: minsAgo(7), clientId: 'cli-codex', clientName: 'Codex CLI', sessionId: 'sess_cx_44d1e0', toolName: 'fs.write_file', category: 'filesystem', argumentsSummary: 'path="C:\\Windows\\System32\\drivers\\etc\\hosts"', status: 'denied', durationMs: 2, errorMessage: 'PATH_OUTSIDE_ALLOWLIST: target is outside approved roots.' },
  { requestId: 'req_0194e15', timestamp: minsAgo(11), clientId: 'cli-claude', clientName: 'Claude Desktop', sessionId: 'sess_cl_92f8a1', toolName: 'fs.list_directory', category: 'filesystem', argumentsSummary: 'path="D:\\Projects\\ledger-api\\src"', status: 'completed', durationMs: 14, exitCode: 0 },
  { requestId: 'req_0194e14', timestamp: minsAgo(16), clientId: 'cli-antigravity', clientName: 'Antigravity CLI', sessionId: 'sess_ag_60e4d2', toolName: 'sys.volumes', category: 'system', argumentsSummary: 'includeHealth=true', status: 'completed', durationMs: 38, exitCode: 0 },
  { requestId: 'req_0194e13', timestamp: minsAgo(23), clientId: 'cli-chatgpt', clientName: 'ChatGPT Desktop', sessionId: 'sess_oa_17c3b9', toolName: 'term.exec', category: 'terminal', argumentsSummary: 'cmd="powershell -c whoami"', status: 'denied', durationMs: 1, errorMessage: 'PERMISSION_DENIED: terminal category not granted to cli-chatgpt.' },
  { requestId: 'req_0194e12', timestamp: minsAgo(29), clientId: 'cli-claude', clientName: 'Claude Desktop', sessionId: 'sess_cl_92f8a1', toolName: 'proc.list', category: 'process', argumentsSummary: 'managedOnly=false', status: 'completed', durationMs: 27, exitCode: 0 },
];

export const PREVIEW_SECURITY_POLICY: SecurityPolicy = {
  bindAddress: '127.0.0.1',
  port: 48721,
  requireOriginMatch: true,
  requireCsrfHeader: true,
  dpapiVaultSealed: true,
  remoteTunnelEnabled: false,
  maxRequestBodyBytes: 2097152,
  defaultCommandTimeoutMs: 30000,
  blockedCommandPatterns: [
    'Remove-Item -Recurse -Force C:\\',
    'Format-Volume',
    'reg delete HKLM',
    'bcdedit',
    'Invoke-Expression (Invoke-WebRequest',
  ],
  confirmOnDelete: true,
  confirmOnProcessTerminate: true,
  confirmOnOutsideCwd: true,
};

export const PREVIEW_NETWORK: NetworkStatus = {
  loopbackHost: '127.0.0.1',
  port: 48721,
  listening: true,
  tlsMode: 'loopback-http',
  allowedOrigins: ['http://127.0.0.1:48721', 'http://localhost:48721'],
  activeSseSubscribers: 2,
  tunnelEnabled: false,
  tunnelProvider: 'none',
  tunnelEndpoint: null,
  lastHealthCheckMs: 4,
  bytesInLastMin: 148290,
  bytesOutLastMin: 412840,
};

export const PREVIEW_AUDIT: AuditEntry[] = [
  { id: 'aud-904', timestamp: secsAgo(44), severity: 'info', actor: 'cli-claude', action: 'term.exec', target: 'term-01 (npm test)', outcome: 'confirmed', requestId: 'req_0194e19' },
  { id: 'aud-903', timestamp: minsAgo(7), severity: 'critical', actor: 'cli-codex', action: 'fs.write_file', target: 'C:\\Windows\\System32\\drivers\\etc\\hosts', outcome: 'blocked', requestId: 'req_0194e16' },
  { id: 'aud-902', timestamp: minsAgo(23), severity: 'warning', actor: 'cli-chatgpt', action: 'term.exec', target: 'category:terminal', outcome: 'blocked', requestId: 'req_0194e13' },
  { id: 'aud-901', timestamp: minsAgo(95), severity: 'info', actor: 'local-user', action: 'policy.update', target: 'confirmOnDelete=true', outcome: 'allowed', requestId: 'req_0194d99' },
  { id: 'aud-900', timestamp: minsAgo(240), severity: 'info', actor: 'local-user', action: 'client.token.rotate', target: 'cli-antigravity', outcome: 'allowed', requestId: 'req_0194d12' },
];

export const PREVIEW_LOGS: {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  component: string;
  message: string;
}[] = [
  { id: 'log-1', timestamp: secsAgo(12), level: 'INFO', component: 'mcp.router', message: 'Dispatched search.ripgrep for client=cli-antigravity requestId=req_0194e1a' },
  { id: 'log-2', timestamp: secsAgo(44), level: 'INFO', component: 'pty.manager', message: 'term-01 exited command with status 0 in 1488ms' },
  { id: 'log-3', timestamp: minsAgo(2), level: 'INFO', component: 'fs.guard', message: 'Canonical allowlist check passed: D:\\Projects\\desktop-agent\\policy.defaults.json' },
  { id: 'log-4', timestamp: minsAgo(7), level: 'ERROR', component: 'fs.guard', message: 'Rejected fs.write_file outside allowlist: C:\\Windows\\System32\\drivers\\etc\\hosts (cli-codex)' },
  { id: 'log-5', timestamp: minsAgo(16), level: 'INFO', component: 'sys.storage', message: 'Volume health poll completed: 3 Healthy, 1 Warning (F:)' },
  { id: 'log-6', timestamp: minsAgo(23), level: 'WARN', component: 'auth.scope', message: 'Denied term.exec for cli-chatgpt: missing scope category=terminal' },
  { id: 'log-7', timestamp: minsAgo(55), level: 'INFO', component: 'net.sse', message: 'Dashboard browser tab reconnected to /api/v1/events (subscriber #2)' },
  { id: 'log-8', timestamp: minsAgo(140), level: 'INFO', component: 'vault.dpapi', message: 'Verified DPAPI CurrentUser vault integrity (4 client keys sealed)' },
];

export const PREVIEW_METRICS_SERIES = [
  { time: '11:42', cpu: 18, mem: 41, calls: 6 },
  { time: '11:44', cpu: 22, mem: 42, calls: 11 },
  { time: '11:46', cpu: 31, mem: 43, calls: 18 },
  { time: '11:48', cpu: 27, mem: 43, calls: 14 },
  { time: '11:50', cpu: 21, mem: 42, calls: 9 },
  { time: '11:52', cpu: 29, mem: 44, calls: 16 },
  { time: '11:54', cpu: 36, mem: 45, calls: 22 },
  { time: '11:56', cpu: 24, mem: 43, calls: 12 },
  { time: '11:58', cpu: 25, mem: 43, calls: 15 },
];
