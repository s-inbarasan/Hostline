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
  status: 'queued' | 'running' | 'completed' | 'denied' | 'cancelled' | 'error';
  durationMs: number;
  exitCode?: number;
  errorMessage?: string;
}

export interface SecurityPolicy {
  bindAddress: '127.0.0.1' | '::1';
  port: number;
  requireOriginMatch: boolean;
  requireCsrfHeader: boolean;
  dpapiVaultSealed: boolean;
  remoteTunnelEnabled: boolean;
  maxRequestBodyBytes: number;
  defaultCommandTimeoutMs: number;
  blockedCommandPatterns: string[];
  confirmOnDelete: boolean;
  confirmOnProcessTerminate: boolean;
  confirmOnOutsideCwd: boolean;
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

export interface NetworkStatus {
  loopbackHost: string;
  port: number;
  listening: boolean;
  tlsMode: 'loopback-http' | 'local-ca-tls';
  allowedOrigins: string[];
  activeSseSubscribers: number;
  tunnelEnabled: boolean;
  tunnelProvider: 'none' | 'cloudflare-named' | 'wireguard-peer';
  tunnelEndpoint: string | null;
  lastHealthCheckMs: number;
  bytesInLastMin: number;
  bytesOutLastMin: number;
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
