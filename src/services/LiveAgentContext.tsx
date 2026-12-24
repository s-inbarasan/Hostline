import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { HostlineAgentClient } from '../../packages/agent-stub/http-client';
import type {
  AgentEvent,
  AgentLogEntry,
  ApprovalRequest,
  AuditEntry,
  ClientConnection,
  ConnectionState,
  InstallationIdentity,
  InventoryScanState,
  McpConnectionTestResult,
  McpResourceDescriptor,
  McpServerIdentity,
  McpToolDefinition,
  OpenLocationRequest,
  OpenLocationResult,
  SecurityPolicy,
  StorageVolume,
  SystemSnapshot,
  ToolCallRecord,
} from '../../packages/protocol';
import { BRAND } from '../config/brand';

export interface LiveNotice {
  id: string;
  tone: 'info' | 'ok' | 'warn' | 'err';
  text: string;
}

interface LiveAgentContextValue {
  baseUrl: string;
  connectionState: ConnectionState;
  lastError: string | null;
  hasCredentials: boolean;
  connect: (opts: { baseUrl: string; operatorToken: string; csrfToken: string }) => Promise<boolean>;
  disconnect: () => void;
  refreshAll: () => Promise<void>;
  identity: McpServerIdentity | null;
  installation: InstallationIdentity | null;
  system: SystemSnapshot | null;
  volumes: StorageVolume[];
  inventory: InventoryScanState | null;
  clients: ClientConnection[];
  tools: McpToolDefinition[];
  resources: McpResourceDescriptor[];
  approvals: ApprovalRequest[];
  toolCalls: ToolCallRecord[];
  policy: SecurityPolicy | null;
  audit: AuditEntry[];
  logs: AgentLogEntry[];
  connectionTests: Record<string, McpConnectionTestResult>;
  decideApproval: (approvalId: string, decision: 'approve' | 'deny', note?: string) => Promise<void>;
  testClientConnection: (clientId: string) => Promise<McpConnectionTestResult | null>;
  updateClientStatus: (clientId: string, status: ClientConnection['status']) => Promise<void>;
  rotateClientToken: (clientId: string) => Promise<string | null>;
  cancelToolCall: (requestId: string) => Promise<void>;
  openConfigLocation: (targetId: OpenLocationRequest['targetId']) => Promise<OpenLocationResult | null>;
  readResource: (uri: string) => Promise<{ mimeType: string; text: string } | null>;
  startInventoryScan: (opts?: { elevatedScan?: boolean }) => Promise<void>;
  cancelInventoryScan: () => Promise<void>;
  syncInventory: () => Promise<void>;
  refreshInventory: () => Promise<void>;
  notices: LiveNotice[];
  dismissNotice: (id: string) => void;
}

const LiveAgentContext = createContext<LiveAgentContextValue | null>(null);

const DEFAULT_BASE_URL = `http://${BRAND.loopbackHost}:${BRAND.defaultPort}`;

