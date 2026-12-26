import { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Globe,
  Play,
  RefreshCw,
  Search,
  Server,
  Square,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AgentLogEntry,
  ClientConnection,
  McpConnectionTestResult,
  McpServerIdentity,
  McpToolDefinition,
  NetworkStatus,
  SystemSnapshot,
  ToolCallRecord,
} from '../../packages/protocol';
import { ServiceIcon } from './ServiceIcon';

export interface LiveMonitorConsoleProps {
  baseUrl: string;
  identity: McpServerIdentity | null;
  system: SystemSnapshot | null;
  network: NetworkStatus | null;
  clients: ClientConnection[];
  tools: McpToolDefinition[];
  toolCalls: ToolCallRecord[];
  logs: AgentLogEntry[];
  connectionTests: Record<string, McpConnectionTestResult>;
  onRefresh: () => Promise<void>;
  onStartTunnel: (opts?: { provider?: NetworkStatus['tunnelProvider'] }) => Promise<void>;
  onStopTunnel: () => Promise<void>;
  onCheckTunnel: () => Promise<void>;
  onClearLogs: () => Promise<void>;
  onTestClient: (clientId: string) => Promise<McpConnectionTestResult | null>;
  onOpenWorkspaceSection: (section: 'home' | 'connections' | 'security' | 'activity') => void;
}

type DerivedClientStatus =
  | { label: string; tone: 'ok' | 'warn' | 'err' | 'muted' }
  | { label: string; tone: 'ok' | 'warn' | 'err' | 'muted' };

function deriveClientStatus(c: ClientConnection): DerivedClientStatus {
  if (c.status === 'revoked') return { label: 'Revoked', tone: 'err' };
  if (c.status === 'paused') return { label: 'Paused', tone: 'warn' };
  if (c.externalClientVerified) {
    if (c.status === 'disconnected') return { label: 'Connection lost', tone: 'err' };
    if (c.status === 'connected' || c.totalCalls > 0) return { label: 'Connected', tone: 'ok' };
    return { label: 'Verified · idle', tone: 'ok' };
  }
  if (c.status === 'disconnected') return { label: 'Disconnected', tone: 'err' };
  return { label: 'Configured · not verified', tone: 'muted' };
}

function toneClass(tone: 'ok' | 'warn' | 'err' | 'muted') {
  if (tone === 'ok') return 'text-status-ok';
  if (tone === 'warn') return 'text-status-warn';
  if (tone === 'err') return 'text-status-err';
  return 'text-ink-muted';
}

function dotClass(tone: 'ok' | 'warn' | 'err' | 'muted') {
  if (tone === 'ok') return 'bg-status-ok';
  if (tone === 'warn') return 'bg-status-warn';
  if (tone === 'err') return 'bg-status-err';
  return 'bg-ink-subtle';
}

