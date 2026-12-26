/**
 * Multi-client MCP transport, tool definitions, execution queues, security policies,
 * audit logs, network bindings, tunnels, and installation lifecycle contracts.
 */

export type ClientVendor = 'openai' | 'anthropic' | 'google' | 'codex' | 'custom';

export type PermissionMode = 'allow' | 'confirm' | 'deny';

export interface McpToolDefinition {
  name: string;
  category: 'filesystem' | 'terminal' | 'process' | 'system' | 'search';
  description: string;
  inputSchemaVersion: string;
  riskLevel: 'low' | 'medium' | 'high';
  requiresAllowlist: boolean;
  defaultPolicy: PermissionMode;
  enabled: boolean;
  timeoutMs: number;
}

export interface ClientConnection {
  clientId: string;
  displayName: string;
  vendor: ClientVendor;
  iconSlug: string;
  sessionId: string;
  transport: 'streamable-http' | 'stdio-bridge';
  status: 'connected' | 'idle' | 'paused' | 'revoked' | 'disconnected';
  tokenFingerprint: string;
  queueDepth: number;
  maxConcurrentCalls: number;
  allowedToolCategories: McpToolDefinition['category'][];
  allowedRootIds: string[];
  lastHeartbeatAt: string;
  totalCalls: number;
  errorRatePercent: number;
  timeoutMs: number;
  tokenExpiresAt: string;
  externalClientVerified?: boolean;
  lastExternalInitializeAt?: string | null;
}

export interface ToolCallRecord {
  requestId: string;
  timestamp: string;
  clientId: string;
  clientName: string;
  sessionId: string;
  toolName: string;
  category: McpToolDefinition['category'];
  argumentsSummary: string;
  status: 'queued' | 'awaiting_approval' | 'running' | 'completed' | 'denied' | 'cancelled' | 'error';
  durationMs: number;
  exitCode?: number;
  errorMessage?: string;
  approvalId?: string;
}

export type ApprovalStatus = 'pending' | 'approved' | 'denied' | 'expired' | 'cancelled';

export interface ApprovalRequest {
  approvalId: string;
  requestId: string;
  clientId: string;
  clientName: string;
  toolName: string;
  category: McpToolDefinition['category'];
  riskLevel: 'low' | 'medium' | 'high';
  targetSummary: string;
  reason: string;
  requestedAt: string;
  expiresAt: string;
  status: ApprovalStatus;
  decidedAt?: string;
  decisionNote?: string;
  decidedBy?: string;
  details?: {
    path?: string;
    destinationPath?: string;
    executable?: string;
    resolvedExecutable?: string;
    args?: string[];
    cwd?: string;
    bytesLength?: number;
  };
}

export interface ApprovalDecision {
  decision: 'approve' | 'deny';
  note?: string;
}

export interface McpIconAsset {
  src: string;
  mimeType: string;
  sizes?: string[];
  theme?: 'light' | 'dark' | 'any';
}

export interface McpServerIdentity {
  name: string;
  title: string;
  description: string;
  version: string;
  protocolVersion: string;
  websiteUrl: string;
  repositoryUrl: string;
  mcpEndpoint: string;
  loopbackOnly: boolean;
  icons: McpIconAsset[];
  capabilities: {
    tools: boolean;
    resources: boolean;
    prompts: boolean;
    mcpAppsUi: boolean;
    streamingHttp: boolean;
    sseEvents: boolean;
  };
  platformLimitations: Array<{
    client: string;
    supportsCustomIcons: boolean;
    supportsMcpResources: boolean;
    supportsInteractiveApps: boolean;
    note: string;
  }>;
}

export interface McpResourceDescriptor {
  uri: string;
  name: string;
  title: string;
  description: string;
  mimeType: string;
  interactiveWalkthrough?: boolean;
}

export interface McpResourceContent {
  uri: string;
  mimeType: string;
  text: string;
}

export interface McpPromptDescriptor {
  name: string;
  title: string;
  description: string;
  arguments: Array<{ name: string; description: string; required?: boolean }>;
}

export interface McpConnectionTestResult {
  clientId: string;
  checkedAt: string;
  agentHealthy?: boolean;
  reachable: boolean;
  authValid: boolean;
  handshakeOk: boolean;
  externalClientVerified?: boolean;
  lastExternalInitializeAt?: string | null;
  protocolVersion: string | null;
  serverName: string | null;
  toolsDiscovered: string[];
  resourcesDiscovered: string[];
  capabilities?: Record<string, unknown>;
  latencyMs: number;
  errorCode?: string;
  errorMessage?: string;
}

export interface OpenLocationRequest {
  targetId:
    | 'hostline-data'
    | 'hostline-logs'
    | 'hostline-config'
    | 'claude-desktop-config'
    | 'codex-config'
    | 'antigravity-config'
    | 'cursor-config';
}

export interface OpenLocationResult {
  supported: boolean;
  targetId: OpenLocationRequest['targetId'];
  resolvedPath: string;
  opened: boolean;
  message: string;
}