export function LiveAgentProvider({ children }: { children: React.ReactNode }) {
  // Keep operator tokens strictly in React memory (never localStorage or sessionStorage).
  const [baseUrl, setBaseUrl] = useState(DEFAULT_BASE_URL);
  const operatorTokenRef = useRef<string | null>(null);
  const csrfTokenRef = useRef<string | null>(null);
  const [hasCredentials, setHasCredentials] = useState(false);

  const [connectionState, setConnectionState] = useState<ConnectionState>('offline');
  const [lastError, setLastError] = useState<string | null>(null);
  const [identity, setIdentity] = useState<McpServerIdentity | null>(null);
  const [installation, setInstallation] = useState<InstallationIdentity | null>(null);
  const [system, setSystem] = useState<SystemSnapshot | null>(null);
  const [volumes, setVolumes] = useState<StorageVolume[]>([]);
  const [inventory, setInventory] = useState<InventoryScanState | null>(null);
  const [clients, setClients] = useState<ClientConnection[]>([]);
  const [tools, setTools] = useState<McpToolDefinition[]>([]);
  const [resources, setResources] = useState<McpResourceDescriptor[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [toolCalls, setToolCalls] = useState<ToolCallRecord[]>([]);
  const [policy, setPolicy] = useState<SecurityPolicy | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [logs, setLogs] = useState<AgentLogEntry[]>([]);
  const [connectionTests, setConnectionTests] = useState<Record<string, McpConnectionTestResult>>({});
  const [notices, setNotices] = useState<LiveNotice[]>([]);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  const pushNotice = useCallback((tone: LiveNotice['tone'], text: string) => {
    const id = `live_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`;
    setNotices((prev) => [{ id, tone, text }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setNotices((prev) => prev.filter((n) => n.id !== id));
    }, 5000);
  }, []);

  const dismissNotice = useCallback((id: string) => {
    setNotices((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const client = useMemo(() => {
    try {
      return new HostlineAgentClient({
        baseUrl,
        getAccessToken: () => operatorTokenRef.current,
        getCsrfToken: () => csrfTokenRef.current,
        timeoutMs: 8000,
      });
    } catch {
      return null;
    }
  }, [baseUrl]);

  const stopSse = useCallback(() => {
    unsubscribeRef.current?.();
    unsubscribeRef.current = null;
  }, []);

  const applyEvent = useCallback((event: AgentEvent) => {
    if (event.type === 'approval.requested' || event.type === 'approval.resolved') {
      const payload = event.payload as ApprovalRequest;
      setApprovals((prev) => {
        const idx = prev.findIndex((a) => a.approvalId === payload.approvalId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = payload;
          return next;
        }
        return [payload, ...prev];
      });
      if (event.type === 'approval.requested') {
        pushNotice('warn', `Approval needed: ${payload.clientName} requested ${payload.toolName}.`);
      }
    } else if (
      event.type === 'mcp.tool_call.started' ||
      event.type === 'mcp.tool_call.completed' ||
      event.type === 'mcp.tool_call.cancelled'
    ) {
      const rec = event.payload as ToolCallRecord;
      setToolCalls((prev) => {
        const idx = prev.findIndex((t) => t.requestId === rec.requestId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = rec;
          return next;
        }
        return [rec, ...prev].slice(0, 150);
      });
    } else if (event.type === 'client.connected' || event.type === 'client.disconnected') {
      const cli = event.payload as ClientConnection;
      setClients((prev) => {
        const idx = prev.findIndex((c) => c.clientId === cli.clientId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = cli;
          return next;
        }
        return [...prev, cli];
      });
    } else if (event.type === 'mcp.client.tested') {
      const res = event.payload as McpConnectionTestResult;
      setConnectionTests((prev) => ({ ...prev, [res.clientId]: res }));
    } else if (event.type === 'audit.appended') {
      const entry = event.payload as AuditEntry;
      setAudit((prev) => [entry, ...prev].slice(0, 150));
    } else if (
      event.type === 'inventory.scan.started' ||
      event.type === 'inventory.scan.progress' ||
      event.type === 'inventory.scan.completed' ||
      event.type === 'inventory.scan.cancelled' ||
      event.type === 'inventory.scan.failed' ||
      event.type === 'inventory.synced'
    ) {
      const state = event.payload as InventoryScanState;
      setInventory(state);
      if (event.type === 'inventory.scan.completed' || event.type === 'inventory.synced') {
        pushNotice('ok', 'System tool scan & sync completed.');
      } else if (event.type === 'inventory.scan.failed') {
        pushNotice('err', state.errorMessage || 'System tool scan failed.');
      }
    }
  }, [pushNotice]);

  const refreshAllWithClient = useCallback(async (activeClient: HostlineAgentClient) => {
    const [
      idRes,
      installRes,
      sysRes,
      volRes,
      invRes,
      cliRes,
      toolsRes,
      resRes,
      apprRes,
      actRes,
      polRes,
      audRes,
      logRes,
    ] = await Promise.all([
      activeClient.getServerIdentity(),
      activeClient.getInstallationIdentity(),
      activeClient.getSystemSnapshot(),
      activeClient.getVolumes(),
      activeClient.getInventory(),
      activeClient.listClients(),
      activeClient.listTools(),
      activeClient.listMcpResources(),
      activeClient.listApprovals(),
      activeClient.listToolCalls(100),
      activeClient.getSecurityPolicy(),
      activeClient.listAudit(100),
      activeClient.listLogs(100),
    ]);

    if (!idRes.ok) {
      setConnectionState(idRes.error.code === 'AGENT_OFFLINE' ? 'offline' : 'error');
      setLastError(idRes.error.message);
      return false;
    }

    setIdentity(idRes.data);
    if (installRes.ok) setInstallation(installRes.data);
    if (sysRes.ok) setSystem(sysRes.data);
    if (volRes.ok) setVolumes(volRes.data);
    if (invRes.ok) setInventory(invRes.data);
    if (cliRes.ok) setClients(cliRes.data);
    if (toolsRes.ok) setTools(toolsRes.data);
    if (resRes.ok) setResources(resRes.data);
    if (apprRes.ok) setApprovals(apprRes.data);
    if (actRes.ok) setToolCalls(actRes.data);
    if (polRes.ok) setPolicy(polRes.data);
    if (audRes.ok) setAudit(audRes.data);
    if (logRes.ok) setLogs(logRes.data);
    setConnectionState('online');
    setLastError(null);
    return true;
  }, []);

  const refreshAll = useCallback(async () => {
    if (!client || !operatorTokenRef.current) return;
    await refreshAllWithClient(client);
  }, [client, refreshAllWithClient]);

  const connect = useCallback(
    async (opts: { baseUrl: string; operatorToken: string; csrfToken: string }) => {
      stopSse();
      setConnectionState('reconnecting');
      setLastError(null);

      let nextClient: HostlineAgentClient;
      try {
        nextClient = new HostlineAgentClient({
          baseUrl: opts.baseUrl.trim(),
          getAccessToken: () => operatorTokenRef.current,
          getCsrfToken: () => csrfTokenRef.current,
          timeoutMs: 8000,
        });
      } catch (err) {
        setConnectionState('error');
        setLastError(err instanceof Error ? err.message : 'Invalid loopback agent URL.');
        return false;
      }

      operatorTokenRef.current = opts.operatorToken.trim();
      csrfTokenRef.current = opts.csrfToken.trim();
      setBaseUrl(opts.baseUrl.trim());
      setHasCredentials(Boolean(operatorTokenRef.current));

      const ok = await refreshAllWithClient(nextClient);
      if (!ok) {
        pushNotice('err', 'Could not authenticate with the local Hostline agent.');
        return false;
      }

      unsubscribeRef.current = nextClient.subscribeEvents(
        (evt) => {
          setConnectionState('online');
          applyEvent(evt);
        },
        () => {
          setConnectionState('reconnecting');
        }
      );
      pushNotice('ok', 'Connected to live local Hostline agent over SSE.');
      return true;
    },
    [applyEvent, pushNotice, refreshAllWithClient, stopSse]
  );

  const disconnect = useCallback(() => {
    stopSse();
    operatorTokenRef.current = null;
    csrfTokenRef.current = null;
    setHasCredentials(false);
    setConnectionState('offline');
    setLastError(null);
    setIdentity(null);
    setInstallation(null);
    setSystem(null);
    setVolumes([]);
    setInventory(null);
    setClients([]);
    setTools([]);
    setResources([]);
    setApprovals([]);
    setToolCalls([]);
    setPolicy(null);
    setAudit([]);
    setLogs([]);
    setConnectionTests({});
    pushNotice('info', 'Disconnected from local Hostline agent. Credentials cleared from memory.');
  }, [pushNotice, stopSse]);

  useEffect(() => () => stopSse(), [stopSse]);

  const decideApproval = useCallback(
    async (approvalId: string, decision: 'approve' | 'deny', note?: string) => {
      if (!client) return;
      const res = await client.decideApproval(approvalId, { decision, note });
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return;
      }
      setApprovals((prev) => prev.map((a) => (a.approvalId === approvalId ? res.data : a)));
      pushNotice(decision === 'approve' ? 'ok' : 'info', `Approval ${approvalId} marked ${res.data.status}.`);
    },
    [client, pushNotice]
  );

  const testClientConnection = useCallback(
    async (clientId: string) => {
      if (!client) return null;
      const res = await client.testClientConnection(clientId);
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return null;
      }
      setConnectionTests((prev) => ({ ...prev, [clientId]: res.data }));
      pushNotice(
        res.data.handshakeOk ? 'ok' : 'warn',
        res.data.handshakeOk
          ? `Handshake OK — discovered ${res.data.toolsDiscovered.length} tools.`
          : res.data.errorMessage ?? 'Connection test failed.'
      );
      return res.data;
    },
    [client, pushNotice]
  );

  const updateClientStatus = useCallback(
    async (clientId: string, status: ClientConnection['status']) => {
      if (!client) return;
      const res = await client.updateClientStatus(clientId, status);
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return;
      }
      setClients((prev) => prev.map((c) => (c.clientId === clientId ? res.data : c)));
      pushNotice('info', `Updated ${res.data.displayName} status to ${res.data.status}.`);
    },
    [client, pushNotice]
  );

  const rotateClientToken = useCallback(
    async (clientId: string) => {
      if (!client) return null;
      const res = await client.rotateClientToken(clientId);
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return null;
      }
      setClients((prev) => prev.map((c) => (c.clientId === clientId ? res.data.client : c)));
      pushNotice('warn', `Rotated token for ${res.data.client.displayName}. Update client config with the new token.`);
      return res.data.issuedToken;
    },
    [client, pushNotice]
  );

  const cancelToolCall = useCallback(
    async (requestId: string) => {
      if (!client) return;
      const res = await client.cancelToolCall(requestId);
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return;
      }
      setToolCalls((prev) => prev.map((t) => (t.requestId === requestId ? res.data : t)));
      pushNotice('info', `Cancelled active request ${requestId}.`);
    },
    [client, pushNotice]
  );

  const openConfigLocation = useCallback(
    async (targetId: OpenLocationRequest['targetId']) => {
      if (!client) return null;
      const res = await client.openConfigLocation({ targetId });
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return null;
      }
      pushNotice(res.data.opened ? 'ok' : 'warn', res.data.message);
      return res.data;
    },
    [client, pushNotice]
  );

  const readResource = useCallback(
    async (uri: string) => {
      if (!client) return null;
      const res = await client.readMcpResource(uri);
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return null;
      }
      return { mimeType: res.data.mimeType, text: res.data.text };
    },
    [client, pushNotice]
  );

  const refreshInventory = useCallback(async () => {
    if (!client) return;
    const res = await client.getInventory();
    if (res.ok) setInventory(res.data);
  }, [client]);

  const startInventoryScan = useCallback(
    async (opts?: { elevatedScan?: boolean }) => {
      if (!client) return;
      const res = await client.startInventoryScan({ elevated: Boolean(opts?.elevatedScan) });
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return;
      }
      setInventory(res.data);
      pushNotice('info', opts?.elevatedScan ? 'Started UAC scan-only inventory pass.' : 'Started system tool scan.');
    },
    [client, pushNotice]
  );

  const cancelInventoryScan = useCallback(async () => {
    if (!client) return;
    const res = await client.cancelInventoryScan();
    if (!res.ok) {
      pushNotice('err', res.error.message);
      return;
    }
    setInventory(res.data);
    pushNotice('info', 'Cancelled running system scan.');
  }, [client, pushNotice]);

  const syncInventory = useCallback(async () => {
    if (!client) return;
    const res = await client.syncInventory();
    if (!res.ok) {
      pushNotice('err', res.error.message);
      return;
    }
    setInventory(res.data);
    const volRes = await client.getVolumes();
    if (volRes.ok) setVolumes(volRes.data);
    pushNotice('ok', 'Scanned system tools and synced dashboard inventory.');
  }, [client, pushNotice]);

  return (
    <LiveAgentContext.Provider
      value={{
        baseUrl,
        connectionState,
        lastError,
        hasCredentials,
        connect,
        disconnect,
        refreshAll,
        identity,
        installation,
        system,
        volumes,
        inventory,
        clients,
        tools,
        resources,
        approvals,
        toolCalls,
        policy,
        audit,
        logs,
        connectionTests,
        decideApproval,
        testClientConnection,
        updateClientStatus,
        rotateClientToken,
        cancelToolCall,
        openConfigLocation,
        readResource,
        startInventoryScan,
        cancelInventoryScan,
        syncInventory,
        refreshInventory,
        notices,
        dismissNotice,
      }}
    >
      {children}
    </LiveAgentContext.Provider>
  );
}

export function useLiveAgent() {
  const ctx = useContext(LiveAgentContext);
  if (!ctx) throw new Error('useLiveAgent must be used inside LiveAgentProvider');
  return ctx;
}