function formatTime(iso?: string | null) {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function LiveMonitorConsole({
  baseUrl,
  identity,
  system,
  network,
  clients,
  tools,
  toolCalls,
  logs,
  connectionTests,
  onRefresh,
  onStartTunnel,
  onStopTunnel,
  onCheckTunnel,
  onClearLogs,
  onTestClient,
  onOpenWorkspaceSection,
}: LiveMonitorConsoleProps) {
  const [levelFilter, setLevelFilter] = useState<'ALL' | 'INFO' | 'WARN' | 'ERROR'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [busyTunnel, setBusyTunnel] = useState(false);
  const [checkingTunnel, setCheckingTunnel] = useState(false);

  const localEndpoint = `${baseUrl.replace(/\/+$/, '')}/mcp`;
  const tunnelStatus = network?.tunnelStatus ?? 'disabled';
  const tunnelUrl = network?.tunnelEndpoint ? `${network.tunnelEndpoint.replace(/\/+$/, '')}/mcp` : null;
  const tunnelActive = Boolean(network?.tunnelEnabled && tunnelUrl);
  const tunnelTone: 'ok' | 'warn' | 'err' | 'muted' =
    tunnelStatus === 'connected' && network?.tunnelReachable !== false
      ? 'ok'
      : tunnelStatus === 'starting' || tunnelStatus === 'stopping'
        ? 'warn'
        : tunnelStatus === 'failed'
          ? 'err'
          : 'muted';
  const tunnelLabel =
    tunnelStatus === 'connected' && network?.tunnelReachable !== false
      ? 'Connected'
      : tunnelStatus === 'starting'
        ? 'Connecting'
        : tunnelStatus === 'stopping'
          ? 'Stopping'
          : tunnelStatus === 'failed'
            ? 'Failed'
            : tunnelStatus === 'stopped'
              ? 'Stopped'
              : 'Off (loopback only)';

  const verifiedCount = useMemo(
    () => clients.filter((c) => c.externalClientVerified && c.status !== 'revoked' && c.status !== 'paused').length,
    [clients]
  );

  const failedCalls = useMemo(
    () => toolCalls.filter((t) => t.status === 'error' || t.status === 'denied').length,
    [toolCalls]
  );

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (levelFilter !== 'ALL' && entry.level !== levelFilter) return false;
      if (!q) return true;
      return (
        entry.message.toLowerCase().includes(q) ||
        entry.component.toLowerCase().includes(q) ||
        entry.level.toLowerCase().includes(q)
      );
    });
  }, [logs, levelFilter, searchQuery]);

  const handleCopyTunnelUrl = async () => {
    if (!tunnelUrl) return;
    try {
      await navigator.clipboard.writeText(tunnelUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1600);
    } catch {
      setCopiedUrl(false);
    }
  };

  const handleStartTunnel = async () => {
    setBusyTunnel(true);
    try {
      await onStartTunnel({
        provider: network?.customTunnelUrl ? 'custom-https' : 'cloudflared-quick',
      });
    } finally {
      setBusyTunnel(false);
    }
  };

  const handleStopTunnel = async () => {
    setBusyTunnel(true);
    try {
      await onStopTunnel();
    } finally {
      setBusyTunnel(false);
    }
  };

  const handleCheckTunnel = async () => {
    setCheckingTunnel(true);
    try {
      await onCheckTunnel();
    } finally {
      setCheckingTunnel(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Three Independent Connection Layers */}
      <section className="grid gap-4 lg:grid-cols-3" aria-label="Connection layer status">
        {/* Layer A: Local MCP Service */}
        <article className="hl-card flex flex-col justify-between rounded-lg border border-line bg-canvas p-4 sm:p-5">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface text-ink">
                  <Server className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div>
                  <h2 className="font-display text-sm font-semibold text-ink">Local MCP Service</h2>
                  <p className="text-[11px] text-ink-subtle">Layer A · Loopback</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded border border-line bg-surface px-2 py-0.5 font-mono text-[10px] text-status-ok">
                <span className="h-1.5 w-1.5 rounded-full bg-status-ok" />
                Running
              </span>
            </div>

            <dl className="mt-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Endpoint</dt>
                <dd className="truncate font-mono text-[11px] text-ink">{localEndpoint}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Version</dt>
                <dd className="font-mono text-[11px] text-ink">
                  v{system?.agentVersion ?? identity?.version ?? '0.5.0'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">MCP Init & Tools</dt>
                <dd className="font-mono text-[11px] text-ink">
                  {identity ? `Ready · ${tools.length} tools` : `${tools.length} tools`}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Process rights</dt>
                <dd className="font-mono text-[11px] text-ink">
                  {system?.elevationState ?? 'standard'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Last check</dt>
                <dd className="font-mono text-[11px] text-ink-muted">
                  {formatTime(system?.collectedAt)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
            <button type="button" onClick={() => void onRefresh()} className="hl-btn-secondary hl-btn-sm">
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh health
            </button>
            <button
              type="button"
              onClick={() => onOpenWorkspaceSection('home')}
              className="hl-btn-secondary hl-btn-sm"
            >
              Manage folders
            </button>
          </div>
        </article>

        {/* Layer B: HTTPS Tunnel */}
        <article className="hl-card flex flex-col justify-between rounded-lg border border-line bg-canvas p-4 sm:p-5">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface text-ink">
                  <Globe className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div>
                  <h2 className="font-display text-sm font-semibold text-ink">HTTPS Tunnel</h2>
                  <p className="text-[11px] text-ink-subtle">Layer B · Remote bridge</p>
                </div>
              </div>
              <span className={`inline-flex items-center gap-1.5 rounded border border-line bg-surface px-2 py-0.5 font-mono text-[10px] ${toneClass(tunnelTone)}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${dotClass(tunnelTone)}`} />
                {tunnelLabel}
              </span>
            </div>

            <dl className="mt-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Provider</dt>
                <dd className="font-mono text-[11px] text-ink">
                  {network?.tunnelProvider ?? 'none'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Public URL</dt>
                <dd className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate font-mono text-[11px] text-ink">
                    {tunnelUrl ?? 'Not active'}
                  </span>
                  {tunnelUrl && (
                    <button
                      type="button"
                      onClick={() => void handleCopyTunnelUrl()}
                      title="Copy tunnel MCP URL"
                      className="shrink-0 text-ink-muted hover:text-ink"
                    >
                      {copiedUrl ? <Check className="h-3 w-3 text-status-ok" /> : <Copy className="h-3 w-3" />}
                    </button>
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Reachability</dt>
                <dd className={`font-mono text-[11px] ${
                  network?.tunnelReachable ? 'text-status-ok' : tunnelStatus === 'failed' ? 'text-status-err' : 'text-ink-muted'
                }`}>
                  {network?.tunnelReachable
                    ? `Verified${network.tunnelLatencyMs != null ? ` (${network.tunnelLatencyMs} ms)` : ''}`
                    : tunnelStatus === 'failed'
                      ? 'Unreachable'
                      : 'Not verified'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Auth required</dt>
                <dd className="font-mono text-[11px] text-ink">Bearer token (/mcp only)</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Last external check</dt>
                <dd className="font-mono text-[11px] text-ink-muted">
                  {formatTime(network?.tunnelLastCheckedAt)}
                </dd>
              </div>
            </dl>

            {network?.tunnelLastError && (
              <p className="mt-3 rounded border border-line-strong bg-surface px-2.5 py-1.5 text-[11px] text-status-err">
                {network.tunnelLastError}
              </p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
            {tunnelActive ? (
              <>
                <button
                  type="button"
                  disabled={checkingTunnel}
                  onClick={() => void handleCheckTunnel()}
                  className="hl-btn-secondary hl-btn-sm"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checkingTunnel ? 'animate-spin' : ''}`} />
                  {checkingTunnel ? 'Checking...' : 'Re-check'}
                </button>
                <button
                  type="button"
                  disabled={busyTunnel}
                  onClick={() => void handleStopTunnel()}
                  className="hl-btn-secondary hl-btn-sm"
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busyTunnel}
                onClick={() => void handleStartTunnel()}
                className="hl-btn-primary hl-btn-sm"
              >
                <Play className="h-3.5 w-3.5" />
                {busyTunnel ? 'Starting...' : tunnelStatus === 'failed' ? 'Retry tunnel' : 'Start tunnel'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenWorkspaceSection('security')}
              className="hl-btn-secondary hl-btn-sm"
            >
              Configure
            </button>
          </div>
        </article>

        {/* Layer C: External AI Clients */}
        <article className="hl-card flex flex-col justify-between rounded-lg border border-line bg-canvas p-4 sm:p-5">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface text-ink">
                  <Users className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div>
                  <h2 className="font-display text-sm font-semibold text-ink">External AI Clients</h2>
                  <p className="text-[11px] text-ink-subtle">Layer C · Observed activity</p>
                </div>
              </div>
              <span className={`inline-flex items-center gap-1.5 rounded border border-line bg-surface px-2 py-0.5 font-mono text-[10px] ${
                verifiedCount > 0 ? 'text-status-ok' : 'text-ink-muted'
              }`}>
                <span className={`h-1.5 w-1.5 rounded-full ${verifiedCount > 0 ? 'bg-status-ok' : 'bg-ink-subtle'}`} />
                {verifiedCount > 0 ? `${verifiedCount} verified` : '0 verified'}
              </span>
            </div>

            <dl className="mt-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Configured profiles</dt>
                <dd className="font-mono text-[11px] text-ink">{clients.length}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Real handshakes seen</dt>
                <dd className="font-mono text-[11px] text-ink">{verifiedCount}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Observed tool calls</dt>
                <dd className="font-mono text-[11px] text-ink">
                  {clients.reduce((sum, c) => sum + c.totalCalls, 0)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Denied / failed calls</dt>
                <dd className={`font-mono text-[11px] ${failedCalls > 0 ? 'text-status-warn' : 'text-ink-muted'}`}>
                  {failedCalls}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-subtle">Auth model</dt>
                <dd className="font-mono text-[11px] text-ink">Per-client Bearer token</dd>
              </div>
            </dl>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => onOpenWorkspaceSection('connections')}
              className="hl-btn-primary hl-btn-sm"
            >
              Setup & tokens
            </button>
            <button
              type="button"
              onClick={() => onOpenWorkspaceSection('activity')}
              className="hl-btn-secondary hl-btn-sm"
            >
              Tool activity
            </button>
          </div>
        </article>
      </section>

      {/* External AI Clients Table */}
      <section className="hl-card overflow-hidden rounded-lg border border-line bg-canvas">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          <div>
            <h2 className="font-display text-sm font-semibold text-ink">Client connection status</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              A client only moves to Connected after sending a real authenticated MCP handshake and tool request.
            </p>
          </div>
        </div>

        <div className="divide-y divide-line">
          {clients.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-ink-muted">
              No AI client profiles configured yet. Open Connections to create a scoped token.
            </div>
          ) : (
            clients.map((c) => {
              const status = deriveClientStatus(c);
              const lastTest = connectionTests[c.clientId];
              return (
                <div
                  key={c.clientId}
                  className="flex flex-col gap-3 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface">
                      <ServiceIcon name={c.iconSlug} size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-medium text-ink">{c.displayName}</span>
                        <span className={`inline-flex items-center gap-1 rounded border border-line bg-surface px-2 py-0.5 font-mono text-[10px] ${toneClass(status.tone)}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${dotClass(status.tone)}`} />
                          {status.label}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-ink-subtle">
                        {c.tokenFingerprint} · scopes: {c.allowedToolCategories.join(', ')} · calls: {c.totalCalls} · err: {c.errorRatePercent}% · last init: {formatTime(c.lastExternalInitializeAt)}
                      </p>
                      {lastTest && (
                        <p className={`mt-0.5 font-mono text-[10px] ${lastTest.handshakeOk ? 'text-status-ok' : 'text-status-err'}`}>
                          Self-test: {lastTest.handshakeOk ? `OK (${lastTest.latencyMs} ms, ${lastTest.toolsDiscovered.length} tools)` : `${lastTest.errorCode || 'FAILED'} — ${lastTest.errorMessage || ''}`}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onTestClient(c.clientId)}
                      className="hl-btn-secondary hl-btn-sm"
                    >
                      Self-test
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Timestamped Redacted Console Activity */}
      <section className="hl-card overflow-hidden rounded-lg border border-line bg-canvas">
        <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">
                Live service & tunnel logs ({filteredLogs.length})
              </h2>
              <p className="text-[11px] text-ink-subtle">
                Tokens and secrets are redacted before logging. Persistent audit.jsonl is never cleared.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter logs..."
                className="h-8 rounded-md border border-line bg-surface pl-8 pr-2.5 text-xs text-ink focus:border-accent focus:outline-none"
              />
            </div>
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value as 'ALL' | 'INFO' | 'WARN' | 'ERROR')}
              aria-label="Filter log level"
              className="h-8 rounded-md border border-line bg-surface px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
            >
              <option value="ALL">All levels</option>
              <option value="INFO">INFO</option>
              <option value="WARN">WARN</option>
              <option value="ERROR">ERROR</option>
            </select>
            <button type="button" onClick={() => void onClearLogs()} className="hl-btn-secondary hl-btn-sm">
              <Trash2 className="h-3.5 w-3.5" />
              Clear view
            </button>
          </div>
        </div>

        <div className="hl-scroll max-h-80 overflow-y-auto divide-y divide-line bg-surface font-mono text-[11px]">
          {filteredLogs.length === 0 ? (
            <div className="px-4 py-6 text-center font-sans text-xs text-ink-muted">
              No matching log entries.
            </div>
          ) : (
            filteredLogs.map((entry) => (
              <div key={entry.id} className="flex items-start gap-3 px-4 py-2 leading-relaxed sm:px-5">
                <span className="shrink-0 text-ink-subtle">{formatTime(entry.timestamp)}</span>
                <span
                  className={`w-11 shrink-0 font-semibold ${
                    entry.level === 'ERROR'
                      ? 'text-status-err'
                      : entry.level === 'WARN'
                        ? 'text-status-warn'
                        : 'text-ink-muted'
                  }`}
                >
                  {entry.level}
                </span>
                <span className="shrink-0 text-ink-subtle">[{entry.component}]</span>
                <span className="min-w-0 break-words text-ink">{entry.message}</span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