export interface AgentLogEntry {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  component: string;
  message: string;
}

export interface DependencyCheckItem {
  id: string;
  name: string;
  required: boolean;
  minVersion?: string;
  detectedVersion: string | null;
  status: 'ok' | 'missing' | 'incompatible' | 'optional_missing';
  wingetId?: string;
  notes?: string;
}

export interface SecurityPolicy {
  bindAddress: '127.0.0.1' | '::1';
  port: number;
  requireOriginMatch: boolean;
  requireCsrfHeader: boolean;
  dpapiVaultSealed: boolean;
  dpapiVaultRecovered?: boolean;
  plaintextCredentialsExported?: boolean;
  remoteTunnelEnabled: boolean;
  maxRequestBodyBytes: number;
  defaultCommandTimeoutMs: number;
  blockedCommandPatterns: string[];
  confirmOnDelete: boolean;
  confirmOnProcessTerminate: boolean;
  confirmOnOutsideCwd: boolean;
  confirmOnWrite?: boolean;
  confirmOnExec?: boolean;
  allowedRoots?: string[];
  allowedExecutables?: string[];
  allowScriptHosts?: boolean;
  maxOutputBytes?: number;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  severity: 'info' | 'warning' | 'critical';
  actor: string;
  action: string;
  target: string;
  outcome: 'allowed' | 'blocked' | 'confirmed' | 'failed';
  requestId: string;
}

export type TunnelProvider =
  | 'none'
  | 'cloudflared-quick'
  | 'custom-https';

export type TunnelStatus =
  | 'disabled'
  | 'starting'
  | 'connected'
  | 'failed'
  | 'stopping'
  | 'stopped';

export interface NetworkStatus {
  loopbackHost: string;
  port: number;
  listening: boolean;
  tlsMode: 'loopback-http' | 'local-ca-tls';
  allowedOrigins: string[];
  activeSseSubscribers: number;
  tunnelEnabled: boolean;
  tunnelProvider: TunnelProvider;
  tunnelEndpoint: string | null;
  tunnelStatus?: TunnelStatus;
  tunnelBinaryAvailable?: boolean;
  tunnelBinaryPath?: string | null;
  tunnelLastError?: string | null;
  tunnelStartedAt?: string | null;
  tunnelLastCheckedAt?: string | null;
  tunnelLatencyMs?: number | null;
  tunnelReachable?: boolean;
  customTunnelUrl?: string | null;
  webAiOrigins?: string[];
  lastHealthCheckMs: number;
  bytesInLastMin: number;
  bytesOutLastMin: number;
}

export interface RootConfigInput {
  path: string;
  label?: string;
  access?: 'read-only' | 'read-write';
  allowDelete?: boolean;
  clientIds?: string[];
}

export interface RootConfigPatch {
  label?: string;
  access?: 'read-only' | 'read-write';
  allowDelete?: boolean;
  clientIds?: string[];
}

export interface SecurityPolicyPatch {
  confirmOnWrite?: boolean;
  confirmOnDelete?: boolean;
  confirmOnExec?: boolean;
  confirmOnProcessTerminate?: boolean;
  confirmOnOutsideCwd?: boolean;
  allowScriptHosts?: boolean;
  allowedExecutables?: string[];
  defaultCommandTimeoutMs?: number;
  maxOutputBytes?: number;
}

export interface TunnelConfigPatch {
  tunnelProvider?: TunnelProvider;
  customTunnelUrl?: string | null;
  allowedOrigins?: string[];
  webAiOrigins?: string[];
}

export interface AgentConfigSnapshot {
  version: string;
  host: string;
  port: number;
  allowedOrigins: string[];
  allowedRoots: string[];
  roots?: Array<{
    id: string;
    path: string;
    label: string;
    access: 'read-only' | 'read-write';
    allowDelete: boolean;
    clientIds: string[];
    addedAt: string;
  }>;
  allowedExecutables: string[];
  blockedCommandPatterns: string[];
  allowScriptHosts: boolean;
  confirmOnWrite: boolean;
  confirmOnDelete: boolean;
  confirmOnExec: boolean;
  confirmOnProcessTerminate: boolean;
  confirmOnOutsideCwd: boolean;
  maxRequestBodyBytes: number;
  maxOutputBytes: number;
  defaultCommandTimeoutMs: number;
  maxConcurrentRequests?: number;
  tunnel?: {
    enabled: boolean;
    provider: TunnelProvider;
    customUrl: string | null;
    webAiOrigins: string[];
  };
}

export interface InstallerDiscoveryReport {
  windowsVersion: string;
  architecture: 'x64' | 'arm64';
  volumesDiscovered: number;
  portAvailable: boolean;
  conflictingPid: number | null;
  existingInstallDetected: boolean;
  chromeDetected: boolean;
  requiresUserConfirmation: true;
  plannedInstallDir: string;
  changesSummary: string[];
}
