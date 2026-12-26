import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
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
  McpToolDefinition,
  NetworkStatus,
  PermissionMode,
  ProcessEntry,
  SecurityPolicy,
  ShellKind,
  StorageVolume,
  SystemSnapshot,
  TerminalSession,
  ToolCallRecord,
} from '../../packages/protocol';
import {
  PREVIEW_AUDIT,
  PREVIEW_CLIENTS,
  PREVIEW_FILES,
  PREVIEW_INSTALLATION,
  PREVIEW_INVENTORY,
  PREVIEW_LOGS,
  PREVIEW_NETWORK,
  PREVIEW_PROCESSES,
  PREVIEW_ROOTS,
  PREVIEW_SECURITY_POLICY,
  PREVIEW_SYSTEM,
  PREVIEW_TERMINAL_LINES,
  PREVIEW_TERMINALS,
  PREVIEW_TOOL_CALLS,
  PREVIEW_TOOLS,
  PREVIEW_VOLUMES,
} from '../data/previewData';

export interface PreviewLogEntry {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  component: string;
  message: string;
}

export interface PreviewNotice {
  id: string;
  tone: 'info' | 'ok' | 'warn' | 'err';
  text: string;
}

interface PreviewContextValue {
  connectionState: ConnectionState;
  setConnectionState: (state: ConnectionState) => void;
  reconnect: () => void;
  agentRunning: boolean;
  stopSimulatedAgent: () => void;
  startSimulatedAgent: () => void;
  system: SystemSnapshot;
  volumes: StorageVolume[];
  roots: AllowlistedRoot[];
  addRoot: (path: string, label: string, access: 'read-only' | 'read-write', allowDelete?: boolean) => void;
  removeRoot: (id: string) => void;
  toggleRootAccess: (id: string) => void;
  toggleRootDelete: (id: string) => void;
  browseDirectory: (path: string, cursor?: string) => Promise<DirectoryListingResponse | null>;
  clients: ClientConnection[];
  createClient: (input: {
    displayName: string;
    vendor: ClientVendor;
    iconSlug: string;
    allowedToolCategories: McpToolDefinition['category'][];
  }) => Promise<{ client: ClientConnection; issuedToken: string } | null>;
  updateClientStatus: (clientId: string, status: ClientConnection['status']) => void;
  rotateClientToken: (clientId: string) => Promise<string | null>;
  toggleClientCategory: (clientId: string, category: McpToolDefinition['category']) => void;
  tools: McpToolDefinition[];
  toggleToolEnabled: (name: string) => void;
  updateToolPolicy: (name: string, policy: PermissionMode) => void;
  runSimulatedToolCall: (toolName: string, clientId?: string) => void;
  simulateConcurrencyBurst: () => void;
  simulateWriteCheck: (rootId: string) => void;
  terminals: TerminalSession[];
  terminalLines: Record<string, string[]>;
  createTerminal: (shell: ShellKind, cwd: string) => string;
  sendTerminalCommand: (sessionId: string, cmd: string) => void;
  closeTerminal: (sessionId: string) => void;
  processes: ProcessEntry[];
  terminateProcess: (pid: number) => void;
  toolCalls: ToolCallRecord[];
  cancelToolCall: (requestId: string) => void;
  policy: SecurityPolicy;
  updatePolicy: (patch: Partial<SecurityPolicy>) => void;
  network: NetworkStatus;
  updateNetwork: (patch: Partial<NetworkStatus>) => void;
  startTunnel: (opts?: { provider?: NetworkStatus['tunnelProvider']; customTunnelUrl?: string | null }) => void;
  stopTunnel: () => void;
  audit: AuditEntry[];
  logs: PreviewLogEntry[];
  clearLogs: () => void;
  notices: PreviewNotice[];
  dismissNotice: (id: string) => void;
  pushNotice: (tone: PreviewNotice['tone'], text: string) => void;
  configJson: string;
  saveConfigJson: (next: string) => { ok: boolean; error?: string };
  approvals: ApprovalRequest[];
  decideApproval: (approvalId: string, decision: 'approve' | 'deny', note?: string) => void;
  simulateApprovalRequest: () => void;
  connectionTests: Record<string, McpConnectionTestResult>;
  testClientConnection: (clientId: string) => McpConnectionTestResult | null;
  installation: InstallationIdentity;
  inventory: InventoryScanState;
  startInventoryScan: (opts?: { elevatedScan?: boolean }) => Promise<void>;
  cancelInventoryScan: () => Promise<void>;
  syncInventory: () => Promise<void>;
}

const PreviewContext = createContext<PreviewContextValue | null>(null);

const randomHex = (len = 4) =>
  Math.floor(Math.random() * Math.pow(16, len))
    .toString(16)
    .padStart(len, '0');

