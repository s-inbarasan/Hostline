import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Cpu,
  FolderOpen,
  HardDrive,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Terminal,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  AllowlistedRoot,
  ApprovalRequest,
  AuditEntry,
  ClientConnection,
  DiscoveredToolRecord,
  InstallationIdentity,
  InventoryScanState,
  McpConnectionTestResult,
  McpResourceDescriptor,
  McpServerIdentity,
  McpToolDefinition,
  NetworkStatus,
  OpenLocationRequest,
  ProcessEntry,
  SecurityPolicy,
  StorageVolume,
  SystemSnapshot,
  ToolCallRecord,
} from '../../../packages/protocol';
import { BRAND } from '../../config/brand';
import { PREVIEW_FILES } from '../../data/previewData';
import { McpConnectionsView } from './sections/McpConnectionsSection';

export type UnifiedSectionId =
  | 'home'
  | 'computer'
  | 'tools'
  | 'connections'
  | 'activity'
  | 'security'
  | 'settings';

export const UNIFIED_NAV_ITEMS: {
  id: UnifiedSectionId;
  label: string;
  subtitle: string;
  icon: typeof Activity;
}[] = [
  { id: 'home', label: 'Home', subtitle: 'Summary & quick checks', icon: Activity },
  { id: 'computer', label: 'My Computer', subtitle: 'Hardware, drives & files', icon: Cpu },
  { id: 'tools', label: 'Tools and Apps', subtitle: 'Detected tools & capabilities', icon: Wrench },
  { id: 'connections', label: 'Connections', subtitle: 'AI app setups & approvals', icon: CheckCircle2 },
  { id: 'activity', label: 'Activity', subtitle: 'Recent requests & sync history', icon: Terminal },
  { id: 'security', label: 'Security', subtitle: 'Loopback, vault & allowed apps', icon: Shield },
  { id: 'settings', label: 'Settings', subtitle: 'Install root, updates & logs', icon: Settings },
];

export function normalizeSectionSlug(raw?: string): UnifiedSectionId {
  switch ((raw || 'home').toLowerCase()) {
    case 'home':
    case 'overview':
      return 'home';
    case 'computer':
    case 'system':
    case 'storage':
    case 'filesystem':
    case 'processes':
    case 'terminals':
      return 'computer';
    case 'tools':
      return 'tools';
    case 'connections':
    case 'mcp-connections':
    case 'clients':
      return 'connections';
    case 'activity':
      return 'activity';
    case 'security':
    case 'network':
      return 'security';
    case 'settings':
    case 'configuration':
    case 'logs':
    case 'updates':
    case 'backup':
      return 'settings';
    default:
      return 'home';
  }
}

