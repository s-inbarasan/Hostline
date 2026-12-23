/**
 * Production localhost HTTP/SSE adapter contract for the future native Windows agent.
 *
 * IMPORTANT: This module contains NO mock data and NEVER falls back to preview fixtures.
 * In web deployments without a running local Hostline agent on 127.0.0.1:48721,
 * calls resolve to a structured AGENT_OFFLINE error.
 */

import type {
  AgentEvent,
  ClientConnection,
  DirectoryListingRequest,
  DirectoryListingResponse,
  ProcessEntry,
  ResultEnvelope,
  SecurityPolicy,
  StorageVolume,
  SystemSnapshot,
  TerminalSession,
  ToolCallRecord,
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
    if (!['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname)) {
      throw new Error(
        `Refusing to initialize HostlineAgentClient against non-loopback host: ${parsed.hostname}`
      );
    }
    this.config = config;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<ResultEnvelope<T>> {
    const requestId = crypto.randomUUID();
    const token = this.config.getAccessToken();
    const csrf = this.config.getCsrfToken();
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), this.config.timeoutMs ?? 8000);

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
        credentials: 'same-origin',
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
              : 'Native Hostline agent is not reachable on loopback.',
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

  getSystemSnapshot() {
    return this.request<SystemSnapshot>('/api/v1/system');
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

  listClients() {
    return this.request<ClientConnection[]>('/api/v1/mcp/clients');
  }

  listToolCalls(limit = 100) {
    return this.request<ToolCallRecord[]>(`/api/v1/mcp/activity?limit=${limit}`);
  }

  getSecurityPolicy() {
    return this.request<SecurityPolicy>('/api/v1/security/policy');
  }

  subscribeEvents(onEvent: (event: AgentEvent) => void, onError?: () => void): () => void {
    const source = new EventSource(`${this.config.baseUrl}/api/v1/events`);
    source.onmessage = (message) => {
      try {
        onEvent(JSON.parse(message.data) as AgentEvent);
      } catch {
        // Malformed frames are ignored rather than crashing the UI stream.
      }
    };
    source.onerror = () => {
      onError?.();
    };
    return () => source.close();
  }
}