export function PreviewProvider({ children }: { children: React.ReactNode }) {
  const [connectionState, setConnectionStateRaw] = useState<ConnectionState>('online');
  const [agentRunning, setAgentRunning] = useState(true);
  const [system, setSystem] = useState<SystemSnapshot>(PREVIEW_SYSTEM);
  const [volumes] = useState<StorageVolume[]>(PREVIEW_VOLUMES);
  const [roots, setRoots] = useState<AllowlistedRoot[]>(PREVIEW_ROOTS);
  const [clients, setClients] = useState<ClientConnection[]>(PREVIEW_CLIENTS);
  const [tools, setTools] = useState<McpToolDefinition[]>(PREVIEW_TOOLS);
  const [terminals, setTerminals] = useState<TerminalSession[]>(PREVIEW_TERMINALS);
  const [terminalLines, setTerminalLines] = useState<Record<string, string[]>>(PREVIEW_TERMINAL_LINES);
  const [processes, setProcesses] = useState<ProcessEntry[]>(PREVIEW_PROCESSES);
  const [toolCalls, setToolCalls] = useState<ToolCallRecord[]>(PREVIEW_TOOL_CALLS);
  const [policy, setPolicy] = useState<SecurityPolicy>(PREVIEW_SECURITY_POLICY);
  const [network, setNetwork] = useState<NetworkStatus>(PREVIEW_NETWORK);
  const [audit, setAudit] = useState<AuditEntry[]>(PREVIEW_AUDIT);
  const [logs, setLogs] = useState<PreviewLogEntry[]>(PREVIEW_LOGS);
  const [notices, setNotices] = useState<PreviewNotice[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([
    {
      approvalId: 'appr-sim-01',
      requestId: 'req-sim-8821',
      clientId: 'cli-claude',
      clientName: 'Claude Desktop',
      toolName: 'fs.write_file',
      category: 'filesystem',
      riskLevel: 'high',
      targetSummary: 'D:\\Projects\\ledger-api\\CHANGELOG.md (412 chars)',
      reason: 'Preview sample: Claude Desktop requested permission to update CHANGELOG.md.',
      requestedAt: new Date(Date.now() - 45000).toISOString(),
      expiresAt: new Date(Date.now() + 240000).toISOString(),
      status: 'pending',
    },
  ]);
  const [connectionTests, setConnectionTests] = useState<Record<string, McpConnectionTestResult>>({});
  const [configJson, setConfigJson] = useState<string>(() =>
    JSON.stringify(
      {
        bindHost: PREVIEW_SECURITY_POLICY.bindAddress,
        port: PREVIEW_SECURITY_POLICY.port,
        tlsMode: PREVIEW_NETWORK.tlsMode,
        requireOriginMatch: PREVIEW_SECURITY_POLICY.requireOriginMatch,
        requireCsrfHeader: PREVIEW_SECURITY_POLICY.requireCsrfHeader,
        remoteTunnel: { enabled: false, provider: 'none' },
        execution: {
          defaultTimeoutMs: PREVIEW_SECURITY_POLICY.defaultCommandTimeoutMs,
          maxRequestBodyBytes: PREVIEW_SECURITY_POLICY.maxRequestBodyBytes,
          confirmOnDelete: PREVIEW_SECURITY_POLICY.confirmOnDelete,
          confirmOnProcessTerminate: PREVIEW_SECURITY_POLICY.confirmOnProcessTerminate,
        },
        allowedRoots: PREVIEW_ROOTS.map((r) => ({ path: r.path, access: r.access })),
      },
      null,
      2
    )
  );

  const [installation] = useState<InstallationIdentity>(PREVIEW_INSTALLATION);
  const [inventory, setInventory] = useState<InventoryScanState>(PREVIEW_INVENTORY);
  const scanTimersRef = useRef<number[]>([]);
  const reconnectTimerRef = useRef<number | null>(null);
  const pendingToolTimersRef = useRef<Map<string, number>>(new Map());

  const pushNotice = useCallback((tone: PreviewNotice['tone'], text: string) => {
    const id = `n_${Date.now()}_${randomHex(3)}`;
    setNotices((prev) => [{ id, tone, text }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setNotices((prev) => prev.filter((n) => n.id !== id));
    }, 4500);
  }, []);

  const dismissNotice = useCallback((id: string) => {
    setNotices((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const appendLog = useCallback((level: PreviewLogEntry['level'], component: string, message: string) => {
    setLogs((prev) => [
      { id: `log_${Date.now()}_${randomHex(2)}`, timestamp: new Date().toISOString(), level, component, message },
      ...prev,
    ]);
  }, []);

  const appendAudit = useCallback(
    (entry: Omit<AuditEntry, 'id' | 'timestamp'>) => {
      setAudit((prev) => [
        { ...entry, id: `aud_${randomHex(4)}`, timestamp: new Date().toISOString() },
        ...prev,
      ]);
    },
    []
  );

  const setConnectionState = useCallback(
    (state: ConnectionState) => {
      setConnectionStateRaw(state);
      appendLog(
        state === 'online' ? 'INFO' : state === 'error' ? 'ERROR' : 'WARN',
        'net.sse',
        `Simulated preview stream switched to state=${state}`
      );
    },
    [appendLog]
  );

  const reconnect = useCallback(() => {
    if (!agentRunning) {
      pushNotice('warn', 'Simulated agent is stopped. Start the agent before reconnecting.');
      return;
    }
    setConnectionStateRaw('reconnecting');
    appendLog('INFO', 'net.sse', 'Attempting SSE reconnect to simulated loopback endpoint...');
    if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
    reconnectTimerRef.current = window.setTimeout(() => {
      setConnectionStateRaw('online');
      pushNotice('ok', 'Reconnected to simulated local agent stream.');
      appendLog('INFO', 'net.sse', 'SSE stream re-established (simulated).');
    }, 900);
  }, [agentRunning, appendLog, pushNotice]);

  useEffect(() => {
    return () => {
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      for (const timer of pendingToolTimersRef.current.values()) window.clearTimeout(timer);
      pendingToolTimersRef.current.clear();
      for (const timer of scanTimersRef.current) window.clearTimeout(timer);
      scanTimersRef.current = [];
    };
  }, []);

  // Gentle simulated CPU jitter only when online so metrics feel alive without CPU thrash
  useEffect(() => {
    if (connectionState !== 'online' || !agentRunning) return;
    const id = window.setInterval(() => {
      setSystem((prev) => {
        const delta = (Math.random() - 0.48) * 3.2;
        const nextCpu = Math.max(8, Math.min(72, Number(((prev.cpuUsagePercent ?? 24) + delta).toFixed(1))));
        return {
          ...prev,
          cpuUsagePercent: nextCpu,
          uptimeSeconds: prev.uptimeSeconds + 5,
          collectedAt: new Date().toISOString(),
        };
      });
    }, 5000);
    return () => window.clearInterval(id);
  }, [connectionState, agentRunning]);

  // Native beforeunload protection while active simulated terminals exist
  useEffect(() => {
    const hasActiveTerminal = terminals.some((t) => t.status === 'active');
    const handler = (e: BeforeUnloadEvent) => {
      if (hasActiveTerminal && connectionState === 'online') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [terminals, connectionState]);

  const stopSimulatedAgent = useCallback(() => {
    setAgentRunning(false);
    setConnectionStateRaw('offline');
    setNetwork((prev) => ({ ...prev, listening: false }));
    appendLog('WARN', 'agent.lifecycle', 'Simulated background agent stopped by operator.');
    pushNotice('warn', 'Simulated agent stopped. Closing the browser tab differs from stopping the agent.');
  }, [appendLog, pushNotice]);

  const startSimulatedAgent = useCallback(() => {
    setAgentRunning(true);
    setConnectionStateRaw('reconnecting');
    window.setTimeout(() => {
      setConnectionStateRaw('online');
      setNetwork((prev) => ({ ...prev, listening: true }));
      appendLog('INFO', 'agent.lifecycle', 'Simulated agent started on 127.0.0.1:48721.');
      pushNotice('ok', 'Simulated agent started and listening on loopback.');
    }, 700);
  }, [appendLog, pushNotice]);

  const addRoot = useCallback(
    (path: string, label: string, access: 'read-only' | 'read-write', allowDelete = false) => {
      const trimmed = path.trim();
      if (!trimmed) return;
      const newRoot: AllowlistedRoot = {
        id: `root-${randomHex(4)}`,
        path: trimmed,
        label: label.trim() || trimmed,
        access,
        allowDelete: access === 'read-write' ? allowDelete : false,
        clientIds: [],
        addedAt: new Date().toISOString(),
      };
      setRoots((prev) => [...prev, newRoot]);
      appendAudit({ actor: 'local-user', action: 'allowlist.add', target: trimmed, outcome: 'allowed', requestId: `req_${randomHex(6)}`, severity: 'info' });
      pushNotice('ok', `Added allowlisted root ${trimmed} (${access}).`);
    },
    [appendAudit, pushNotice]
  );

  const removeRoot = useCallback(
    (id: string) => {
      const target = roots.find((root) => root.id === id);
      setRoots((prev) => prev.filter((root) => root.id !== id));
      if (target) {
        appendAudit({ actor: 'local-user', action: 'allowlist.remove', target: target.path, outcome: 'confirmed', requestId: `req_${randomHex(6)}`, severity: 'warning' });
        pushNotice('info', `Removed ${target.path} from preview allowlist.`);
      }
    },
    [appendAudit, pushNotice, roots]
  );

  const toggleRootAccess = useCallback(
    (id: string) => {
      setRoots((prev) =>
        prev.map((r) => {
          if (r.id !== id) return r;
          const nextAccess = r.access === 'read-only' ? 'read-write' : 'read-only';
          pushNotice('info', `${r.path} set to ${nextAccess} (preview).`);
          return {
            ...r,
            access: nextAccess,
            allowDelete: nextAccess === 'read-only' ? false : r.allowDelete,
          };
        })
      );
    },
    [pushNotice]
  );

  const toggleRootDelete = useCallback(
    (id: string) => {
      setRoots((prev) =>
        prev.map((r) => {
          if (r.id !== id) return r;
          if (r.access !== 'read-write') return r;
          const nextDelete = !r.allowDelete;
          pushNotice(nextDelete ? 'warn' : 'info', `Delete authorization for ${r.path} ${nextDelete ? 'enabled' : 'disabled'} (preview).`);
          return { ...r, allowDelete: nextDelete };
        })
      );
    },
    [pushNotice]
  );

  const browseDirectory = useCallback(
    async (dirPath: string): Promise<DirectoryListingResponse | null> => {
      const entries = PREVIEW_FILES[dirPath] ?? [];
      const matched = roots.find((r) => dirPath.toLowerCase().startsWith(r.path.toLowerCase()));
      return {
        rootId: matched?.id ?? 'root-preview',
        currentPath: dirPath,
        parentPath: null,
        entries,
        nextCursor: null,
      };
    },
    [roots]
  );

  const createClient = useCallback(
    async (input: {
      displayName: string;
      vendor: ClientVendor;
      iconSlug: string;
      allowedToolCategories: McpToolDefinition['category'][];
    }) => {
      const name = input.displayName.trim();
      if (!name) return null;
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom';
      const token = `hl_preview_${randomHex(6)}${randomHex(6)}`;
      const clientRecord: ClientConnection = {
        clientId: `cli-${slug}-${randomHex(2)}`,
        displayName: name,
        vendor: input.vendor,
        iconSlug: input.iconSlug || 'cursor',
        sessionId: `sess_${randomHex(4)}`,
        transport: 'streamable-http',
        status: 'idle',
        tokenFingerprint: `hl_tok_...${token.slice(-4)}`,
        queueDepth: 0,
        maxConcurrentCalls: 4,
        allowedToolCategories: input.allowedToolCategories.length ? input.allowedToolCategories : ['system', 'filesystem'],
        allowedRootIds: roots.map((r) => r.id),
        lastHeartbeatAt: new Date().toISOString(),
        totalCalls: 0,
        errorRatePercent: 0,
        timeoutMs: 30000,
        tokenExpiresAt: new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
      };
      setClients((prev) => [...prev, clientRecord]);
      appendAudit({ actor: 'local-user', action: 'client.created', target: name, outcome: 'allowed', requestId: `req_${randomHex(6)}`, severity: 'info' });
      pushNotice('ok', `Added client "${name}" (preview). Copy sample token or open /web-ai.`);
      return { client: clientRecord, issuedToken: token };
    },
    [appendAudit, pushNotice, roots]
  );

  const updateClientStatus = useCallback(
    (clientId: string, status: ClientConnection['status']) => {
      setClients((prev) => prev.map((c) => (c.clientId === clientId ? { ...c, status } : c)));
      appendAudit({ actor: 'local-user', action: `client.${status}`, target: clientId, outcome: status === 'revoked' ? 'confirmed' : 'allowed', requestId: `req_${randomHex(6)}`, severity: status === 'revoked' ? 'warning' : 'info' });
      pushNotice('info', `Client ${clientId} set to ${status} (preview).`);
    },
    [appendAudit, pushNotice]
  );

  const rotateClientToken = useCallback(
    async (clientId: string): Promise<string | null> => {
      const token = `hl_preview_${randomHex(6)}${randomHex(6)}`;
      const nextFp = `hl_tok_...${token.slice(-4)}`;
      setClients((prev) =>
        prev.map((c) =>
          c.clientId === clientId
            ? { ...c, tokenFingerprint: nextFp, status: c.status === 'revoked' ? 'idle' : c.status }
            : c
        )
      );
      appendAudit({ actor: 'local-user', action: 'client.token.rotate', target: clientId, outcome: 'confirmed', requestId: `req_${randomHex(6)}`, severity: 'info' });
      pushNotice('ok', `Rotated token fingerprint for ${clientId} to ${nextFp}.`);
      return token;
    },
    [appendAudit, pushNotice]
  );

  const toggleClientCategory = useCallback(
    (clientId: string, category: McpToolDefinition['category']) => {
      setClients((prev) =>
        prev.map((c) => {
          if (c.clientId !== clientId) return c;
          const exists = c.allowedToolCategories.includes(category);
          return {
            ...c,
            allowedToolCategories: exists
              ? c.allowedToolCategories.filter((cat) => cat !== category)
              : [...c.allowedToolCategories, category],
          };
        })
      );
    },
    []
  );

  const toggleToolEnabled = useCallback((name: string) => {
    setTools((prev) => prev.map((t) => (t.name === name ? { ...t, enabled: !t.enabled } : t)));
  }, []);

  const updateToolPolicy = useCallback((name: string, nextPolicy: PermissionMode) => {
    setTools((prev) => prev.map((t) => (t.name === name ? { ...t, defaultPolicy: nextPolicy } : t)));
  }, []);

  const runSimulatedToolCall = useCallback(
    (toolName: string, clientId = 'cli-claude') => {
      if (connectionState !== 'online') {
        pushNotice('err', 'Cannot dispatch simulated tool call while connection is offline.');
        return;
      }
      const tool = tools.find((t) => t.name === toolName);
      const client = clients.find((c) => c.clientId === clientId) ?? clients[0];
      if (!tool || !client) return;

      const requestId = `req_${randomHex(7)}`;
      const requiresConfirmation = tool.enabled && tool.defaultPolicy === 'confirm' && client.allowedToolCategories.includes(tool.category);
      const denied = !tool.enabled || tool.defaultPolicy !== 'allow' || !client.allowedToolCategories.includes(tool.category);

      const newRecord: ToolCallRecord = {
        requestId,
        timestamp: new Date().toISOString(),
        clientId: client.clientId,
        clientName: client.displayName,
        sessionId: client.sessionId,
        toolName: tool.name,
        category: tool.category,
        argumentsSummary: `simulated=true target="D:\\Projects"`,
        status: denied ? 'denied' : 'running',
        durationMs: denied ? 2 : 0,
        errorMessage: denied
          ? requiresConfirmation
            ? `CONFIRMATION_REQUIRED: ${tool.name} was not dispatched because this preview cannot approve real actions.`
            : `PERMISSION_DENIED: ${tool.name} is blocked by policy or client scope.`
          : undefined,
      };

      setToolCalls((prev) => [newRecord, ...prev]);
      appendLog(denied ? 'WARN' : 'INFO', 'mcp.router', `${denied ? 'Denied' : 'Started'} ${tool.name} for ${client.clientId} (${requestId})`);

      if (denied) {
        appendAudit({ actor: client.clientId, action: tool.name, target: 'policy-check', outcome: 'blocked', requestId, severity: 'warning' });
        pushNotice('warn', `${tool.name} denied by current policy.`);
        return;
      }

      const timer = window.setTimeout(() => {
        pendingToolTimersRef.current.delete(requestId);
        const duration = 22 + Math.floor(Math.random() * 190);
        setToolCalls((prev) =>
          prev.map((tc) =>
            tc.requestId === requestId ? { ...tc, status: 'completed', durationMs: duration, exitCode: 0 } : tc
          )
        );
        setClients((prev) =>
          prev.map((c) => (c.clientId === client.clientId ? { ...c, totalCalls: c.totalCalls + 1, lastHeartbeatAt: new Date().toISOString() } : c))
        );
        appendAudit({ actor: client.clientId, action: tool.name, target: 'simulated-workspace', outcome: 'allowed', requestId, severity: 'info' });
        pushNotice('ok', `Simulated ${tool.name} completed in ${duration} ms.`);
      }, 650);
      pendingToolTimersRef.current.set(requestId, timer);
    },
    [appendAudit, appendLog, clients, connectionState, pushNotice, tools]
  );

  const cancelToolCall = useCallback(
    (requestId: string) => {
      const timer = pendingToolTimersRef.current.get(requestId);
      if (timer !== undefined) {
        window.clearTimeout(timer);
        pendingToolTimersRef.current.delete(requestId);
      }
      setToolCalls((prev) =>
        prev.map((tc) =>
          tc.requestId === requestId && (tc.status === 'running' || tc.status === 'queued')
            ? { ...tc, status: 'cancelled', errorMessage: 'Cancelled by operator.' }
            : tc
        )
      );
      pushNotice('info', `Cancelled request ${requestId}.`);
    },
    [pushNotice]
  );

  const createTerminal = useCallback(
    (shell: ShellKind, cwd: string) => {
      const id = `term-${String(terminals.length + 1).padStart(2, '0')}-${randomHex(2)}`;
      const pid = 25000 + Math.floor(Math.random() * 9000);
      const session: TerminalSession = {
        sessionId: id,
        title: `${shell} session`,
        shell,
        cwd,
        ownerClientId: null,
        pid,
        status: 'active',
        createdAt: new Date().toISOString(),
        lastActivityAt: new Date().toISOString(),
        lineCount: 2,
      };
      setTerminals((prev) => [session, ...prev]);
      setTerminalLines((prev) => ({
        ...prev,
        [id]: [
          shell === 'cmd'
            ? 'Microsoft Windows [Version 10.0.26100.2894] (Simulated)'
            : 'PowerShell 7.4.6 (Simulated Preview Console)',
          `Isolated mock session ${id} started in ${cwd}. Type "help" for sample commands.`,
        ],
      }));
      appendLog('INFO', 'pty.manager', `Opened simulated terminal ${id} (${shell}) PID ${pid}`);
      pushNotice('ok', `Opened simulated ${shell} session.`);
      return id;
    },
    [appendLog, pushNotice, terminals.length]
  );

  const sendTerminalCommand = useCallback(
    (sessionId: string, rawCmd: string) => {
      const cmd = rawCmd.trim();
      if (!cmd) return;
      const session = terminals.find((t) => t.sessionId === sessionId);
      if (!session) return;

      const prompt = session.shell === 'cmd' ? `${session.cwd}> ` : `PS ${session.cwd}> `;
      const lower = cmd.toLowerCase();

      if (lower === 'clear' || lower === 'cls') {
        setTerminalLines((prev) => ({ ...prev, [sessionId]: [] }));
        return;
      }

      let output: string[];
      if (lower === 'help') {
        output = [
          'Simulated commands available in /html-dev:',
          '  dir / ls          List sample workspace entries',
          '  git status        Show sample repository status',
          '  whoami            Print simulated Windows user',
          '  netstat           Inspect loopback binding 127.0.0.1:48721',
          '  date              Current browser clock timestamp',
          '  clear / cls       Clear terminal output buffer',
        ];
      } else if (lower === 'dir' || lower === 'ls') {
        output = [
          'Mode   LastWriteTime         Length  Name',
          '----   -------------         ------  ----',
          'd----- 2026-12-23 11:44              ledger-api',
          'd----- 2026-12-23 11:26              desktop-agent',
          'd----- 2026-12-23 08:23              infra-terraform',
          '-a---- 2026-12-23 10:12        1842  workspace.code-workspace',
          '-a---- 2026-12-22 19:08       18492  CHANGELOG.md',
        ];
      } else if (lower.startsWith('git status')) {
        output = [
          'On branch main',
          'Changes not staged for commit:',
          '  modified:   src/reconcile/batch.ts',
          '  modified:   tests/batch.spec.ts',
        ];
      } else if (lower === 'whoami') {
        output = ['dev-ws-04\\m.henderson (simulated standard user)'];
      } else if (lower.startsWith('netstat')) {
        output = ['  TCP    127.0.0.1:48721    0.0.0.0:0    LISTENING    14208'];
      } else if (lower === 'date') {
        output = [new Date().toString()];
      } else {
        output = [`[preview-sandbox] Command "${cmd}" was simulated only — no host process executed.`];
      }

      setTerminalLines((prev) => ({
        ...prev,
        [sessionId]: [...(prev[sessionId] ?? []), `${prompt}${cmd}`, ...output],
      }));
      setTerminals((prev) =>
        prev.map((t) =>
          t.sessionId === sessionId
            ? { ...t, lastActivityAt: new Date().toISOString(), lineCount: t.lineCount + output.length + 1 }
            : t
        )
      );
    },
    [terminals]
  );

  const closeTerminal = useCallback(
    (sessionId: string) => {
      setTerminals((prev) => prev.filter((t) => t.sessionId !== sessionId));
      pushNotice('info', `Closed simulated session ${sessionId}.`);
    },
    [pushNotice]
  );

  const terminateProcess = useCallback(
    (pid: number) => {
      const proc = processes.find((p) => p.pid === pid);
      setProcesses((prev) => prev.filter((p) => p.pid !== pid));
      appendAudit({
        actor: 'local-user',
        action: 'proc.terminate',
        target: `PID ${pid} (${proc?.name ?? 'unknown'})`,
        outcome: 'confirmed',
        requestId: `req_${randomHex(6)}`,
        severity: 'warning',
      });
      pushNotice('ok', `Simulated stop sent to PID ${pid} (${proc?.name ?? 'process'}).`);
    },
    [appendAudit, processes, pushNotice]
  );

  const updatePolicy = useCallback(
    (patch: Partial<SecurityPolicy>) => {
      setPolicy((prev) => ({ ...prev, ...patch }));
      appendAudit({
        actor: 'local-user',
        action: 'policy.update',
        target: Object.keys(patch).join(', '),
        outcome: 'allowed',
        requestId: `req_${randomHex(6)}`,
        severity: 'info',
      });
      pushNotice('ok', 'Security policy updated in preview session.');
    },
    [appendAudit, pushNotice]
  );

  const startTunnel = useCallback(
    (opts?: { provider?: NetworkStatus['tunnelProvider']; customTunnelUrl?: string | null }) => {
      const provider = opts?.provider && opts.provider !== 'none' ? opts.provider : 'cloudflared-quick';
      const customUrl = opts?.customTunnelUrl?.trim() || null;
      if (provider === 'custom-https' && (!customUrl || !/^https:\/\//i.test(customUrl))) {
        pushNotice('err', 'Custom HTTPS tunnel requires a valid https:// URL.');
        return;
      }
      setNetwork((prev) => ({
        ...prev,
        tunnelProvider: provider,
        tunnelStatus: 'starting',
        tunnelLastError: null,
      }));
      pushNotice('info', `Starting ${provider} HTTPS tunnel (preview)...`);
      window.setTimeout(() => {
        const endpoint =
          provider === 'custom-https'
            ? customUrl!.replace(/\/+$/, '')
            : `https://hostline-preview-${randomHex(3)}.trycloudflare.com`;
        setNetwork((prev) => ({
          ...prev,
          tunnelEnabled: true,
          tunnelProvider: provider,
          tunnelStatus: 'connected',
          tunnelEndpoint: endpoint,
          customTunnelUrl: provider === 'custom-https' ? endpoint : prev.customTunnelUrl,
          tunnelStartedAt: new Date().toISOString(),
          tunnelLastError: null,
        }));
        setPolicy((prev) => ({ ...prev, remoteTunnelEnabled: true }));
        appendAudit({
          actor: 'local-user',
          action: 'tunnel.started',
          target: `${provider} -> ${endpoint}`,
          outcome: 'confirmed',
          requestId: `req_${randomHex(6)}`,
          severity: 'warning',
        });
        pushNotice('ok', `Preview HTTPS tunnel ready: ${endpoint}`);
      }, 450);
    },
    [appendAudit, pushNotice]
  );

  const stopTunnel = useCallback(() => {
    setNetwork((prev) => ({
      ...prev,
      tunnelEnabled: false,
      tunnelProvider: 'none',
      tunnelStatus: 'disabled',
      tunnelEndpoint: null,
      tunnelStartedAt: null,
    }));
    setPolicy((prev) => ({ ...prev, remoteTunnelEnabled: false }));
    appendAudit({
      actor: 'local-user',
      action: 'tunnel.stopped',
      target: 'Loopback-only restored',
      outcome: 'allowed',
      requestId: `req_${randomHex(6)}`,
      severity: 'info',
    });
    pushNotice('info', 'Preview HTTPS tunnel stopped. Loopback-only mode active.');
  }, [appendAudit, pushNotice]);

  const simulateConcurrencyBurst = useCallback(() => {
    if (connectionState !== 'online' || !agentRunning) {
      pushNotice('warn', 'Start the simulated agent first to test multi-client concurrency.');
      return;
    }
    const burstTools = ['sys.snapshot', 'fs.list_directory', 'fs.read_file', 'search.ripgrep', 'sys.volumes'];
    const burstClients = clients.length > 0 ? clients : PREVIEW_CLIENTS;
    const reqIds: string[] = [];
    const newCalls: ToolCallRecord[] = Array.from({ length: 12 }, (_, idx) => {
      const cli = burstClients[idx % burstClients.length];
      const toolName = burstTools[idx % burstTools.length];
      const requestId = `req_burst_${randomHex(4)}`;
      reqIds.push(requestId);
      return {
        requestId,
        timestamp: new Date().toISOString(),
        clientId: cli.clientId,
        clientName: cli.displayName,
        sessionId: cli.sessionId,
        toolName,
        category: toolName.startsWith('fs.') ? 'filesystem' : toolName.startsWith('search.') ? 'search' : 'system',
        argumentsSummary: `concurrentBatch=${idx + 1}/12 target="D:\\Projects"`,
        status: idx < 8 ? 'running' : 'queued',
        durationMs: 0,
      };
    });

    setToolCalls((prev) => [...newCalls, ...prev].slice(0, 120));
    setSystem((prev) => ({ ...prev, activeRequests: 8, queuedRequests: 4 }));
    appendLog('INFO', 'scheduler', 'Accepted 12 simultaneous client requests across async queue (8 running, 4 queued).');
    pushNotice('info', 'Dispatched 12 concurrent client calls into fair scheduler (preview).');

    window.setTimeout(() => {
      setToolCalls((prev) =>
        prev.map((tc) =>
          reqIds.includes(tc.requestId)
            ? { ...tc, status: 'completed', durationMs: 18 + Math.floor(Math.random() * 65), exitCode: 0 }
            : tc
        )
      );
      setSystem((prev) => ({ ...prev, activeRequests: 1, queuedRequests: 0 }));
      appendAudit({
        actor: 'scheduler',
        action: 'burst.completed',
        target: '12 parallel MCP calls',
        outcome: 'allowed',
        requestId: `req_${randomHex(5)}`,
        severity: 'info',
      });
      pushNotice('ok', 'All 12 multi-client calls completed without blocking the event loop.');
    }, 1100);
  }, [agentRunning, appendAudit, appendLog, clients, connectionState, pushNotice]);

  const simulateWriteCheck = useCallback(
    (rootId: string) => {
      const root = roots.find((r) => r.id === rootId);
      if (!root) return;
      const reqId = `req_w_${randomHex(4)}`;
      const sampleFile = `${root.path}\\hostline-write-check.txt`;

      if (root.access !== 'read-write') {
        const deniedCall: ToolCallRecord = {
          requestId: reqId,
          timestamp: new Date().toISOString(),
          clientId: 'cli-chatgpt',
          clientName: 'ChatGPT Desktop',
          sessionId: 'sess_oa_17c3b9',
          toolName: 'fs.write_file',
          category: 'filesystem',
          argumentsSummary: `path="${sampleFile}" bytes=128`,
          status: 'denied',
          durationMs: 1,
          errorMessage: `ROOT_READ_ONLY: Write blocked because "${root.path}" is set to Read-Only.`,
        };
        setToolCalls((prev) => [deniedCall, ...prev]);
        appendAudit({ actor: 'cli-chatgpt', action: 'fs.write_file', target: sampleFile, outcome: 'blocked', requestId: reqId, severity: 'warning' });
        pushNotice('warn', `Write blocked: ${root.path} is Read-Only. Switch to Read & Write to authorize.`);
        return;
      }

      if (policy.confirmOnWrite !== false) {
        const approvalId = `appr-w-${randomHex(3)}`;
        const appr: ApprovalRequest = {
          approvalId,
          requestId: reqId,
          clientId: 'cli-chatgpt',
          clientName: 'ChatGPT Desktop',
          toolName: 'fs.write_file',
          category: 'filesystem',
          riskLevel: 'high',
          targetSummary: `${sampleFile} (128 bytes)`,
          reason: `Write test requested inside authorized Read & Write folder "${root.label}".`,
          requestedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 240000).toISOString(),
          status: 'pending',
        };
        setApprovals((prev) => [appr, ...prev]);
        setToolCalls((prev) => [
          {
            requestId: reqId,
            timestamp: new Date().toISOString(),
            clientId: 'cli-chatgpt',
            clientName: 'ChatGPT Desktop',
            sessionId: 'sess_oa_17c3b9',
            toolName: 'fs.write_file',
            category: 'filesystem',
            argumentsSummary: `path="${sampleFile}"`,
            status: 'awaiting_approval',
            durationMs: 0,
            approvalId,
          },
          ...prev,
        ]);
        pushNotice('warn', `Write paused in Approval Queue for ${root.path} (confirmOnWrite=true).`);
      } else {
        setToolCalls((prev) => [
          {
            requestId: reqId,
            timestamp: new Date().toISOString(),
            clientId: 'cli-chatgpt',
            clientName: 'ChatGPT Desktop',
            sessionId: 'sess_oa_17c3b9',
            toolName: 'fs.write_file',
            category: 'filesystem',
            argumentsSummary: `path="${sampleFile}" bytes=128`,
            status: 'completed',
            durationMs: 9,
            exitCode: 0,
          },
          ...prev,
        ]);
        pushNotice('ok', `Write authorized inside ${root.path}.`);
      }
    },
    [appendAudit, policy.confirmOnWrite, pushNotice, roots]
  );

  const updateNetwork = useCallback(
    (patch: Partial<NetworkStatus>) => {
      setNetwork((prev) => ({ ...prev, ...patch }));
      if (typeof patch.tunnelEnabled === 'boolean') {
        setPolicy((prev) => ({ ...prev, remoteTunnelEnabled: patch.tunnelEnabled! }));
        appendAudit({
          actor: 'local-user',
          action: patch.tunnelEnabled ? 'tunnel.enable' : 'tunnel.disable',
          target: patch.tunnelProvider ?? 'tunnel',
          outcome: 'confirmed',
          requestId: `req_${randomHex(6)}`,
          severity: patch.tunnelEnabled ? 'warning' : 'info',
        });
      }
      pushNotice('ok', 'Network settings updated (preview).');
    },
    [appendAudit, pushNotice]
  );

  const clearLogs = useCallback(() => {
    setLogs([]);
    pushNotice('info', 'Cleared simulated log viewer buffer.');
  }, [pushNotice]);

  const saveConfigJson = useCallback(
    (next: string) => {
      try {
        JSON.parse(next);
        setConfigJson(next);
        appendAudit({ actor: 'local-user', action: 'config.save', target: 'agent.json (preview)', outcome: 'allowed', requestId: `req_${randomHex(6)}`, severity: 'info' });
        pushNotice('ok', 'JSON syntax validated and saved in preview state.');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON syntax' };
      }
    },
    [appendAudit, pushNotice]
  );

  const decideApproval = useCallback(
    (approvalId: string, decision: 'approve' | 'deny', note?: string) => {
      setApprovals((prev) =>
        prev.map((a) =>
          a.approvalId === approvalId
            ? {
                ...a,
                status: decision === 'approve' ? 'approved' : 'denied',
                decidedAt: new Date().toISOString(),
                decidedBy: 'preview-operator',
                decisionNote: note || (decision === 'approve' ? 'Approved in preview sandbox.' : 'Denied in preview sandbox.'),
              }
            : a
        )
      );
      appendAudit({
        actor: 'preview-operator',
        action: decision === 'approve' ? 'approval.approved' : 'approval.denied',
        target: approvalId,
        outcome: decision === 'approve' ? 'confirmed' : 'blocked',
        requestId: `req_${randomHex(6)}`,
        severity: decision === 'approve' ? 'warning' : 'info',
      });
      pushNotice(decision === 'approve' ? 'ok' : 'info', `Simulated approval ${approvalId} ${decision === 'approve' ? 'approved' : 'denied'}.`);
    },
    [appendAudit, pushNotice]
  );

  const simulateApprovalRequest = useCallback(() => {
    const id = `appr-sim-${randomHex(3)}`;
    const reqId = `req-sim-${randomHex(4)}`;
    const sample: ApprovalRequest = {
      approvalId: id,
      requestId: reqId,
      clientId: 'cli-antigravity',
      clientName: 'Antigravity CLI',
      toolName: 'term.exec',
      category: 'terminal',
      riskLevel: 'high',
      targetSummary: 'git status (cwd: D:\\Projects\\desktop-agent)',
      reason: 'Preview sample: Antigravity CLI requested approval to execute a read-only git status check.',
      requestedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 180000).toISOString(),
      status: 'pending',
    };
    setApprovals((prev) => [sample, ...prev]);
    pushNotice('warn', 'Simulated approval prompt added to queue.');
  }, [pushNotice]);

  const testClientConnection = useCallback(
    (clientId: string): McpConnectionTestResult | null => {
      const cli = clients.find((c) => c.clientId === clientId);
      if (!cli) return null;
      const isRevoked = cli.status === 'revoked';
      const result: McpConnectionTestResult = {
        clientId,
        checkedAt: new Date().toISOString(),
        reachable: connectionState === 'online',
        authValid: connectionState === 'online' && !isRevoked,
        handshakeOk: connectionState === 'online' && !isRevoked,
        protocolVersion: connectionState === 'online' && !isRevoked ? '2025-11-05' : null,
        serverName: connectionState === 'online' && !isRevoked ? 'hostline-windows-agent' : null,
        toolsDiscovered:
          connectionState === 'online' && !isRevoked
            ? tools.filter((t) => t.enabled && cli.allowedToolCategories.includes(t.category)).map((t) => t.name)
            : [],
        resourcesDiscovered:
          connectionState === 'online' && !isRevoked
            ? ['hostline://identity', 'hostline://setup/walkthrough', 'hostline://apps/setup-card', 'hostline://policy/summary']
            : [],
        latencyMs: connectionState === 'online' ? 4 : 0,
        errorMessage:
          connectionState !== 'online'
            ? 'Simulated local agent is offline.'
            : isRevoked
              ? 'Client token is revoked. Rotate token before reconnecting.'
              : undefined,
      };
      setConnectionTests((prev) => ({ ...prev, [clientId]: result }));
      pushNotice(result.handshakeOk ? 'ok' : 'warn', result.handshakeOk ? `Preview test OK — ${result.toolsDiscovered.length} tools visible.` : result.errorMessage ?? 'Preview test failed.');
      return result;
    },
    [clients, connectionState, pushNotice, tools]
  );

  const clearScanTimers = useCallback(() => {
    for (const t of scanTimersRef.current) window.clearTimeout(t);
    scanTimersRef.current = [];
  }, []);

  const startInventoryScan = useCallback(
    async (opts?: { elevatedScan?: boolean }) => {
      if (connectionState !== 'online' || !agentRunning) {
        pushNotice('warn', 'Cannot start Scan & Sync while the simulated agent is offline.');
        return;
      }
      if (inventory.status === 'scanning') {
        pushNotice('warn', 'A simulated Scan & Sync is already running.');
        return;
      }
      clearScanTimers();
      const scanId = `scan_sim_${randomHex(4)}`;
      const startedAt = new Date().toISOString();
      setInventory((prev) => ({
        ...prev,
        scanId,
        status: 'scanning',
        startedAt,
        progressPercent: 18,
        currentPhase: opts?.elevatedScan
          ? 'Running preview UAC scan-only pass across local drives...'
          : 'Inspecting drives, PATH, and Program Files (preview)...',
        errorMessage: undefined,
      }));
      appendLog('INFO', 'inventory', `Started simulated system tool scan (${scanId})`);

      const t1 = window.setTimeout(() => {
        setInventory((prev) =>
          prev.scanId === scanId && prev.status === 'scanning'
            ? { ...prev, progressPercent: 56, currentPhase: 'Querying Windows Uninstall & App Paths registry...' }
            : prev
        );
      }, 450);

      const t2 = window.setTimeout(() => {
        setInventory((prev) =>
          prev.scanId === scanId && prev.status === 'scanning'
            ? { ...prev, progressPercent: 86, currentPhase: 'Probing tool versions & compatibility...' }
            : prev
        );
      }, 900);

      const t3 = window.setTimeout(() => {
        const doneAt = new Date().toISOString();
        setInventory((prev) => {
          if (prev.scanId !== scanId || prev.status !== 'scanning') return prev;
          const nextSkipped = opts?.elevatedScan ? [] : PREVIEW_INVENTORY.skippedLocations;
          return {
            ...prev,
            status: 'completed',
            elevationUsed: Boolean(opts?.elevatedScan),
            completedAt: doneAt,
            lastSyncedAt: doneAt,
            stale: false,
            partial: nextSkipped.length > 0,
            progressPercent: 100,
            currentPhase: 'Scan & Sync complete (preview)',
            skippedLocations: nextSkipped,
          };
        });
        appendAudit({
          actor: 'local-user',
          action: 'inventory.sync',
          target: `${inventory.tools.filter((t) => t.available).length} tools checked`,
          outcome: 'allowed',
          requestId: `req_${randomHex(6)}`,
          severity: 'info',
        });
        pushNotice('ok', 'Preview Scan & Sync completed.');
      }, 1350);

      scanTimersRef.current = [t1, t2, t3];
    },
    [agentRunning, appendAudit, appendLog, clearScanTimers, connectionState, inventory.status, inventory.tools, pushNotice]
  );

  const cancelInventoryScan = useCallback(async () => {
    if (inventory.status !== 'scanning') return;
    clearScanTimers();
    setInventory((prev) => ({
      ...prev,
      status: 'cancelled',
      completedAt: new Date().toISOString(),
      stale: true,
      currentPhase: 'Scan cancelled by user (previous results kept)',
    }));
    appendLog('WARN', 'inventory', 'Simulated Scan & Sync cancelled by user.');
    pushNotice('info', 'Scan cancelled cleanly.');
  }, [appendLog, clearScanTimers, inventory.status, pushNotice]);

  const syncInventory = useCallback(async () => {
    await startInventoryScan();
  }, [startInventoryScan]);

  return (
    <PreviewContext.Provider
      value={{
        connectionState,
        setConnectionState,
        reconnect,
        agentRunning,
        stopSimulatedAgent,
        startSimulatedAgent,
        system,
        volumes,
        roots,
        addRoot,
        removeRoot,
        toggleRootAccess,
        toggleRootDelete,
        browseDirectory,
        clients,
        createClient,
        updateClientStatus,
        rotateClientToken,
        toggleClientCategory,
        tools,
        toggleToolEnabled,
        updateToolPolicy,
        runSimulatedToolCall,
        simulateConcurrencyBurst,
        simulateWriteCheck,
        terminals,
        terminalLines,
        createTerminal,
        sendTerminalCommand,
        closeTerminal,
        processes,
        terminateProcess,
        toolCalls,
        cancelToolCall,
        policy,
        updatePolicy,
        network,
        updateNetwork,
        startTunnel,
        stopTunnel,
        audit,
        logs,
        clearLogs,
        notices,
        dismissNotice,
        pushNotice,
        configJson,
        saveConfigJson,
        approvals,
        decideApproval,
        simulateApprovalRequest,
        connectionTests,
        testClientConnection,
        installation,
        inventory,
        startInventoryScan,
        cancelInventoryScan,
        syncInventory,
      }}
    >
      {children}
    </PreviewContext.Provider>
  );
}

export function usePreview() {
  const ctx = useContext(PreviewContext);
  if (!ctx) throw new Error('usePreview must be used inside PreviewProvider');
  return ctx;
}
