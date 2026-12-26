/**
 * Production localhost HTTP/SSE adapter contract for the future native Windows agent.
 *
 * IMPORTANT: This module contains NO mock data and NEVER falls back to preview fixtures.
 * In web deployments without a running local Hostline agent on 127.0.0.1:48721,
 * calls resolve to a structured AGENT_OFFLINE error.
 */

import type {
  AgentConfigSnapshot,
  AgentEvent,
  AgentLogEntry,
  AllowlistedRoot,
  ApprovalDecision,
  ApprovalRequest,
  AuditEntry,
  ClientConnection,
  ClientVendor,
  DirectoryListingRequest,
  DirectoryListingResponse,
  InstallationIdentity,
  InventoryScanState,
  McpConnectionTestResult,
  McpResourceContent,
  McpResourceDescriptor,
  McpServerIdentity,
  McpToolDefinition,
  NetworkStatus,
  OpenLocationRequest,
  OpenLocationResult,
  ProcessEntry,
  ResultEnvelope,
  RootConfigInput,
  RootConfigPatch,
  SecurityPolicy,
  SecurityPolicyPatch,
  StorageVolume,
  SystemSnapshot,
  TerminalSession,
  ToolCallRecord,
  TunnelConfigPatch,
} from '../protocol';

export interface HostlineAgentConfig {
  baseUrl: string; // Strictly http://127.0.0.1:48721 by default
  getAccessToken: () => string | null;
  getCsrfToken: () => string | null;
  timeoutMs?: number;
}

export class HostlineAgentClient {
  private readonly config: HostlineAgentConfig;

