import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { HostlineAgentClient } from '../../packages/agent-stub/http-client';
import type {
  AgentEvent,
  AgentLogEntry,
  AllowlistedRoot,
  ApprovalRequest,
  AuditEntry,
  ClientConnection,
  ClientVendor,
  ConnectionState,
  DirectoryListingResponse,
  InstallationIdentity,
  InventoryScanState,
  McpConnectionTestResult,
  McpResourceDescriptor,
  McpServerIdentity,
  McpToolDefinition,
  NetworkStatus,
  OpenLocationRequest,
  OpenLocationResult,
  ProcessEntry,
  RootConfigPatch,
  SecurityPolicy,
  SecurityPolicyPatch,
  StorageVolume,
  SystemSnapshot,
  ToolCallRecord,
  TunnelConfigPatch,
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
  pairWithCode: (opts: { baseUrl: string; code: string }) => Promise<boolean>;
  disconnect: () => void;
  refreshAll: () => Promise<void>;
  identity: McpServerIdentity | null;
  installation: InstallationIdentity | null;
  system: SystemSnapshot | null;
  volumes: StorageVolume[];
  inventory: InventoryScanState | null;
  roots: AllowlistedRoot[];
  network: NetworkStatus | null;
  processes: ProcessEntry[];
  clients: ClientConnection[];
  tools: McpToolDefinition[];
  resources: McpResourceDescriptor[];
  approvals: ApprovalRequest[];
  toolCalls: ToolCallRecord[];
  policy: SecurityPolicy | null;
  configJson: string;
  audit: AuditEntry[];
  logs: AgentLogEntry[];
  connectionTests: Record<string, McpConnectionTestResult>;
  decideApproval: (approvalId: string, decision: 'approve' | 'deny', note?: string) => Promise<void>;
  testClientConnection: (clientId: string) => Promise<McpConnectionTestResult | null>;
  createClient: (input: {
    displayName: string;
    vendor: ClientVendor;
    iconSlug: string;
    allowedToolCategories: McpToolDefinition['category'][];
  }) => Promise<{ client: ClientConnection; issuedToken: string } | null>;
  updateClientStatus: (clientId: string, status: ClientConnection['status']) => Promise<void>;
  rotateClientToken: (clientId: string) => Promise<string | null>;
  cancelToolCall: (requestId: string) => Promise<void>;
  openConfigLocation: (targetId: OpenLocationRequest['targetId']) => Promise<OpenLocationResult | null>;
  pickFolder: () => Promise<string | null>;
  readResource: (uri: string) => Promise<{ mimeType: string; text: string } | null>;
  browseDirectory: (path: string, cursor?: string) => Promise<DirectoryListingResponse | null>;
  addRoot: (path: string, label: string, access: 'read-only' | 'read-write', allowDelete?: boolean) => Promise<void>;
  updateRoot: (rootId: string, patch: RootConfigPatch) => Promise<void>;
  toggleRootAccess: (rootId: string) => Promise<void>;
  toggleRootDelete: (rootId: string) => Promise<void>;
  removeRoot: (rootId: string) => Promise<void>;
  terminateProcess: (pid: number) => Promise<void>;
  updatePolicy: (patch: SecurityPolicyPatch) => Promise<boolean>;
  updateNetwork: (patch: TunnelConfigPatch) => Promise<void>;
  startTunnel: (opts?: { provider?: NetworkStatus['tunnelProvider']; customTunnelUrl?: string | null }) => Promise<void>;
  stopTunnel: () => Promise<void>;
  checkTunnel: () => Promise<void>;
  clearLogs: () => Promise<void>;
  saveConfigJson: (next: string) => Promise<{ ok: boolean; error?: string }>;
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
  const [roots, setRoots] = useState<AllowlistedRoot[]>([]);
  const [network, setNetwork] = useState<NetworkStatus | null>(null);
  const [processes, setProcesses] = useState<ProcessEntry[]>([]);
  const [clients, setClients] = useState<ClientConnection[]>([]);
  const [tools, setTools] = useState<McpToolDefinition[]>([]);
  const [resources, setResources] = useState<McpResourceDescriptor[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [toolCalls, setToolCalls] = useState<ToolCallRecord[]>([]);
  const [policy, setPolicy] = useState<SecurityPolicy | null>(null);
  const [configJson, setConfigJson] = useState<string>('');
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
    } else if (event.type === 'roots.updated') {
      const nextRoots = event.payload as AllowlistedRoot[];
      setRoots(nextRoots);
      setPolicy((prev) => (prev ? { ...prev, allowedRoots: nextRoots.map((r) => r.path) } : prev));
    } else if (event.type === 'tunnel.updated' || event.type === 'network.changed') {
      const nextNet = event.payload as NetworkStatus;
      setNetwork(nextNet);
      setPolicy((prev) => (prev ? { ...prev, remoteTunnelEnabled: nextNet.tunnelEnabled } : prev));
    } else if (event.type === 'policy.updated') {
      setPolicy(event.payload as SecurityPolicy);
    } else if (event.type === 'config.updated') {
      setConfigJson(JSON.stringify(event.payload, null, 2));
    } else if (event.type === 'process.terminated') {
      const p = event.payload as { pid: number };
      setProcesses((prev) => prev.filter((item) => item.pid !== p.pid));
    }
  }, [pushNotice]);

  const refreshAllWithClient = useCallback(async (activeClient: HostlineAgentClient) => {
    const [
      idRes,
      installRes,
      sysRes,
      volRes,
      invRes,
      rootsRes,
      netRes,
      procRes,
      cliRes,
      toolsRes,
      resRes,
      apprRes,
      actRes,
      polRes,
      cfgRes,
      audRes,
      logRes,
    ] = await Promise.all([
      activeClient.getServerIdentity(),
      activeClient.getInstallationIdentity(),
      activeClient.getSystemSnapshot(),
      activeClient.getVolumes(),
      activeClient.getInventory(),
      activeClient.listRoots(),
      activeClient.getNetworkStatus(),
      activeClient.listProcesses(),
      activeClient.listClients(),
      activeClient.listTools(),
      activeClient.listMcpResources(),
      activeClient.listApprovals(),
      activeClient.listToolCalls(100),
      activeClient.getSecurityPolicy(),
      activeClient.getConfig(),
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
    if (rootsRes.ok) setRoots(rootsRes.data);
    if (netRes.ok) setNetwork(netRes.data);
    if (procRes.ok) setProcesses(procRes.data);
    if (cliRes.ok) setClients(cliRes.data);
    if (toolsRes.ok) setTools(toolsRes.data);
    if (resRes.ok) setResources(resRes.data);
    if (apprRes.ok) setApprovals(apprRes.data);
    if (actRes.ok) setToolCalls(actRes.data);
    if (polRes.ok) setPolicy(polRes.data);
    if (cfgRes.ok) setConfigJson(JSON.stringify(cfgRes.data, null, 2));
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

  const pairWithCode = useCallback(
    async (opts: { baseUrl: string; code: string }) => {
      const targetUrl = opts.baseUrl.trim();
      setConnectionState('reconnecting');
      setLastError(null);
      let tempClient: HostlineAgentClient;
      try {
        tempClient = new HostlineAgentClient({
          baseUrl: targetUrl,
          getAccessToken: () => null,
          getCsrfToken: () => null,
          timeoutMs: 8000,
        });
      } catch (err) {
        setConnectionState('error');
        setLastError(err instanceof Error ? err.message : 'Invalid loopback agent URL.');
        return false;
      }
      const res = await tempClient.pairWithCode(opts.code.trim());
      if (!res.ok) {
        setConnectionState(res.error.code === 'AGENT_OFFLINE' ? 'offline' : 'error');
        setLastError(res.error.message);
        pushNotice('err', res.error.message);
        return false;
      }
      return connect({
        baseUrl: res.data.baseUrl || targetUrl,
        operatorToken: res.data.operatorToken,
        csrfToken: res.data.csrfToken,
      });
    },
    [connect, pushNotice]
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
    setRoots([]);
    setNetwork(null);
    setProcesses([]);
    setClients([]);
    setTools([]);
    setResources([]);
    setApprovals([]);
    setToolCalls([]);
    setPolicy(null);
    setConfigJson('');
    setAudit([]);
    setLogs([]);
    setConnectionTests({});
    pushNotice('info', 'Disconnected from local Hostline agent. Credentials cleared from memory.');
  }, [pushNotice, stopSse]);

  useEffect(() => () => stopSse(), [stopSse]);

  // Fallback poll while a scan is actively running so progress survives transient SSE drops
  useEffect(() => {
    if (connectionState !== 'online' || !client || inventory?.status !== 'scanning') return;
    const timer = window.setInterval(async () => {
      const res = await client.getInventory();
      if (res.ok) {
        setInventory(res.data);
        if (res.data.status !== 'scanning') {
          const volRes = await client.getVolumes();
          if (volRes.ok) setVolumes(volRes.data);
        }
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [client, connectionState, inventory?.status]);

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
    pushNotice('info', 'Started system tool scan & sync. Live progress updates automatically.');
  }, [client, pushNotice]);

  const createClient = useCallback(
    async (input: {
      displayName: string;
      vendor: ClientVendor;
      iconSlug: string;
      allowedToolCategories: McpToolDefinition['category'][];
    }) => {
      if (!client) return null;
      const res = await client.createClient(input);
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return null;
      }
      setClients((prev) => [...prev, res.data.client]);
      pushNotice('ok', `Created scoped client "${res.data.client.displayName}". Copy token now.`);
      return res.data;
    },
    [client, pushNotice]
  );

  const browseDirectory = useCallback(
    async (dirPath: string, cursor?: string) => {
      if (!client) return null;
      const res = await client.listDirectory({ path: dirPath, cursor, limit: 250 });
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return null;
      }
      return res.data;
    },
    [client, pushNotice]
  );

  const pickFolder = useCallback(async () => {
    if (!client) return null;
    const res = await client.pickFolder();
    if (!res.ok) {
      pushNotice('err', res.error.message);
      return null;
    }
    if (!res.data.supported && res.data.message) {
      pushNotice('info', res.data.message);
      return null;
    }
    if (res.data.cancelled || !res.data.path) {
      return null;
    }
    return res.data.path;
  }, [client, pushNotice]);

  const addRoot = useCallback(
    async (dirPath: string, label: string, access: 'read-only' | 'read-write', allowDelete = false) => {
      if (!client) return;
      const res = await client.addRoot({ path: dirPath, label, access, allowDelete });
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return;
      }
      setRoots((prev) => [...prev, res.data]);
      pushNotice('ok', `Allowlisted folder ${res.data.path} (${res.data.access}).`);
    },
    [client, pushNotice]
  );

  const updateRoot = useCallback(
    async (rootId: string, patch: RootConfigPatch) => {
      if (!client) return;
      const res = await client.updateRoot(rootId, patch);
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return;
      }
      setRoots((prev) => prev.map((r) => (r.id === rootId ? res.data : r)));
      pushNotice('ok', `Updated folder permission for ${res.data.path} (${res.data.access}).`);
    },
    [client, pushNotice]
  );

  const toggleRootAccess = useCallback(
    async (rootId: string) => {
      const target = roots.find((r) => r.id === rootId);
      if (!target) return;
      await updateRoot(rootId, {
        access: target.access === 'read-only' ? 'read-write' : 'read-only',
      });
    },
    [roots, updateRoot]
  );

  const toggleRootDelete = useCallback(
    async (rootId: string) => {
      const target = roots.find((r) => r.id === rootId);
      if (!target) return;
      await updateRoot(rootId, { allowDelete: !target.allowDelete });
    },
    [roots, updateRoot]
  );

  const removeRoot = useCallback(
    async (rootId: string) => {
      if (!client) return;
      const res = await client.removeRoot(rootId);
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return;
      }
      setRoots((prev) => prev.filter((r) => r.id !== rootId));
      pushNotice('info', 'Removed folder from Hostline allowlist.');
    },
    [client, pushNotice]
  );

  const terminateProcess = useCallback(
    async (pid: number) => {
      if (!client) return;
      const res = await client.terminateProcess(pid);
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return;
      }
      setProcesses((prev) => prev.filter((p) => p.pid !== pid));
      pushNotice('ok', `Terminated Hostline-managed PID ${pid}.`);
    },
    [client, pushNotice]
  );

  const updatePolicy = useCallback(
    async (patch: SecurityPolicyPatch) => {
      if (!client) return false;
      const res = await client.updateSecurityPolicy(patch);
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return false;
      }
      setPolicy(res.data);
      const cfg = await client.getConfig();
      if (cfg.ok) setConfigJson(JSON.stringify(cfg.data, null, 2));
      pushNotice('ok', 'Security policy updated and saved.');
      return true;
    },
    [client, pushNotice]
  );

  const updateNetwork = useCallback(
    async (patch: TunnelConfigPatch) => {
      if (!client) return;
      const res = await client.updateTunnelConfig(patch);
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return;
      }
      setNetwork(res.data);
      pushNotice('ok', 'Network & tunnel configuration saved.');
    },
    [client, pushNotice]
  );

  const startTunnel = useCallback(
    async (opts?: { provider?: NetworkStatus['tunnelProvider']; customTunnelUrl?: string | null }) => {
      if (!client) return;
      pushNotice('info', 'Starting HTTPS tunnel...');
      const res = await client.startTunnel(opts);
      if (!res.ok) {
        pushNotice('err', res.error.message);
        const net = await client.getNetworkStatus();
        if (net.ok) setNetwork(net.data);
        return;
      }
      setNetwork(res.data);
      setPolicy((prev) => (prev ? { ...prev, remoteTunnelEnabled: res.data.tunnelEnabled } : prev));
      pushNotice(
        res.data.tunnelEndpoint ? 'ok' : 'info',
        res.data.tunnelEndpoint
          ? `HTTPS tunnel active: ${res.data.tunnelEndpoint}`
          : 'Tunnel process started; waiting for HTTPS endpoint.'
      );
    },
    [client, pushNotice]
  );

  const stopTunnel = useCallback(async () => {
    if (!client) return;
    const res = await client.stopTunnel();
    if (!res.ok) {
      pushNotice('err', res.error.message);
      return;
    }
    setNetwork(res.data);
    setPolicy((prev) => (prev ? { ...prev, remoteTunnelEnabled: false } : prev));
    pushNotice('info', 'HTTPS tunnel stopped. Loopback-only mode active.');
  }, [client, pushNotice]);

  const checkTunnel = useCallback(async () => {
    if (!client) return;
    const res = await client.checkTunnel();
    if (!res.ok) {
      pushNotice('err', res.error.message);
      return;
    }
    setNetwork(res.data);
    setPolicy((prev) => (prev ? { ...prev, remoteTunnelEnabled: res.data.tunnelEnabled } : prev));
    if (res.data.tunnelEndpoint) {
      pushNotice(
        res.data.tunnelReachable ? 'ok' : 'warn',
        res.data.tunnelReachable
          ? `Tunnel reachable (${res.data.tunnelLatencyMs ?? '?'} ms).`
          : res.data.tunnelLastError || 'Tunnel endpoint is currently unreachable.'
      );
    } else {
      pushNotice('info', 'No active tunnel endpoint to probe.');
    }
  }, [client, pushNotice]);

  const clearLogs = useCallback(async () => {
    if (!client) return;
    const res = await client.clearLogs();
    if (!res.ok) {
      pushNotice('err', res.error.message);
      return;
    }
    const next = await client.listLogs(150);
    if (next.ok) setLogs(next.data);
    pushNotice('info', 'Console log view cleared. Persistent audit.jsonl is preserved.');
  }, [client, pushNotice]);

  const saveConfigJson = useCallback(
    async (next: string): Promise<{ ok: boolean; error?: string }> => {
      if (!client) return { ok: false, error: 'Agent offline' };
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(next) as Record<string, unknown>;
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON syntax' };
      }
      const res = await client.saveConfig(parsed);
      if (!res.ok) {
        pushNotice('err', res.error.message);
        return { ok: false, error: res.error.message };
      }
      setConfigJson(JSON.stringify(res.data, null, 2));
      const polRes = await client.getSecurityPolicy();
      if (polRes.ok) setPolicy(polRes.data);
      pushNotice('ok', 'Configuration saved to config/agent.json.');
      return { ok: true };
    },
    [client, pushNotice]
  );

  return (
    <LiveAgentContext.Provider
      value={{
        baseUrl,
        connectionState,
        lastError,
        hasCredentials,
        connect,
        pairWithCode,
        disconnect,
        refreshAll,
        identity,
        installation,
        system,
        volumes,
        inventory,
        roots,
        network,
        processes,
        clients,
        tools,
        resources,
        approvals,
        toolCalls,
        policy,
        configJson,
        audit,
        logs,
        connectionTests,
        decideApproval,
        testClientConnection,
        createClient,
        updateClientStatus,
        rotateClientToken,
        cancelToolCall,
        openConfigLocation,
        pickFolder,
        readResource,
        browseDirectory,
        addRoot,
        updateRoot,
        toggleRootAccess,
        toggleRootDelete,
        removeRoot,
        terminateProcess,
        updatePolicy,
        updateNetwork,
        startTunnel,
        stopTunnel,
        checkTunnel,
        clearLogs,
        saveConfigJson,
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