function formatBytes(bytes: number | undefined): string {
  if (!bytes || !Number.isFinite(bytes)) return '0 GB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1000) return `${(gb / 1024).toFixed(2)} TB`;
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

function formatTimeAgo(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 'Just now';
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export interface UnifiedDashboardDataProps {
  mode: 'preview' | 'live';
  activeSection: UnifiedSectionId;
  onNavigate: (section: UnifiedSectionId) => void;
  baseUrl: string;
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
  network?: NetworkStatus | null;
  roots?: AllowlistedRoot[];
  processes?: ProcessEntry[];
  audit: AuditEntry[];
  logs: { id: string; timestamp: string; level: string; component: string; message: string }[];
  connectionTests: Record<string, McpConnectionTestResult>;
  configJson?: string;
  onDecideApproval: (approvalId: string, decision: 'approve' | 'deny', note?: string) => void | Promise<void>;
  onSimulateApproval?: () => void;
  onTestClient: (clientId: string) => unknown;
  onRotateClientToken?: (clientId: string) => void | Promise<string | null>;
  onUpdateClientStatus?: (clientId: string, status: ClientConnection['status']) => void | Promise<void>;
  onOpenLocation?: (targetId: OpenLocationRequest['targetId']) => void | Promise<unknown>;
  onReadResource?: (uri: string) => Promise<{ mimeType: string; text: string } | null>;
  onCancelToolCall?: (requestId: string) => void | Promise<void>;
  onScanAndSync: (opts?: { elevatedScan?: boolean }) => void | Promise<void>;
  onCancelScan: () => void | Promise<void>;
  onAddRoot?: (path: string, label: string, access: 'read-only' | 'read-write') => void;
  onRemoveRoot?: (id: string) => void;
  onToggleRootAccess?: (id: string) => void;
  onTerminateProcess?: (pid: number) => void;
  onUpdatePolicy?: (patch: Partial<SecurityPolicy>) => void;
  onSaveConfigJson?: (next: string) => { ok: boolean; error?: string };
}

export function UnifiedDashboardViews(props: UnifiedDashboardDataProps) {
  switch (props.activeSection) {
    case 'home':
      return <HomeView {...props} />;
    case 'computer':
      return <ComputerView {...props} />;
    case 'tools':
      return <ToolsAndAppsView {...props} />;
    case 'connections':
      return (
        <McpConnectionsView
          mode={props.mode}
          mcpEndpoint={props.identity?.mcpEndpoint ?? `${props.baseUrl.replace(/\/+$/, '')}/mcp`}
          identity={props.identity}
          clients={props.clients}
          resources={props.resources}
          approvals={props.approvals}
          connectionTests={props.connectionTests}
          onDecideApproval={props.onDecideApproval}
          onTestClient={props.onTestClient}
          onRotateClientToken={props.onRotateClientToken}
          onUpdateClientStatus={props.onUpdateClientStatus}
          onOpenLocation={props.onOpenLocation}
          onReadResource={props.onReadResource}
          onSimulateApproval={props.onSimulateApproval}
        />
      );
    case 'activity':
      return <ActivityView {...props} />;
    case 'security':
      return <SecurityView {...props} />;
    case 'settings':
      return <SettingsView {...props} />;
  }
}

/* ============================================================================
 * 1. HOME
 * ==========================================================================*/
function HomeView(p: UnifiedDashboardDataProps) {
  const [copiedPath, setCopiedPath] = useState(false);

  const pendingApprovals = p.approvals.filter((a) => a.status === 'pending');
  const connectedClients = p.clients.filter((c) => c.status === 'connected').length;
  const discoveredTools = p.inventory?.tools ?? [];
  const requiredTools = discoveredTools.filter((t) => t.recommended);
  const readyRequired = requiredTools.filter((t) => t.available && t.compatible).length;
  const availableOptional = discoveredTools.filter((t) => !t.recommended && t.available).length;
  const accessibleDrives = (p.inventory?.drivesInspected ?? []).filter((d) => d.accessible).length || p.volumes.length;

  const copyInstallPath = async () => {
    if (!p.installation?.installRoot) return;
    try {
      await navigator.clipboard.writeText(p.installation.installRoot);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1600);
    } catch {
      setCopiedPath(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Workstation & Controller Summary */}
      <section className="rounded-lg border border-line bg-canvas p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-medium text-ink-subtle">
              {p.mode === 'live' ? 'Live local Windows workstation' : 'Interactive sample preview'}
            </p>
            <h1 className="mt-1 font-display text-xl font-semibold text-ink sm:text-2xl">
              {p.system ? `${p.system.hostname} — ${p.system.osName}` : 'Hostline Workstation'}
            </h1>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-ink-muted">
              {p.system
                ? `Signed in as ${p.system.windowsUser} (${p.system.architecture}, Build ${p.system.osBuild}). Only approved folders and allowed apps are reachable over loopback.`
                : 'Connected directly over loopback HTTP.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void p.onScanAndSync()}
              disabled={p.inventory?.status === 'scanning'}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-canvas hover:bg-accent-hover disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${p.inventory?.status === 'scanning' ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
              {p.inventory?.status === 'scanning' ? 'Scanning computer...' : 'Scan & Sync tools'}
            </button>
            <button
              type="button"
              onClick={() => p.onNavigate('connections')}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface whitespace-nowrap"
            >
              AI App Connections
              <ChevronRight className="h-3.5 w-3.5 text-ink-subtle" />
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-md border border-line bg-surface p-3.5">
            <p className="text-[11px] text-ink-subtle">Required tools</p>
            <p className="mt-1 font-display text-lg font-semibold text-ink tabular-nums">
              {requiredTools.length > 0 ? `${readyRequired} of ${requiredTools.length} ready` : 'Run Scan & Sync'}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              {availableOptional} additional tools found
            </p>
          </div>

          <div className="rounded-md border border-line bg-surface p-3.5">
            <p className="text-[11px] text-ink-subtle">AI app connections</p>
            <p className="mt-1 font-display text-lg font-semibold text-ink tabular-nums">
              {connectedClients} active · {p.clients.length} configured
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              {pendingApprovals.length > 0
                ? `${pendingApprovals.length} waiting for your approval`
                : 'No pending approvals'}
            </p>
          </div>

          <div className="rounded-md border border-line bg-surface p-3.5">
            <p className="text-[11px] text-ink-subtle">File access &amp; drives</p>
            <p className="mt-1 font-display text-lg font-semibold text-ink tabular-nums">
              {p.roots ? `${p.roots.length} folder(s) shared` : `${accessibleDrives} drive(s) visible`}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              {p.inventory?.partial
                ? `${p.inventory.skippedLocations.length} folder(s) skipped (permissions)`
                : 'Read-only drive inventory synced'}
            </p>
          </div>

          <div className="rounded-md border border-line bg-surface p-3.5">
            <p className="text-[11px] text-ink-subtle">Last Scan &amp; Sync</p>
            <p className="mt-1 font-display text-lg font-semibold text-ink tabular-nums">
              {formatTimeAgo(p.inventory?.lastSyncedAt)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
              Loopback {p.policy?.bindAddress ?? BRAND.loopbackHost}:{p.policy?.port ?? BRAND.defaultPort}
            </p>
          </div>
        </div>
      </section>

      {/* Pending Approval Callout */}
      {pendingApprovals.length > 0 && (
        <section className="rounded-lg border border-line-strong bg-canvas p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-status-warn" strokeWidth={1.75} />
              <h2 className="font-display text-sm font-semibold text-ink">
                AI App Approvals Needed ({pendingApprovals.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => p.onNavigate('connections')}
              className="text-xs font-medium text-ink-muted hover:text-ink"
            >
              Open full approval queue →
            </button>
          </div>
          <div className="mt-3 divide-y divide-line rounded-md border border-line bg-surface">
            {pendingApprovals.map((req) => (
              <div
                key={req.approvalId}
                className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink">
                    {req.clientName} wants to run{' '}
                    <span className="font-mono">{req.toolName}</span>
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-ink-muted">
                    {req.targetSummary}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void p.onDecideApproval(req.approvalId, 'deny')}
                    className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface"
                  >
                    Deny
                  </button>
                  <button
                    type="button"
                    onClick={() => void p.onDecideApproval(req.approvalId, 'approve')}
                    className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-canvas hover:bg-accent-hover"
                  >
                    Approve once
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Permanent Controller & Recent Activity Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-line bg-canvas p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-ink">Desktop Controller &amp; Location</h2>
            {p.onOpenLocation && (
              <button
                type="button"
                onClick={() => void p.onOpenLocation?.('hostline-data')}
                className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Open folder
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            Hostline installs once on your computer and registers a permanent Desktop shortcut named{' '}
            <strong className="text-ink">Hostline</strong> for starting, stopping, updating, or scanning tools.
          </p>
          {p.installation && (
            <dl className="mt-4 divide-y divide-line rounded-md border border-line bg-surface px-3.5 text-xs">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-ink-subtle">Install folder</dt>
                <dd className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] text-ink">
                  <span className="truncate">{p.installation.installRoot}</span>
                  <button
                    type="button"
                    onClick={() => void copyInstallPath()}
                    aria-label="Copy install path"
                    className="shrink-0 text-ink-muted hover:text-ink"
                  >
                    {copiedPath ? <Check className="h-3.5 w-3.5 text-status-ok" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-ink-subtle">Desktop Controller</dt>
                <dd className="font-mono text-[11px] text-ink">
                  {p.installation.controllerPath ? 'hostline-controller.bat (ready)' : 'Run setup.bat to register'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-ink-subtle">Desktop shortcut</dt>
                <dd className="font-mono text-[11px] text-ink">
                  {p.installation.shortcutPath ? 'Hostline (Desktop)' : 'Pending setup'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-ink-subtle">Secret vault</dt>
                <dd className="font-mono text-[11px] text-ink">
                  {p.policy?.dpapiVaultSealed ? 'Windows DPAPI sealed' : 'Local 0600 file protection'}
                </dd>
              </div>
            </dl>
          )}
        </section>

        <section className="rounded-lg border border-line bg-canvas p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-ink">Recent AI App Requests</h2>
            <button
              type="button"
              onClick={() => p.onNavigate('activity')}
              className="text-xs font-medium text-ink-muted hover:text-ink"
            >
              View all ({p.toolCalls.length}) →
            </button>
          </div>
          <div className="mt-3 divide-y divide-line rounded-md border border-line bg-surface">
            {p.toolCalls.length === 0 ? (
              <p className="p-4 text-xs text-ink-muted">
                No requests yet. Once ChatGPT, Claude, Codex, or Gemini connects, activity appears here.
              </p>
            ) : (
              p.toolCalls.slice(0, 5).map((call) => (
                <div key={call.requestId} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">
                      {call.clientName} <span className="font-normal text-ink-muted">ran</span>{' '}
                      <span className="font-mono text-[11px]">{call.toolName}</span>
                    </p>
                    <p className="truncate font-mono text-[11px] text-ink-subtle">{call.argumentsSummary}</p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[11px] ${
                      call.status === 'completed'
                        ? 'text-status-ok'
                        : call.status === 'denied' || call.status === 'error'
                          ? 'text-status-err'
                          : 'text-status-warn'
                    }`}
                  >
                    {call.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. MY COMPUTER
 * ==========================================================================*/
function ComputerView(p: UnifiedDashboardDataProps) {
  const [newPath, setNewPath] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newAccess, setNewAccess] = useState<'read-only' | 'read-write'>('read-only');
  const [selectedFolder, setSelectedFolder] = useState<string>(Object.keys(PREVIEW_FILES)[0] ?? 'D:\\Projects');
  const [procFilter, setProcFilter] = useState('');

  const memPct =
    p.system && p.system.memoryTotalBytes > 0
      ? Math.round((p.system.memoryUsedBytes / p.system.memoryTotalBytes) * 100)
      : 0;

  const drivesToRender = useMemo(() => {
    if (p.volumes.length > 0) return p.volumes;
    return (p.inventory?.drivesInspected ?? []).map((d) => ({
      driveLetter: d.name,
      label: d.label || (d.accessible ? 'Local Drive' : 'Unavailable Drive'),
      filesystem: d.filesystem || 'Unknown',
      busType: 'NVMe' as const,
      totalBytes: d.totalBytes ?? 0,
      usedBytes: Math.max(0, (d.totalBytes ?? 0) - (d.freeBytes ?? 0)),
      freeBytes: d.freeBytes ?? 0,
      healthStatus: d.accessible ? ('Healthy' as const) : ('Warning' as const),
      bitLockerEnabled: false,
      readSpeedMBps: 0,
      writeSpeedMBps: 0,
      allowlistedRootCount: 0,
    }));
  }, [p.inventory?.drivesInspected, p.volumes]);

  const filteredProcesses = (p.processes ?? []).filter(
    (proc) =>
      !procFilter.trim() ||
      proc.name.toLowerCase().includes(procFilter.toLowerCase()) ||
      String(proc.pid).includes(procFilter.trim())
  );

  const previewEntries = PREVIEW_FILES[selectedFolder] ?? [];

  return (
    <div className="space-y-6">
      {/* OS & Hardware */}
      <section className="rounded-lg border border-line bg-canvas p-5">
        <h1 className="font-display text-lg font-semibold text-ink">My Computer</h1>
        <p className="mt-1 text-xs text-ink-muted">
          Operating system hardware, local drives, and folders accessible to AI apps.
        </p>

        {p.system ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-md border border-line bg-surface p-3.5 text-xs">
              <p className="text-ink-subtle">Operating system</p>
              <p className="mt-1 font-medium text-ink">{p.system.osName}</p>
              <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                Build {p.system.osBuild} ({p.system.architecture})
              </p>
            </div>
            <div className="rounded-md border border-line bg-surface p-3.5 text-xs">
              <p className="text-ink-subtle">Processor</p>
              <p className="mt-1 truncate font-medium text-ink">{p.system.cpuModel}</p>
              <p className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                {p.system.cpuCoresLogical} threads · {p.system.cpuUsagePercent}% load
              </p>
            </div>
            <div className="rounded-md border border-line bg-surface p-3.5 text-xs">
              <p className="text-ink-subtle">Memory</p>
              <p className="mt-1 font-medium text-ink tabular-nums">
                {formatBytes(p.system.memoryUsedBytes)} / {formatBytes(p.system.memoryTotalBytes)} ({memPct}%)
              </p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-canvas">
                <div className="h-full bg-ink" style={{ width: `${memPct}%` }} />
              </div>
            </div>
            <div className="rounded-md border border-line bg-surface p-3.5 text-xs">
              <p className="text-ink-subtle">User &amp; privileges</p>
              <p className="mt-1 font-mono text-ink">{p.system.windowsUser}</p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                {p.system.elevationState === 'standard' ? 'Standard user (recommended)' : 'Elevated administrator'}
              </p>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-xs text-ink-muted">Hardware snapshot unavailable from agent.</p>
        )}
      </section>

      {/* Drives & Storage */}
      <section className="rounded-lg border border-line bg-canvas p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
            <h2 className="font-display text-sm font-semibold text-ink">Drives &amp; Storage</h2>
          </div>
          <span className="text-[11px] text-ink-subtle">
            Metadata &amp; free space only — personal files are never indexed automatically
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {drivesToRender.length === 0 ? (
            <p className="text-xs text-ink-muted">Run Scan &amp; Sync to refresh local drives.</p>
          ) : (
            drivesToRender.map((vol) => {
              const pct = vol.totalBytes > 0 ? Math.round((vol.usedBytes / vol.totalBytes) * 100) : 0;
              return (
                <div key={vol.driveLetter} className="rounded-md border border-line bg-surface p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-ink">{vol.driveLetter}</span>
                    <span className="font-mono text-[11px] text-ink-subtle">{vol.filesystem}</span>
                  </div>
                  <p className="mt-1 font-medium text-ink">{vol.label}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                    {vol.totalBytes > 0
                      ? `${formatBytes(vol.freeBytes)} free of ${formatBytes(vol.totalBytes)}`
                      : 'Metadata unavailable'}
                  </p>
                  {vol.totalBytes > 0 && (
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-canvas">
                      <div className="h-full bg-ink" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* File Access (Allowlisted Roots) */}
      <section className="rounded-lg border border-line bg-canvas p-5">
        <h2 className="font-display text-sm font-semibold text-ink">File Access (Allowed Folders)</h2>
        <p className="mt-1 text-xs text-ink-muted">
          AI apps can only view or edit files inside folders you explicitly allow below. Everything else on your PC stays private.
        </p>

        {p.mode === 'preview' && p.roots ? (
          <div className="mt-4 space-y-4">
            <div className="divide-y divide-line rounded-md border border-line bg-surface">
              {p.roots.map((root) => (
                <div key={root.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono font-medium text-ink">{root.path}</p>
                    <p className="text-[11px] text-ink-muted">{root.label}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => p.onToggleRootAccess?.(root.id)}
                      className="rounded border border-line bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink hover:bg-surface-subtle"
                    >
                      {root.access}
                    </button>
                    {PREVIEW_FILES[root.path] && (
                      <button
                        type="button"
                        onClick={() => setSelectedFolder(root.path)}
                        className="rounded border border-line bg-canvas px-2.5 py-1 text-[11px] text-ink hover:bg-surface-subtle"
                      >
                        Browse
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => p.onRemoveRoot?.(root.id)}
                      aria-label={`Remove ${root.path}`}
                      className="rounded border border-line bg-canvas p-1 text-ink-muted hover:text-status-err"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newPath.trim()) return;
                p.onAddRoot?.(newPath, newLabel, newAccess);
                setNewPath('');
                setNewLabel('');
              }}
              className="grid gap-2 sm:grid-cols-12"
            >
              <input
                type="text"
                value={newPath}
                onChange={(e) => setNewPath(e.target.value)}
                placeholder="D:\Projects\my-app"
                className="rounded-md border border-line bg-surface px-3 py-1.5 font-mono text-xs text-ink sm:col-span-5"
              />
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Folder description"
                className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink sm:col-span-3"
              />
              <select
                value={newAccess}
                onChange={(e) => setNewAccess(e.target.value as 'read-only' | 'read-write')}
                className="rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs text-ink sm:col-span-2"
              >
                <option value="read-only">read-only</option>
                <option value="read-write">read-write</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-canvas hover:bg-accent-hover sm:col-span-2"
              >
                <Plus className="h-3.5 w-3.5" />
                Add folder
              </button>
            </form>

            {previewEntries.length > 0 && (
              <div className="rounded-md border border-line bg-surface p-3">
                <p className="mb-2 font-mono text-[11px] text-ink-subtle">Sample folder view: {selectedFolder}</p>
                <div className="divide-y divide-line text-xs">
                  {previewEntries.map((ent) => (
                    <div key={ent.path} className="flex items-center justify-between py-1.5">
                      <span className="font-mono text-ink">{ent.kind === 'directory' ? `[DIR] ${ent.name}` : ent.name}</span>
                      <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
                        {ent.kind === 'file' ? formatBytes(ent.sizeBytes) : 'folder'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-3 rounded-md border border-line bg-surface p-3.5 text-xs text-ink-muted">
            Active file-access boundaries are stored inside{' '}
            <code className="font-mono text-ink">{p.installation?.configFile ?? 'config/agent.json'}</code> under{' '}
            <code className="font-mono text-ink">allowedRoots</code>. Default fresh setups start with zero exposed directories until you add paths intentionally.
          </div>
        )}
      </section>

      {/* Running Applications (when present in preview) */}
      {p.processes && p.processes.length > 0 && (
        <section className="rounded-lg border border-line bg-canvas p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">Running Applications</h2>
              <p className="text-xs text-ink-muted">
                Hostline-managed sessions vs other desktop apps (unrelated processes are never terminated automatically).
              </p>
            </div>
            <input
              type="search"
              value={procFilter}
              onChange={(e) => setProcFilter(e.target.value)}
              placeholder="Filter app or PID..."
              className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink"
            />
          </div>
          <div className="hl-scroll mt-3 overflow-x-auto rounded-md border border-line">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-surface-subtle text-[11px] text-ink-subtle">
                <tr>
                  <th className="px-3.5 py-2 font-medium">PID</th>
                  <th className="px-3 py-2 font-medium">Application</th>
                  <th className="px-3 py-2 font-medium">Scope</th>
                  <th className="px-3 py-2 font-medium">Memory</th>
                  <th className="px-3.5 py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredProcesses.slice(0, 8).map((proc) => (
                  <tr key={proc.pid}>
                    <td className="px-3.5 py-2 font-mono text-[11px] text-ink-subtle tabular-nums">{proc.pid}</td>
                    <td className="px-3 py-2 font-mono text-ink">{proc.name}</td>
                    <td className="px-3 py-2 text-[11px] text-ink-muted">
                      {proc.managedByHostline ? 'Managed by Hostline' : 'User application'}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-ink-muted tabular-nums">
                      {formatBytes(proc.memoryBytes)}
                    </td>
                    <td className="px-3.5 py-2 text-right">
                      {proc.managedByHostline && p.onTerminateProcess && proc.name !== 'hostline-agent.exe' && (
                        <button
                          type="button"
                          onClick={() => p.onTerminateProcess?.(proc.pid)}
                          className="rounded border border-line bg-canvas px-2 py-0.5 text-[11px] text-ink hover:bg-surface"
                        >
                          Stop session
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. TOOLS AND APPS
 * ==========================================================================*/
const CATEGORY_LABELS: Record<string, string> = {
  all: 'All Categories',
  runtime: 'Runtimes',
  'package-manager': 'Package Managers',
  vcs: 'Version Control',
  shell: 'Shells & Terminals',
  compiler: 'Compilers & Build Tools',
  sdk: 'SDKs & Mobile',
  container: 'Containers',
  media: 'Media & Utilities',
  browser: 'Browsers',
  editor: 'Editors & IDEs',
  custom: 'Custom Tools',
};

function ToolsAndAppsView(p: UnifiedDashboardDataProps) {
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'missing' | 'attention'>('all');

  const inv = p.inventory;
  const tools = inv?.tools ?? [];

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tools.filter((t) => {
      if (catFilter !== 'all' && t.category !== catFilter) return false;
      if (statusFilter === 'ready' && !(t.available && t.compatible && t.usableByCurrentUser)) return false;
      if (statusFilter === 'missing' && t.available) return false;
      if (statusFilter === 'attention' && (!t.available || (t.compatible && t.usableByCurrentUser))) return false;
      if (!q) return true;
      return (
        t.displayName.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        (t.executablePath ?? '').toLowerCase().includes(q) ||
        (t.version ?? '').toLowerCase().includes(q)
      );
    });
  }, [catFilter, query, statusFilter, tools]);

  const requiredList = filteredTools.filter((t) => t.recommended);
  const optionalList = filteredTools.filter((t) => !t.recommended);

  const renderToolRow = (t: DiscoveredToolRecord) => {
    const stateLabel = !t.available
      ? 'Not Installed'
      : !t.usableByCurrentUser
        ? 'Needs Permission'
        : !t.compatible
          ? 'Version Too Old'
          : 'Ready';

    const stateTone = !t.available
      ? 'text-ink-subtle'
      : !t.usableByCurrentUser || !t.compatible
        ? 'text-status-warn'
        : 'text-status-ok';

    return (
      <tr key={t.id} className="hover:bg-surface/60">
        <td className="px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="font-medium text-ink">{t.displayName}</span>
            {t.recommended && (
              <span className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-ink-muted">
                Required
              </span>
            )}
            {t.custom && (
              <span className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-ink-muted">
                Custom
              </span>
            )}
          </div>
          {t.notes && <p className="mt-0.5 text-[11px] text-ink-muted">{t.notes}</p>}
        </td>
        <td className={`px-3 py-3 font-mono text-[11px] whitespace-nowrap ${stateTone}`}>{stateLabel}</td>
        <td className="px-3 py-3 font-mono text-[11px] text-ink tabular-nums whitespace-nowrap">
          {t.version ?? '—'}
          {t.minVersion && (
            <span className="ml-1 text-ink-subtle">(min {t.minVersion})</span>
          )}
        </td>
        <td className="px-3 py-3 font-mono text-[11px] text-ink-muted whitespace-nowrap">
          {t.source}
        </td>
        <td className="max-w-xs truncate px-4 py-3 font-mono text-[11px] text-ink-subtle" title={t.executablePath || ''}>
          {t.executablePath || t.allDetectedPaths[0] || 'Not found on system'}
        </td>
      </tr>
    );
  };

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-line bg-canvas p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-lg font-semibold text-ink">Tools and Apps</h1>
            <p className="mt-1 text-xs text-ink-muted">
              Read-only inventory of compilers, runtimes, package managers, SDKs, browsers, and custom tools across your drives and Registry.
            </p>
          </div>
          <button
            type="button"
            disabled={inv?.status === 'scanning'}
            onClick={() => void p.onScanAndSync()}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-canvas hover:bg-accent-hover disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${inv?.status === 'scanning' ? 'animate-spin' : ''}`} />
            {inv?.status === 'scanning' ? `Scanning ${inv.progressPercent}%` : 'Scan & Sync'}
          </button>
        </div>

        {/* Summary strip */}
        {inv && (
          <div className="mt-4 grid gap-3 border-t border-line pt-4 text-xs sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <p className="text-[11px] text-ink-subtle">Installed / Detected</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-ink tabular-nums">
                {tools.filter((t) => t.available).length} / {tools.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-ink-subtle">Locations inspected</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-ink tabular-nums">
                {inv.locationsScanned}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-ink-subtle">Newly installed / Updated</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-ink tabular-nums">
                +{inv.diff.newlyInstalled.length} / {inv.diff.updated.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-ink-subtle">Custom definitions</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-ink tabular-nums">
                {inv.customRegistryLoaded}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-ink-subtle">Last synced</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-ink tabular-nums">
                {formatTimeAgo(inv.lastSyncedAt)}
              </p>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-ink-subtle" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tool name, path, or version..."
              className="w-full rounded-md border border-line bg-surface py-1.5 pr-3 pl-8 text-xs text-ink"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            aria-label="Filter by category"
            className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink"
          >
            {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            aria-label="Filter by availability"
            className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink"
          >
            <option value="all">All Statuses</option>
            <option value="ready">Ready Only</option>
            <option value="missing">Not Installed</option>
            <option value="attention">Needs Attention / Incompatible</option>
          </select>
        </div>
      </section>

      {/* Partial scan / skipped permission paths */}
      {inv && inv.skippedLocations.length > 0 && (
        <section className="rounded-lg border border-line bg-canvas p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-status-warn">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="font-semibold text-ink">
                Partial Scan ({inv.skippedLocations.length} folder(s) could not be read as standard user)
              </span>
            </div>
            <button
              type="button"
              onClick={() => void p.onScanAndSync({ elevatedScan: true })}
              className="rounded-md border border-line bg-surface px-3 py-1 text-xs font-medium text-ink hover:bg-canvas whitespace-nowrap"
            >
              Run scan-only elevation (UAC)
            </button>
          </div>
          <div className="mt-2.5 space-y-1 rounded-md border border-line bg-surface p-3 font-mono text-[11px] text-ink-muted">
            {inv.skippedLocations.map((s) => (
              <div key={s.path} className="flex flex-wrap items-center justify-between gap-2">
                <span className="break-all text-ink">{s.path}</span>
                <span className="text-ink-subtle">
                  {s.code} · {s.reason}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Required Tools Table */}
      <section className="overflow-hidden rounded-lg border border-line bg-canvas">
        <div className="border-b border-line px-4 py-3 sm:px-5">
          <h2 className="font-display text-sm font-semibold text-ink">Required Tools</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Core runtimes needed for Hostline’s local agent, MCP transport, and automated verification.
          </p>
        </div>
        <div className="hl-scroll overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-surface-subtle text-[11px] text-ink-subtle">
              <tr>
                <th className="px-4 py-2.5 font-medium">Tool</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Version</th>
                <th className="px-3 py-2.5 font-medium">Source</th>
                <th className="px-4 py-2.5 font-medium">Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {requiredList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-5 text-center text-ink-muted">
                    No matching required tools. Click Scan &amp; Sync above to inspect your system.
                  </td>
                </tr>
              ) : (
                requiredList.map(renderToolRow)
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Other Developer Tools Table */}
      <section className="overflow-hidden rounded-lg border border-line bg-canvas">
        <div className="border-b border-line px-4 py-3 sm:px-5">
          <h2 className="font-display text-sm font-semibold text-ink">Other Developer Tools &amp; Apps</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Languages, SDKs, compilers, containers, browsers, and custom definitions from{' '}
            <code className="font-mono">config/tool-registry.json</code>.
          </p>
        </div>
        <div className="hl-scroll overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-surface-subtle text-[11px] text-ink-subtle">
              <tr>
                <th className="px-4 py-2.5 font-medium">Tool</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Version</th>
                <th className="px-3 py-2.5 font-medium">Source</th>
                <th className="px-4 py-2.5 font-medium">Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {optionalList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-5 text-center text-ink-muted">
                    No matching optional tools found with the active filter.
                  </td>
                </tr>
              ) : (
                optionalList.map(renderToolRow)
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* MCP Tool Capabilities Disclosure */}
      <details className="rounded-lg border border-line bg-canvas">
        <summary className="cursor-pointer px-4 py-3 font-display text-sm font-semibold text-ink sm:px-5">
          AI Capability Registry ({p.tools.length} MCP tools)
        </summary>
        <div className="divide-y divide-line border-t border-line">
          {p.tools.map((tool) => (
            <div key={tool.name} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-5">
              <div>
                <p className="font-mono font-medium text-ink">{tool.name}</p>
                <p className="text-[11px] text-ink-muted">{tool.description}</p>
              </div>
              <span className="font-mono text-[11px] text-ink-subtle">
                {tool.enabled ? `policy=${tool.defaultPolicy}` : 'disabled'}
              </span>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

/* ============================================================================
 * 4. ACTIVITY
 * ==========================================================================*/
function ActivityView(p: UnifiedDashboardDataProps) {
  const [filterClient, setFilterClient] = useState<string>('all');

  const visibleCalls = p.toolCalls.filter(
    (c) => filterClient === 'all' || c.clientId === filterClient
  );

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-line bg-canvas p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-semibold text-ink">Activity</h1>
            <p className="mt-1 text-xs text-ink-muted">
              Plain-English record of AI app actions, approval decisions, and system tool scans.
            </p>
          </div>
          <select
            value={filterClient}
            onChange={(e) => setFilterClient(e.target.value)}
            aria-label="Filter by AI app"
            className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink"
          >
            <option value="all">All AI Apps</option>
            {p.clients.map((c) => (
              <option key={c.clientId} value={c.clientId}>
                {c.displayName}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 divide-y divide-line rounded-md border border-line bg-surface">
          {visibleCalls.length === 0 ? (
            <p className="p-5 text-center text-xs text-ink-muted">
              No AI app activity recorded yet.
            </p>
          ) : (
            visibleCalls.map((call) => (
              <div key={call.requestId} className="space-y-1.5 px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-semibold text-ink">{call.clientName}</span>{' '}
                    <span className="text-ink-muted">requested</span>{' '}
                    <code className="font-mono text-ink">{call.toolName}</code>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {(call.status === 'running' || call.status === 'awaiting_approval') && p.onCancelToolCall && (
                      <button
                        type="button"
                        onClick={() => void p.onCancelToolCall?.(call.requestId)}
                        className="rounded border border-line bg-canvas px-2 py-0.5 text-[11px] text-ink hover:bg-surface-subtle"
                      >
                        Cancel
                      </button>
                    )}
                    <span
                      className={`font-mono text-[11px] ${
                        call.status === 'completed'
                          ? 'text-status-ok'
                          : call.status === 'denied' || call.status === 'error'
                            ? 'text-status-err'
                            : 'text-status-warn'
                      }`}
                    >
                      {call.status}
                    </span>
                  </div>
                </div>
                <p className="break-all font-mono text-[11px] text-ink-muted">{call.argumentsSummary}</p>
                {call.errorMessage && (
                  <p className="text-[11px] text-status-err">{call.errorMessage}</p>
                )}
                <details className="pt-0.5">
                  <summary className="cursor-pointer text-[11px] text-ink-subtle hover:text-ink">
                    Technical details
                  </summary>
                  <p className="mt-1 font-mono text-[11px] text-ink-subtle">
                    requestId={call.requestId} · sessionId={call.sessionId} · duration={call.durationMs}ms ·{' '}
                    {new Date(call.timestamp).toLocaleString()}
                  </p>
                </details>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 5. SECURITY
 * ==========================================================================*/
function SecurityView(p: UnifiedDashboardDataProps) {
  const pol = p.policy;
  const allowlist = pol?.allowedExecutables ?? [];

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-line bg-canvas p-5">
        <h1 className="font-display text-lg font-semibold text-ink">Security</h1>
        <p className="mt-1 text-xs text-ink-muted">
          Hostline keeps access restricted to this PC, protects tokens in your Windows DPAPI vault, and asks before making changes.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-md border border-line bg-surface p-4 text-xs">
            <p className="text-ink-subtle">Local-Only Network</p>
            <p className="mt-1 font-mono font-semibold text-ink">
              {pol ? `${pol.bindAddress}:${pol.port}` : `${BRAND.loopbackHost}:${BRAND.defaultPort}`}
            </p>
            <p className="mt-1 text-ink-muted">
              Remote internet tunnels are{' '}
              <strong className="text-ink">{pol?.remoteTunnelEnabled ? 'enabled' : 'disabled by default'}</strong>. Origin and CSRF headers are strictly verified.
            </p>
          </div>

          <div className="rounded-md border border-line bg-surface p-4 text-xs">
            <p className="text-ink-subtle">Secret Vault Protection</p>
            <p className="mt-1 font-semibold text-ink">
              {pol?.dpapiVaultSealed ? 'Windows DPAPI (CurrentUser)' : 'POSIX 0600 file'}
            </p>
            <p className="mt-1 text-ink-muted">
              Tokens stay sealed inside <code className="font-mono">vault.dpapi.json</code>. Plaintext export is{' '}
              <strong className="text-ink">{pol?.plaintextCredentialsExported ? 'ON (opt-in)' : 'OFF'}</strong>.
            </p>
          </div>

          <div className="rounded-md border border-line bg-surface p-4 text-xs">
            <p className="text-ink-subtle">Allowed Programs</p>
            <p className="mt-1 font-semibold text-ink">
              {allowlist.length > 0 ? `${allowlist.length} explicit executables` : 'Strict default (0 allowed)'}
            </p>
            <p className="mt-1 text-ink-muted">
              Every shell command validates exact binary identity, working folder, and explicit operator confirmation.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-canvas p-5">
        <h2 className="font-display text-sm font-semibold text-ink">Approval &amp; Confirmation Rules</h2>
        <div className="mt-3 divide-y divide-line rounded-md border border-line bg-surface px-4 text-xs">
          {[
            {
              key: 'confirmOnDelete' as const,
              label: 'Confirm before deleting files or moving to Recycle Bin',
              val: pol?.confirmOnDelete ?? true,
            },
            {
              key: 'confirmOnProcessTerminate' as const,
              label: 'Confirm before stopping any Hostline-managed process',
              val: pol?.confirmOnProcessTerminate ?? true,
            },
            {
              key: 'confirmOnOutsideCwd' as const,
              label: 'Confirm when a command references a path outside its workspace',
              val: pol?.confirmOnOutsideCwd ?? true,
            },
          ].map((rule) => (
            <div key={rule.key} className="flex items-center justify-between gap-3 py-3">
              <span className="text-ink">{rule.label}</span>
              {p.mode === 'preview' && p.onUpdatePolicy ? (
                <button
                  type="button"
                  onClick={() => p.onUpdatePolicy?.({ [rule.key]: !rule.val })}
                  className="rounded border border-line bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink hover:bg-surface-subtle"
                >
                  {rule.val ? 'Required' : 'Bypassed'}
                </button>
              ) : (
                <span className="font-mono text-[11px] text-status-ok">
                  {rule.val ? 'Required' : 'Disabled'}
                </span>
              )}
            </div>
          ))}
        </div>

        {allowlist.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-medium text-ink">Configured Executable Allowlist</p>
            <div className="mt-1.5 space-y-1 rounded-md border border-line bg-surface p-3 font-mono text-[11px] text-ink-muted">
              {allowlist.map((exe) => (
                <div key={exe} className="break-all">
                  {exe}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/* ============================================================================
 * 6. SETTINGS (includes collapsible technical diagnostics, logs & audit)
 * ==========================================================================*/
function SettingsView(p: UnifiedDashboardDataProps) {
  const [draftConfig, setDraftConfig] = useState(p.configJson ?? '');
  const [saveErr, setSaveErr] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-line bg-canvas p-5">
        <h1 className="font-display text-lg font-semibold text-ink">Settings &amp; Installation</h1>
        <p className="mt-1 text-xs text-ink-muted">
          Adaptive installation paths, safe 12-step updates, uninstallation behavior, and expandable technical logs.
        </p>

        {p.installation && (
          <dl className="mt-4 divide-y divide-line rounded-md border border-line bg-surface px-4 text-xs">
            {[
              ['Version', p.installation.version],
              ['Install root', p.installation.installRoot],
              ['Source directory', p.installation.sourceDir],
              ['Config file', p.installation.configFile],
              ['DPAPI Vault', p.installation.vaultFile],
              ['Desktop Controller', p.installation.controllerPath],
              ['Desktop Shortcut', p.installation.shortcutPath],
            ].map(([lbl, val]) => (
              <div key={lbl} className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <dt className="text-ink-subtle">{lbl}</dt>
                <dd className="break-all font-mono text-[11px] text-ink sm:text-right">{val}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-line bg-canvas p-5 text-xs">
          <h2 className="font-display text-sm font-semibold text-ink">Updates &amp; Automatic Rollback</h2>
          <p className="mt-1.5 leading-relaxed text-ink-muted">
            Updates run safely from your <strong className="text-ink">Hostline Desktop Controller</strong> (option 6). Every release verifies the GitHub tag and SHA-256 checksum before extracting, runs frozen-lockfile installs and MCP tests, and automatically restores your previous working installation if anything fails—never touching your config, DPAPI vault, or logs.
          </p>
        </section>

        <section className="rounded-lg border border-line bg-canvas p-5 text-xs">
          <h2 className="font-display text-sm font-semibold text-ink">Safe Uninstallation</h2>
          <p className="mt-1.5 leading-relaxed text-ink-muted">
            Uninstalling from the Desktop Controller (option 9) or <code className="font-mono">hostline-uninstall.bat</code>{' '}
            removes application files and the Desktop shortcut while <strong className="text-ink">preserving</strong> your configuration, DPAPI vault, logs, and backups by default. Saved user data is only removed after a second explicit confirmation.
          </p>
          <Link
            to="/download"
            className="mt-3 inline-block font-medium text-ink hover:underline"
          >
            Download installer &amp; uninstaller scripts →
          </Link>
        </section>
      </div>

      {p.mode === 'preview' && p.onSaveConfigJson && (
        <section className="rounded-lg border border-line bg-canvas p-5">
          <h2 className="font-display text-sm font-semibold text-ink">Agent Configuration (Preview JSON)</h2>
          <textarea
            value={draftConfig}
            onChange={(e) => setDraftConfig(e.target.value)}
            rows={8}
            className="hl-scroll mt-3 w-full rounded-md border border-line bg-surface p-3 font-mono text-[11px] text-ink focus:border-accent focus:outline-none"
          />
          {saveErr && <p className="mt-1.5 text-xs text-status-err">{saveErr}</p>}
          <button
            type="button"
            onClick={() => {
              const res = p.onSaveConfigJson?.(draftConfig);
              setSaveErr(res && !res.ok ? res.error ?? 'Invalid JSON' : null);
            }}
            className="mt-2 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-canvas hover:bg-accent-hover"
          >
            Validate &amp; save preview config
          </button>
        </section>
      )}

      {/* Collapsible Technical Diagnostics (Audit & Logs) */}
      <details className="rounded-lg border border-line bg-canvas">
        <summary className="cursor-pointer px-4 py-3 font-display text-sm font-semibold text-ink sm:px-5">
          Technical Diagnostics, Audit Trail &amp; Logs ({p.audit.length} audit · {p.logs.length} logs)
        </summary>
        <div className="space-y-5 border-t border-line p-4 sm:p-5">
          <div>
            <h3 className="text-xs font-semibold text-ink">Security Audit Trail</h3>
            <div className="hl-scroll mt-2 max-h-60 overflow-auto rounded-md border border-line bg-surface">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-canvas text-[11px] text-ink-subtle">
                  <tr>
                    <th className="px-3 py-2 font-medium">Time</th>
                    <th className="px-3 py-2 font-medium">Actor</th>
                    <th className="px-3 py-2 font-medium">Action</th>
                    <th className="px-3 py-2 font-medium">Target</th>
                    <th className="px-3 py-2 font-medium">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {p.audit.map((entry) => (
                    <tr key={entry.id}>
                      <td className="px-3 py-1.5 font-mono text-[11px] text-ink-subtle whitespace-nowrap">
                        {new Date(entry.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="px-3 py-1.5 text-ink whitespace-nowrap">{entry.actor}</td>
                      <td className="px-3 py-1.5 font-mono text-[11px] text-ink">{entry.action}</td>
                      <td className="max-w-xs truncate px-3 py-1.5 font-mono text-[11px] text-ink-muted">
                        {entry.target}
                      </td>
                      <td className="px-3 py-1.5 font-mono text-[11px] text-ink-muted">{entry.outcome}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-ink">Agent Diagnostic Log (Tokens Redacted)</h3>
            <pre className="hl-scroll mt-2 max-h-64 overflow-auto rounded-md border border-line bg-surface p-3 font-mono text-[11px] leading-relaxed text-ink-muted">
              {p.logs.length === 0
                ? 'No diagnostic log lines captured yet.'
                : p.logs.map((l) => `${l.timestamp} [${l.level}] ${l.component}: ${l.message}`).join('\n')}
            </pre>
          </div>
        </div>
      </details>
    </div>
  );
}