  constructor(config: HostlineAgentConfig) {
    const parsed = new URL(config.baseUrl);
    const loopbackHosts = ['127.0.0.1', '::1', '[::1]'];
    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      !loopbackHosts.includes(parsed.hostname) ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      (parsed.pathname !== '/' && parsed.pathname !== '')
    ) {
      throw new Error(
        `Refusing unsafe Hostline agent URL. Expected an HTTP(S) loopback origin; received: ${parsed.origin}`
      );
    }
    this.config = { ...config, baseUrl: parsed.origin };
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    timeoutMsOverride?: number
  ): Promise<ResultEnvelope<T>> {
    const requestId = crypto.randomUUID();
    const token = this.config.getAccessToken();
    const csrf = this.config.getCsrfToken();
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => controller.abort(),
      timeoutMsOverride ?? this.config.timeoutMs ?? 8000
    );

    try {
      const headers = new Headers(init.headers);
      headers.set('Accept', 'application/json');
      headers.set('X-Hostline-Request-Id', requestId);
      if (token) headers.set('Authorization', `Bearer ${token}`);
      if (init.method && init.method !== 'GET' && csrf) {
        headers.set('X-Hostline-CSRF', csrf);
      }

      const response = await fetch(`${this.config.baseUrl}${path}`, {
        ...init,
        headers,
        signal: controller.signal,
        credentials: 'omit',
      });

      const body = (await response.json()) as ResultEnvelope<T>;
      return body;
    } catch (error) {
      return {
        ok: false,
        requestId,
        timestamp: new Date().toISOString(),
        error: {
          code: error instanceof DOMException && error.name === 'AbortError' ? 'TIMEOUT' : 'AGENT_OFFLINE',
          message:
            error instanceof DOMException && error.name === 'AbortError'
              ? 'Local Hostline agent did not respond before timeout.'
              : 'Could not reach your local Hostline agent. Confirm Hostline is running (Desktop Controller option 1), or if you opened this page from a public website, allow Local Network Access in your browser or use the local dashboard URL.',
          requestId,
          retryable: true,
        },
      };
    } finally {
      window.clearTimeout(timer);
    }
  }

  getHealth() {
    return this.request<{ status: 'healthy'; version: string; uptimeSeconds: number }>('/api/v1/health');
  }

  pairWithCode(code: string) {
    return this.request<{
      operatorToken: string;
      csrfToken: string;
      baseUrl: string;
      pairedAt: string;
    }>('/api/v1/auth/pair', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code.trim() }),
    });
  }

  getSystemSnapshot() {
    return this.request<SystemSnapshot>('/api/v1/system');
  }

  getInstallationIdentity() {
    return this.request<InstallationIdentity>('/api/v1/installation');
  }

  getInventory() {
    return this.request<InventoryScanState>('/api/v1/inventory');
  }

  getInventoryStatus() {
    return this.request<InventoryScanState>('/api/v1/inventory/status');
  }

  startInventoryScan(options?: { elevated?: boolean }) {
    return this.request<InventoryScanState>('/api/v1/inventory/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ elevated: Boolean(options?.elevated) }),
    });
  }

  cancelInventoryScan() {
    return this.request<InventoryScanState>('/api/v1/inventory/cancel', {
      method: 'POST',
    });
  }

  syncInventory() {
    // Use async start endpoint so browsers never hit default 8s request timeout.
    return this.startInventoryScan({ elevated: false });
  }

  getVolumes() {
    return this.request<StorageVolume[]>('/api/v1/storage/volumes');
  }

  listDirectory(params: DirectoryListingRequest) {
    const qs = new URLSearchParams({ path: params.path });
    if (params.includeHidden) qs.set('includeHidden', 'true');
    if (params.cursor) qs.set('cursor', params.cursor);
    if (params.limit) qs.set('limit', String(params.limit));
    return this.request<DirectoryListingResponse>(`/api/v1/fs/list?${qs.toString()}`);
  }

  listTerminals() {
    return this.request<TerminalSession[]>('/api/v1/terminals');
  }

  listProcesses() {
    return this.request<ProcessEntry[]>('/api/v1/processes');
  }

  terminateProcess(pid: number) {
    return this.request<{ pid: number; terminated: boolean }>(`/api/v1/processes/${pid}/terminate`, {
      method: 'POST',
    });
  }

  listRoots() {
    return this.request<AllowlistedRoot[]>('/api/v1/roots');
  }

  addRoot(input: RootConfigInput) {
    return this.request<AllowlistedRoot>('/api/v1/roots', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  }

  updateRoot(rootId: string, patch: RootConfigPatch) {
    return this.request<AllowlistedRoot>(`/api/v1/roots/${encodeURIComponent(rootId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  }

  removeRoot(rootId: string) {
    return this.request<{ removed: boolean; rootId: string }>(`/api/v1/roots/${encodeURIComponent(rootId)}`, {
      method: 'DELETE',
    });
  }

  listClients() {
    return this.request<ClientConnection[]>('/api/v1/mcp/clients');
  }

  createClient(input: {
    displayName: string;
    vendor: ClientVendor;
    iconSlug: string;
    allowedToolCategories: McpToolDefinition['category'][];
  }) {
    return this.request<{ client: ClientConnection; issuedToken: string }>('/api/v1/mcp/clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  }

  updateClientStatus(clientId: string, status: ClientConnection['status']) {
    return this.request<ClientConnection>(`/api/v1/mcp/clients/${encodeURIComponent(clientId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
  }

  rotateClientToken(clientId: string) {
    return this.request<{ client: ClientConnection; issuedToken: string }>(
      `/api/v1/mcp/clients/${encodeURIComponent(clientId)}/rotate-token`,
      { method: 'POST' }
    );
  }

  testClientConnection(clientId: string) {
    return this.request<McpConnectionTestResult>(
      `/api/v1/mcp/clients/${encodeURIComponent(clientId)}/test`,
      { method: 'POST' }
    );
  }

  listTools() {
    return this.request<McpToolDefinition[]>('/api/v1/mcp/tools');
  }

  getServerIdentity() {
    return this.request<McpServerIdentity>('/api/v1/mcp/identity');
  }

  listMcpResources() {
    return this.request<McpResourceDescriptor[]>('/api/v1/mcp/resources');
  }

  readMcpResource(uri: string) {
    const qs = new URLSearchParams({ uri });
    return this.request<McpResourceContent>(`/api/v1/mcp/resources/read?${qs.toString()}`);
  }

  listToolCalls(limit = 100) {
    return this.request<ToolCallRecord[]>(`/api/v1/mcp/activity?limit=${limit}`);
  }

  cancelToolCall(requestId: string) {
    return this.request<ToolCallRecord>(
      `/api/v1/mcp/activity/${encodeURIComponent(requestId)}/cancel`,
      { method: 'POST' }
    );
  }

  listApprovals() {
    return this.request<ApprovalRequest[]>('/api/v1/approvals');
  }

  decideApproval(approvalId: string, decision: ApprovalDecision) {
    return this.request<ApprovalRequest>(`/api/v1/approvals/${encodeURIComponent(approvalId)}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(decision),
    });
  }

  openConfigLocation(payload: OpenLocationRequest) {
    return this.request<OpenLocationResult>('/api/v1/fs/open-location', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  pickFolder() {
    return this.request<{ supported: boolean; cancelled: boolean; path: string | null; message?: string }>(
      '/api/v1/fs/pick-folder',
      { method: 'POST' },
      95000
    );
  }

  getSecurityPolicy() {
    return this.request<SecurityPolicy>('/api/v1/security/policy');
  }

  updateSecurityPolicy(patch: SecurityPolicyPatch) {
    return this.request<SecurityPolicy>('/api/v1/security/policy', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  }

  getNetworkStatus() {
    return this.request<NetworkStatus>('/api/v1/network');
  }

  updateTunnelConfig(patch: TunnelConfigPatch) {
    return this.request<NetworkStatus>('/api/v1/network/tunnel', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  }

  startTunnel(options?: { provider?: NetworkStatus['tunnelProvider']; customTunnelUrl?: string | null }) {
    return this.request<NetworkStatus>('/api/v1/network/tunnel/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options ?? {}),
    });
  }

  stopTunnel() {
    return this.request<NetworkStatus>('/api/v1/network/tunnel/stop', {
      method: 'POST',
    });
  }

  checkTunnel() {
    return this.request<NetworkStatus>('/api/v1/network/tunnel/check', {
      method: 'POST',
    });
  }

  getConfig() {
    return this.request<AgentConfigSnapshot>('/api/v1/config');
  }

  saveConfig(config: Partial<AgentConfigSnapshot>) {
    return this.request<AgentConfigSnapshot>('/api/v1/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
  }

  listAudit(limit = 100) {
    return this.request<AuditEntry[]>(`/api/v1/audit?limit=${limit}`);
  }

  listLogs(limit = 150) {
    return this.request<AgentLogEntry[]>(`/api/v1/logs?limit=${limit}`);
  }

  clearLogs() {
    return this.request<{ cleared: number }>('/api/v1/logs/clear', {
      method: 'POST',
    });
  }

  subscribeEvents(onEvent: (event: AgentEvent) => void, onError?: () => void): () => void {
    const controller = new AbortController();
    let closed = false;
    let retryDelay = 1000;
    let retryTimer: number | null = null;
    let retryResolve: (() => void) | null = null;
    let lastEventId: string | null = null;

    const connect = async () => {
      while (!closed) {
        const attemptStartedAt = Date.now();
        let receivedEvent = false;
        try {
          const token = this.config.getAccessToken();
          const csrf = this.config.getCsrfToken();
          if (!token) {
            onError?.();
            return;
          }

          const headers = new Headers({
            Accept: 'text/event-stream',
            Authorization: `Bearer ${token}`,
          });
          if (csrf) headers.set('X-Hostline-CSRF', csrf);
          if (lastEventId) headers.set('Last-Event-ID', lastEventId);

          const response = await fetch(`${this.config.baseUrl}/api/v1/events`, {
            method: 'GET',
            headers,
            signal: controller.signal,
            cache: 'no-store',
            credentials: 'omit',
          });
          if (response.status === 401 || response.status === 403) {
            onError?.();
            return;
          }
          if (!response.ok || !response.body) {
            throw new Error(`Hostline event stream failed with HTTP ${response.status}`);
          }

          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';

          while (!closed) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            while (true) {
              const boundary = buffer.search(/\r?\n\r?\n/);
              if (boundary < 0) break;
              const frame = buffer.slice(0, boundary);
              const separator = buffer.slice(boundary).match(/^\r?\n\r?\n/)?.[0] ?? '\n\n';
              buffer = buffer.slice(boundary + separator.length);

              const data: string[] = [];
              for (const line of frame.split(/\r?\n/)) {
                if (!line || line.startsWith(':')) continue;
                const colon = line.indexOf(':');
                const field = colon < 0 ? line : line.slice(0, colon);
                const fieldValue = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '');
                if (field === 'id' && !fieldValue.includes('\0')) lastEventId = fieldValue;
                if (field === 'data') data.push(fieldValue);
              }

              if (data.length) {
                receivedEvent = true;
                try {
                  onEvent(JSON.parse(data.join('\n')) as AgentEvent);
                } catch {
                  // Ignore malformed event payloads without terminating the stream.
                }
              }
            }
          }
          if (!closed) throw new Error('Hostline event stream closed unexpectedly.');
        } catch {
          if (closed || controller.signal.aborted) return;
          if (receivedEvent || Date.now() - attemptStartedAt >= 30000) retryDelay = 1000;
          onError?.();
          await new Promise<void>((resolve) => {
            retryResolve = resolve;
            retryTimer = window.setTimeout(resolve, retryDelay);
          });
          retryTimer = null;
          retryResolve = null;
          retryDelay = Math.min(retryDelay * 2, 30000);
        }
      }
    };

    void connect();
    return () => {
      closed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      retryResolve?.();
      retryResolve = null;
      controller.abort();
    };
  }
}
