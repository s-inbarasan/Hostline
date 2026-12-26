import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronRight,
  Copy,
  Download,
  FolderOpen,
  Globe,
  HardDrive,
  Home,
  Link2,
  Lock,
  Monitor,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Terminal,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useGsapMotion } from '../../utils/gsapMotion';
import type {
  AllowlistedRoot,
  ApprovalRequest,
  AuditEntry,
  ClientConnection,
  ClientVendor,
  DirectoryListingResponse,
  DiscoveredToolRecord,
  FileEntry,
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
  SecurityPolicyPatch,
  StorageVolume,
  SystemSnapshot,
  ToolCallRecord,
  TunnelConfigPatch,
} from '../../../packages/protocol';
import { BRAND } from '../../config/brand';
import { PREVIEW_FILES } from '../../data/previewData';
import { ServiceIcon } from '../../components/ServiceIcon';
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
  icon: typeof Home;
}[] = [
  { id: 'home', label: 'Home', subtitle: 'Summary, approvals & access', icon: Home },
  { id: 'computer', label: 'My Computer', subtitle: 'Hardware & drives', icon: Monitor },
  { id: 'tools', label: 'Tools and Apps', subtitle: 'Detected tools & capabilities', icon: Wrench },
  { id: 'connections', label: 'Connections', subtitle: 'AI app setups & keys', icon: Link2 },
  { id: 'activity', label: 'Activity', subtitle: 'Recent requests & sync history', icon: Terminal },
  { id: 'security', label: 'Security', subtitle: 'Loopback, vault & tunnel', icon: Lock },
  { id: 'settings', label: 'Settings', subtitle: 'Install root & updates', icon: Settings },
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

function downloadJsonFile(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildSanitizedDiagnostics(p: UnifiedDashboardDataProps) {
  return {
    exportedAt: new Date().toISOString(),
    mode: p.mode,
    version: BRAND.version,
    system: p.system,
    installation: p.installation,
    policySummary: p.policy
      ? {
          bindAddress: p.policy.bindAddress,
          port: p.policy.port,
          remoteTunnelEnabled: p.policy.remoteTunnelEnabled,
          dpapiVaultSealed: p.policy.dpapiVaultSealed,
          plaintextCredentialsExported: p.policy.plaintextCredentialsExported,
          allowedExecutableCount: p.policy.allowedExecutables?.length ?? 0,
        }
      : null,
    inventorySummary: p.inventory
      ? {
          status: p.inventory.status,
          lastSyncedAt: p.inventory.lastSyncedAt,
          locationsScanned: p.inventory.locationsScanned,
          toolsDetected: p.inventory.tools.filter((t) => t.available).length,
          toolsTotal: p.inventory.tools.length,
        }
      : null,
    clients: p.clients.map((c) => ({
      clientId: c.clientId,
      displayName: c.displayName,
      status: c.status,
      externalClientVerified: c.externalClientVerified,
    })),
    recentAudit: p.audit.slice(0, 25),
    logs: p.logs.slice(0, 50),
  };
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
  onSimulateConcurrencyBurst?: () => void;
  onSimulateWriteCheck?: (rootId: string) => void;
  onTestClient: (clientId: string) => unknown;
  onCreateClient?: (input: {
    displayName: string;
    vendor: ClientVendor;
    iconSlug: string;
    allowedToolCategories: McpToolDefinition['category'][];
  }) => Promise<{ client: ClientConnection; issuedToken: string } | null>;
  onRotateClientToken?: (clientId: string) => void | Promise<string | null>;
  onUpdateClientStatus?: (clientId: string, status: ClientConnection['status']) => void | Promise<void>;
  onOpenLocation?: (targetId: OpenLocationRequest['targetId']) => void | Promise<unknown>;
  onPickFolder?: () => Promise<string | null>;
  onReadResource?: (uri: string) => Promise<{ mimeType: string; text: string } | null>;
  onBrowseDirectory?: (path: string, cursor?: string) => Promise<DirectoryListingResponse | null>;
  onCancelToolCall?: (requestId: string) => void | Promise<void>;
  onScanAndSync: (opts?: { elevatedScan?: boolean }) => void | Promise<void>;
  onCancelScan: () => void | Promise<void>;
  onAddRoot?: (path: string, label: string, access: 'read-only' | 'read-write', allowDelete?: boolean) => void | Promise<void>;
  onRemoveRoot?: (id: string) => void | Promise<void>;
  onToggleRootAccess?: (id: string) => void | Promise<void>;
  onToggleRootDelete?: (id: string) => void | Promise<void>;
  onTerminateProcess?: (pid: number) => void | Promise<void>;
  onUpdatePolicy?: (patch: SecurityPolicyPatch) => void | Promise<boolean> | Promise<void>;
  onUpdateNetwork?: (patch: TunnelConfigPatch) => void | Promise<void>;
  onStartTunnel?: (opts?: { provider?: NetworkStatus['tunnelProvider']; customTunnelUrl?: string | null }) => void | Promise<void>;
  onStopTunnel?: () => void | Promise<void>;
  onSaveConfigJson?: (next: string) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
}

export function UnifiedDashboardViews(props: UnifiedDashboardDataProps) {
  const sectionRootRef = useRef<HTMLDivElement | null>(null);
  useGsapMotion(sectionRootRef, [props.activeSection]);

  const content = (() => {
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
            network={props.network}
            clients={props.clients}
            resources={props.resources}
            approvals={props.approvals}
            connectionTests={props.connectionTests}
            onDecideApproval={props.onDecideApproval}
            onTestClient={props.onTestClient}
            onCreateClient={props.onCreateClient}
            onRotateClientToken={props.onRotateClientToken}
            onUpdateClientStatus={props.onUpdateClientStatus}
            onOpenLocation={props.onOpenLocation}
            onReadResource={props.onReadResource}
            onNavigateSecurity={() => props.onNavigate('security')}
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
  })();

  return (
    <div ref={sectionRootRef} key={props.activeSection}>
      {content}
    </div>
  );
}

/* ============================================================================
 * 1. HOME
 * ==========================================================================*/
function HomeView(p: UnifiedDashboardDataProps) {
  const [copiedPath, setCopiedPath] = useState(false);
  const [copiedTunnel, setCopiedTunnel] = useState(false);
  const [showChecklist, setShowChecklist] = useState(false);
  const [newAccess, setNewAccess] = useState<'read-only' | 'read-write'>('read-only');
  const [newAllowDelete, setNewAllowDelete] = useState(false);
  const [pickingFolder, setPickingFolder] = useState(false);
  const [showPreviewFolderPicker, setShowPreviewFolderPicker] = useState(false);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [browsedEntries, setBrowsedEntries] = useState<FileEntry[]>([]);
  const [browseCursor, setBrowseCursor] = useState<string | null>(null);
  const [browseLoading, setBrowseLoading] = useState(false);

  const handleBrowseFolder = async (folderPath: string, cursor?: string) => {
    setSelectedFolder(folderPath);
    if (p.onBrowseDirectory) {
      setBrowseLoading(true);
      try {
        const res = await p.onBrowseDirectory(folderPath, cursor);
        if (res) {
          setBrowsedEntries((prev) => (cursor ? [...prev, ...res.entries] : res.entries));
          setBrowseCursor(res.nextCursor);
          return;
        }
      } finally {
        setBrowseLoading(false);
      }
    }
    setBrowsedEntries(PREVIEW_FILES[folderPath] ?? []);
    setBrowseCursor(null);
  };

  const availableDrives = useMemo(() => {
    if (p.volumes.length > 0) return p.volumes;
    return (p.inventory?.drivesInspected ?? []).map((d) => ({
      driveLetter: d.name,
      label: d.label || (d.accessible ? 'Local Drive' : 'Unavailable Drive'),
      filesystem: d.filesystem || 'Unknown',
      busType: 'NVMe' as const,
      totalBytes: d.totalBytes ?? 0,
      usedBytes: Math.max(0, (d.totalBytes ?? 0) - (d.freeBytes ?? 0)),
      freeBytes: d.freeBytes ?? 0,
      healthStatus: d.accessible ? ('Unknown' as const) : ('Warning' as const),
      bitLockerEnabled: null,
      readSpeedMBps: null,
      writeSpeedMBps: null,
      allowlistedRootCount: 0,
    }));
  }, [p.inventory?.drivesInspected, p.volumes]);

  const normalizeRootPath = (val: string) =>
    val.trim().toLowerCase().replace(/[\\/]+$/, '');

  const isRootAlreadyAdded = (candidate: string) => {
    const key = normalizeRootPath(candidate);
    return (p.roots ?? []).some((r) => normalizeRootPath(r.path) === key);
  };

  const handlePickFolder = async () => {
    if (p.mode === 'preview' || !p.onPickFolder) {
      setShowPreviewFolderPicker((prev) => !prev);
      return;
    }
    setPickingFolder(true);
    try {
      const picked = await p.onPickFolder();
      if (picked) {
        const cleanLabel = picked.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || picked;
        await p.onAddRoot?.(picked, cleanLabel, newAccess, newAccess === 'read-write' ? newAllowDelete : false);
      }
    } finally {
      setPickingFolder(false);
    }
  };

  const handleAddDrive = async (driveLetter: string, label: string) => {
    const driveRoot = /^[a-zA-Z]:$/.test(driveLetter.trim())
      ? `${driveLetter.trim()}\\`
      : driveLetter.trim();
    if (isRootAlreadyAdded(driveRoot)) return;
    await p.onAddRoot?.(
      driveRoot,
      label ? `${label} (${driveRoot})` : `Drive ${driveRoot}`,
      newAccess,
      newAccess === 'read-write' ? newAllowDelete : false
    );
  };

  const tunnelMcpEndpoint =
    p.network?.tunnelEnabled && p.network.tunnelEndpoint
      ? `${p.network.tunnelEndpoint.replace(/\/+$/, '')}/mcp`
      : null;

  const pendingApprovals = p.approvals.filter((a) => a.status === 'pending');
  const connectedClients = p.clients.filter((c) => c.status === 'connected').length;
  const discoveredTools = p.inventory?.tools ?? [];
  const requiredTools = discoveredTools.filter((t) => t.recommended);
  const readyRequired = requiredTools.filter((t) => t.available && t.compatible).length;
  const availableOptional = discoveredTools.filter((t) => !t.recommended && t.available).length;
  const accessibleDrives = (p.inventory?.drivesInspected ?? []).filter((d) => d.accessible).length || p.volumes.length;

  const setupChecklist = [
    {
      id: 'agent',
      title: 'Local Hostline agent & secret vault ready',
      detail: p.policy?.dpapiVaultSealed
        ? 'Sealed with Windows DPAPI on 127.0.0.1'
        : 'Listening locally on 127.0.0.1',
      done: Boolean(p.system),
      actionLabel: 'Security rules',
      onAction: () => p.onNavigate('security'),
    },
    {
      id: 'scan',
      title: 'Discover Windows developer tools & drives',
      detail: p.inventory?.lastSyncedAt
        ? `${discoveredTools.filter((t) => t.available).length} tools cataloged cleanly`
        : 'Run Scan & Sync to inspect compilers and runtimes',
      done: Boolean(p.inventory?.lastSyncedAt),
      actionLabel: p.inventory?.status === 'scanning' ? 'Scanning...' : 'Scan & Sync now',
      onAction: () => void p.onScanAndSync(),
    },
    {
      id: 'roots',
      title: 'Choose which folders AI apps may access',
      detail: p.roots
        ? `${p.roots.length} folder(s) currently allowlisted`
        : 'Review explicit allowlisted folders below',
      done: (p.roots?.length ?? 0) > 0,
      actionLabel: 'Scroll to folders',
      onAction: () => {
        document.getElementById('home-approvals-access')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
    },
    {
      id: 'clients',
      title: 'Connect & test ChatGPT, Claude, Codex, or Gemini',
      detail:
        connectedClients > 0
          ? `${connectedClients} client active · test & inspect anytime`
          : 'Download or copy config snippet in Connections',
      done: connectedClients > 0,
      actionLabel: 'Setup AI app',
      onAction: () => p.onNavigate('connections'),
    },
  ];
  const completedSteps = setupChecklist.filter((s) => s.done).length;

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
      <section data-gsap="hero" className="hl-card rounded-lg border border-line bg-canvas p-5">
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
              className="hl-btn-primary hl-btn-sm"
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
              className="hl-btn-secondary hl-btn-sm"
            >
              Connections
              <ChevronRight className="h-3.5 w-3.5 text-ink-subtle" />
            </button>
            <button
              type="button"
              onClick={() =>
                downloadJsonFile(
                  `hostline-diagnostic-${new Date().toISOString().slice(0, 10)}.json`,
                  buildSanitizedDiagnostics(p)
                )
              }
              className="hl-btn-secondary hl-btn-sm"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Export report</span>
            </button>
          </div>
        </div>

        <div data-gsap="stagger-group" className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div data-gsap="stagger-item" className="hl-card rounded-md border border-line bg-surface p-3.5">
            <p className="text-[11px] text-ink-subtle">Required tools</p>
            <p className="mt-1 font-display text-lg font-semibold text-ink tabular-nums">
              {requiredTools.length > 0 ? `${readyRequired} of ${requiredTools.length} ready` : 'Run Scan & Sync'}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              {availableOptional} additional tools found
            </p>
          </div>

          <div data-gsap="stagger-item" className="hl-card rounded-md border border-line bg-surface p-3.5">
            <p className="text-[11px] text-ink-subtle">AI app connections &amp; queue</p>
            <p className="mt-1 font-display text-lg font-semibold text-ink tabular-nums">
              {connectedClients} active · {p.clients.length} configured
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
              {pendingApprovals.length > 0
                ? `${pendingApprovals.length} approval waiting`
                : `${p.system?.activeRequests ?? 0}/${p.system?.maxConcurrentRequests ?? 24} running · ${p.system?.queuedRequests ?? 0} queued`}
            </p>
          </div>

          <div data-gsap="stagger-item" className="hl-card rounded-md border border-line bg-surface p-3.5">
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

          <div data-gsap="stagger-item" className="hl-card rounded-md border border-line bg-surface p-3.5">
            <p className="text-[11px] text-ink-subtle">Tunnel &amp; Network</p>
            <p className="mt-1 font-display text-lg font-semibold text-ink tabular-nums">
              {p.network?.tunnelEnabled ? 'HTTPS Tunnel Active' : 'Loopback Only'}
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-ink-muted">
              {p.network?.tunnelEnabled && p.network.tunnelEndpoint
                ? p.network.tunnelEndpoint
                : `${p.policy?.bindAddress ?? BRAND.loopbackHost}:${p.policy?.port ?? BRAND.defaultPort} · ${formatTimeAgo(p.inventory?.lastSyncedAt)}`}
            </p>
          </div>
        </div>

        {p.network?.tunnelEnabled &&
          p.system?.sleepTimeoutMinutes != null &&
          p.system.sleepTimeoutMinutes > 0 &&
          p.system.sleepTimeoutMinutes <= 30 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-surface p-3 text-xs">
              <span className="text-ink-muted">
                <strong className="text-ink">Sleep notice:</strong> Windows AC sleep is set to{' '}
                <span className="font-mono tabular-nums">{p.system.sleepTimeoutMinutes} min</span>. Longer sessions will pause if your PC sleeps.
              </span>
              <span className="font-mono text-[11px] text-ink-subtle">
                powercfg /change standby-timeout-ac 0
              </span>
            </div>
          )}
      </section>

      {/* Beginner Guided Quick Setup Checklist */}
      <section data-gsap="reveal" className="hl-card rounded-lg border border-line bg-canvas p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-sm font-semibold text-ink">Quick Setup Guide</h2>
              <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
                {completedSteps} of {setupChecklist.length} ready
              </span>
            </div>
            <p className="mt-0.5 text-xs text-ink-muted">
              Simple step-by-step setup to verify Hostline, share only safe folders, and connect your first AI app.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowChecklist((prev) => !prev)}
            className="hl-btn-secondary hl-btn-sm"
          >
            {showChecklist ? 'Hide guide' : 'Show guide'}
          </button>
        </div>

        {showChecklist && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {setupChecklist.map((step, idx) => (
              <div
                key={step.id}
                className="flex flex-col justify-between rounded-md border border-line bg-surface p-3.5 text-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-ink-subtle">0{idx + 1}.</span>
                    <span
                      className={`font-mono text-[11px] ${
                        step.done ? 'text-status-ok' : 'text-ink-subtle'
                      }`}
                    >
                      {step.done ? 'Done' : 'Next'}
                    </span>
                  </div>
                  <p className="mt-1.5 font-medium text-ink">{step.title}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{step.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={step.onAction}
                  className="hl-btn-secondary hl-btn-sm mt-3 w-full justify-between"
                >
                  <span>{step.actionLabel}</span>
                  <ChevronRight className="h-3.5 w-3.5 text-ink-subtle" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Combined Approvals & File Access / Write Authorization */}
      <section
        id="home-approvals-access"
        data-gsap="reveal"
        className={`hl-card rounded-lg border bg-canvas p-5 ${
          pendingApprovals.length > 0 ? 'border-line-strong' : 'border-line'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Lock
                className={`h-4 w-4 ${pendingApprovals.length > 0 ? 'text-status-warn' : 'text-ink-muted'}`}
                strokeWidth={1.75}
              />
              <h2 className="font-display text-sm font-semibold text-ink">
                Approvals &amp; File Access
              </h2>
              {pendingApprovals.length > 0 && (
                <span className="rounded bg-status-warn/15 px-2 py-0.5 font-mono text-[11px] font-medium text-status-warn tabular-nums">
                  {pendingApprovals.length} pending
                </span>
              )}
              {p.roots && (
                <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
                  · {p.roots.length} folder(s)
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Review pending AI app requests and manage folder read/write boundaries in one place. Approvals can also be accepted directly inside your AI app.
            </p>
          </div>
          {p.mode === 'preview' && p.onSimulateApproval && (
            <button
              type="button"
              onClick={p.onSimulateApproval}
              className="hl-btn-secondary hl-btn-sm shrink-0"
            >
              <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Simulate request</span>
            </button>
          )}
        </div>

        {/* Pending Approvals Subsection */}
        <div className="mt-4">
          {pendingApprovals.length > 0 ? (
            <div className="divide-y divide-line rounded-md border border-line-strong bg-surface">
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
                    <p className="mt-0.5 break-all font-mono text-[11px] text-ink-muted">
                      {req.targetSummary}
                    </p>
                    {req.reason && (
                      <p className="mt-0.5 text-[11px] text-ink-subtle">{req.reason}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void p.onDecideApproval(req.approvalId, 'deny')}
                      className="hl-btn-secondary hl-btn-sm"
                    >
                      Deny
                    </button>
                    <button
                      type="button"
                      onClick={() => void p.onDecideApproval(req.approvalId, 'approve')}
                      className="hl-btn-primary hl-btn-sm"
                    >
                      Approve once
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-md border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-muted">
              No pending approval requests right now. Writes, deletes, and executable runs wait for your confirmation.
            </div>
          )}
        </div>

        {/* File Access & Write Authorization Subsection */}
        <div className="mt-5 border-t border-line pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-ink">File Access &amp; Write Authorization</h3>
            <span className="text-[11px] text-ink-subtle">
              Only explicitly listed folders are reachable
            </span>
          </div>

          {p.roots ? (
            <div className="mt-3 space-y-4">
              <div className="divide-y divide-line rounded-md border border-line bg-surface">
                {p.roots.length === 0 ? (
                  <p className="px-4 py-4 text-xs text-ink-muted">
                    No folders are shared yet. Add a project folder below to authorize AI access.
                  </p>
                ) : (
                  p.roots.map((root) => (
                    <div
                      key={root.id}
                      className="flex flex-col gap-3 px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="break-all font-mono font-medium text-ink">{root.path}</p>
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          {root.label} ·{' '}
                          {root.access === 'read-write'
                            ? 'Read & Write authorized'
                            : 'Read-Only protection active'}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void p.onToggleRootAccess?.(root.id)}
                          className={`hl-btn-sm rounded border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                            root.access === 'read-write'
                              ? 'border-[#2563eb]/40 bg-[#2563eb]/10 text-[#2563eb] dark:text-[#60a5fa]'
                              : 'border-line bg-canvas text-ink-muted hover:text-ink'
                          }`}
                          title="Toggle between Read-Only and Read-Write"
                        >
                          {root.access === 'read-write' ? 'Read & Write' : 'Read-Only'}
                        </button>

                        {p.onToggleRootDelete && (
                          <button
                            type="button"
                            disabled={root.access !== 'read-write'}
                            onClick={() => void p.onToggleRootDelete?.(root.id)}
                            className="hl-btn-secondary hl-btn-sm font-mono disabled:opacity-45"
                            title={
                              root.access !== 'read-write'
                                ? 'Enable Read & Write first to configure delete access'
                                : 'Toggle file delete permission'
                            }
                          >
                            {root.allowDelete ? 'Delete: On' : 'Delete: Off'}
                          </button>
                        )}

                        {p.mode === 'preview' && p.onSimulateWriteCheck && (
                          <button
                            type="button"
                            onClick={() => p.onSimulateWriteCheck?.(root.id)}
                            className="hl-btn-secondary hl-btn-sm"
                          >
                            Test Write
                          </button>
                        )}

                        {(p.mode === 'live' || PREVIEW_FILES[root.path]) && (
                          <button
                            type="button"
                            onClick={() => void handleBrowseFolder(root.path)}
                            className="hl-btn-secondary hl-btn-sm"
                          >
                            Browse
                          </button>
                        )}

                        {p.onRemoveRoot && (
                          <button
                            type="button"
                            onClick={() => void p.onRemoveRoot?.(root.id)}
                            aria-label={`Remove ${root.path}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded border border-line bg-canvas text-ink-muted transition-colors hover:border-line-strong hover:text-status-err"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-3 rounded-md border border-line bg-surface p-3.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={pickingFolder}
                      onClick={() => void handlePickFolder()}
                      className="hl-btn-primary hl-btn-sm"
                    >
                      <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>{pickingFolder ? 'Opening folder picker...' : 'Choose folder...'}</span>
                    </button>
                    <select
                      value={newAccess}
                      aria-label="Default access level for newly added folder or drive"
                      onChange={(e) => {
                        const next = e.target.value as 'read-only' | 'read-write';
                        setNewAccess(next);
                        if (next === 'read-only') setNewAllowDelete(false);
                      }}
                      className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
                    >
                      <option value="read-only">Read-Only (Safe)</option>
                      <option value="read-write">Read &amp; Write</option>
                    </select>
                  </div>
                  {newAccess === 'read-write' && (
                    <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-ink-muted">
                      <input
                        type="checkbox"
                        checked={newAllowDelete}
                        onChange={(e) => setNewAllowDelete(e.target.checked)}
                      />
                      <span>Allow delete (with confirmation)</span>
                    </label>
                  )}
                </div>

                {/* Preview sandbox folder chooser (since browsers cannot open OS dialogs without local agent) */}
                {showPreviewFolderPicker && (p.mode === 'preview' || !p.onPickFolder) && (
                  <div className="rounded-md border border-line bg-canvas p-3 text-xs">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="font-medium text-ink">
                        Sample folders {p.mode === 'preview' ? '(in live mode this opens your Windows folder dialog)' : ''}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowPreviewFolderPicker(false)}
                        className="text-ink-subtle hover:text-ink"
                        aria-label="Close folder chooser"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {Object.keys(PREVIEW_FILES).map((folderPath) => {
                        const already = isRootAlreadyAdded(folderPath);
                        const folderName = folderPath.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || folderPath;
                        return (
                          <button
                            key={folderPath}
                            type="button"
                            disabled={already}
                            onClick={() => {
                              void p.onAddRoot?.(folderPath, folderName, newAccess, newAccess === 'read-write' ? newAllowDelete : false);
                              setShowPreviewFolderPicker(false);
                            }}
                            className="flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-2 text-left transition-colors hover:border-line-strong hover:bg-surface-subtle disabled:cursor-default disabled:opacity-55"
                          >
                            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.75} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium text-ink">{folderName}</p>
                              <p className="truncate font-mono text-[10px] text-ink-subtle">{folderPath}</p>
                            </div>
                            {already && <Check className="h-3.5 w-3.5 shrink-0 text-status-ok" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* One-click entire drive / disc selector */}
                {availableDrives.length > 0 && (
                  <div className="border-t border-line pt-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-ink-subtle">
                        Or grant access to an entire drive
                      </span>
                      <span className="text-[11px] text-ink-subtle">
                        System drive C:\ stays protected — pick folders inside C:\ instead
                      </span>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {availableDrives.map((vol) => {
                        const rawDrive = vol.driveLetter.replace(/[\\/]+$/, '');
                        const drivePath = /^[a-zA-Z]:$/.test(rawDrive) ? `${rawDrive}\\` : vol.driveLetter;
                        const isSystemDrive = rawDrive.toLowerCase() === 'c:';
                        const alreadyAdded = isRootAlreadyAdded(drivePath);
                        const disabled = isSystemDrive || alreadyAdded;
                        return (
                          <button
                            key={vol.driveLetter}
                            type="button"
                            disabled={disabled}
                            onClick={() => void handleAddDrive(vol.driveLetter, vol.label)}
                            className={`flex items-center gap-2.5 rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                              alreadyAdded
                                ? 'border-line bg-canvas text-ink-muted'
                                : isSystemDrive
                                  ? 'cursor-not-allowed border-line bg-canvas/60 text-ink-subtle opacity-70'
                                  : 'border-line bg-canvas text-ink hover:border-line-strong hover:bg-surface-subtle'
                            }`}
                          >
                            <HardDrive className="h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.75} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-mono font-medium">
                                {drivePath}{' '}
                                <span className="font-sans font-normal text-ink-subtle">
                                  {vol.label}
                                </span>
                              </p>
                              <p className="truncate font-mono text-[10px] text-ink-subtle tabular-nums">
                                {isSystemDrive
                                  ? 'OS drive · pick folder'
                                  : alreadyAdded
                                    ? 'Already shared'
                                    : vol.totalBytes > 0
                                      ? `${formatBytes(vol.freeBytes)} free`
                                      : 'Click to allow'}
                              </p>
                            </div>
                            {alreadyAdded ? (
                              <Check className="h-3.5 w-3.5 shrink-0 text-status-ok" />
                            ) : !isSystemDrive ? (
                              <Plus className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {selectedFolder && (
                <div className="rounded-md border border-line bg-surface p-3.5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className="font-mono text-[11px] text-ink-subtle">
                      Folder entries: <span className="text-ink">{selectedFolder}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedFolder(null)}
                      className="text-ink-subtle hover:text-ink"
                      aria-label="Close folder preview"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {browseLoading && browsedEntries.length === 0 ? (
                    <p className="text-xs text-ink-muted">Loading folder entries...</p>
                  ) : browsedEntries.length === 0 ? (
                    <p className="text-xs text-ink-muted">No visible files at this level.</p>
                  ) : (
                    <div className="divide-y divide-line text-xs">
                      {browsedEntries.map((ent) => (
                        <div key={ent.path} className="flex items-center justify-between gap-3 py-1.5">
                          <span className="truncate font-mono text-ink">
                            {ent.kind === 'directory' ? `[DIR] ${ent.name}` : ent.name}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-ink-subtle tabular-nums">
                            {ent.kind === 'file' ? formatBytes(ent.sizeBytes) : 'folder'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {browseCursor && (
                    <button
                      type="button"
                      disabled={browseLoading}
                      onClick={() => void handleBrowseFolder(selectedFolder, browseCursor)}
                      className="hl-btn-secondary hl-btn-sm mt-2"
                    >
                      {browseLoading ? 'Loading...' : 'Load more entries'}
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="mt-3 rounded-md border border-line bg-surface p-3.5 text-xs text-ink-muted">
              Active file-access boundaries are stored inside{' '}
              <code className="font-mono text-ink">{p.installation?.configFile ?? 'config/agent.json'}</code> under{' '}
              <code className="font-mono text-ink">allowedRoots</code>.
            </div>
          )}
        </div>
      </section>

      {/* Active Tunnels & Working Apps */}
      <section data-gsap="reveal" className="hl-card rounded-lg border border-line bg-canvas p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
              <h2 className="font-display text-sm font-semibold text-ink">
                Active Tunnels &amp; Working Apps
              </h2>
              <span
                className={`font-mono text-[11px] ${
                  p.network?.tunnelEnabled ? 'text-status-ok' : 'text-ink-subtle'
                }`}
              >
                · {p.network?.tunnelEnabled ? 'HTTPS tunnel active' : 'Loopback only'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-ink-muted">
              Apps currently connected through your active tunnel or local loopback bridge.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tunnelMcpEndpoint && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(tunnelMcpEndpoint);
                    setCopiedTunnel(true);
                    window.setTimeout(() => setCopiedTunnel(false), 1600);
                  } catch {
                    setCopiedTunnel(false);
                  }
                }}
                className="hl-btn-secondary hl-btn-sm"
              >
                {copiedTunnel ? <Check className="h-3.5 w-3.5 text-status-ok" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedTunnel ? 'Copied URL' : 'Copy Tunnel URL'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => p.onNavigate('security')}
              className="hl-btn-secondary hl-btn-sm"
            >
              {p.network?.tunnelEnabled ? 'Manage tunnel' : 'Start tunnel'}
            </button>
          </div>
        </div>

        <div className="mt-4 rounded-md border border-line bg-surface p-3.5 text-xs">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-medium text-ink">
              {p.network?.tunnelEnabled ? 'HTTPS Endpoint (/mcp)' : 'Local Endpoint (127.0.0.1)'}
            </span>
            <span className="break-all font-mono text-[11px] text-ink-muted">
              {tunnelMcpEndpoint ?? `${p.policy?.bindAddress ?? BRAND.loopbackHost}:${p.policy?.port ?? BRAND.defaultPort}/mcp`}
            </span>
          </div>
        </div>

        {p.clients.length === 0 ? (
          <p className="mt-3 text-xs text-ink-muted">
            No AI apps configured yet. Open Connections to link ChatGPT, Claude, Codex, or Gemini.
          </p>
        ) : (
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {p.clients.map((client) => {
              const active = client.status === 'connected';
              return (
                <button
                  key={client.clientId}
                  type="button"
                  onClick={() => p.onNavigate('connections')}
                  className="flex items-center gap-3 rounded-md border border-line bg-surface p-3 text-left transition-colors hover:border-line-strong hover:bg-surface-subtle"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-canvas">
                    <ServiceIcon name={client.iconSlug} size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-ink">{client.displayName}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px]">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          active
                            ? 'bg-status-ok'
                            : client.status === 'paused'
                              ? 'bg-status-warn'
                              : 'bg-ink-subtle'
                        }`}
                      />
                      <span className={active ? 'text-status-ok' : 'text-ink-subtle'}>
                        {client.status}
                      </span>
                      <span className="text-ink-subtle">· {client.totalCalls} calls</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Permanent Controller & Recent Activity Grid */}
      <div data-gsap="stagger-group" className="grid gap-6 lg:grid-cols-2">
        <section data-gsap="stagger-item" className="hl-card rounded-lg border border-line bg-canvas p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-ink">Desktop Controller &amp; Location</h2>
            {p.onOpenLocation && (
              <button
                type="button"
                onClick={() => void p.onOpenLocation?.('hostline-data')}
                className="hl-btn-secondary hl-btn-sm"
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
                    data-cursor="copy"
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

        <section data-gsap="stagger-item" className="hl-card rounded-lg border border-line bg-canvas p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-ink">Recent AI App Requests</h2>
            <button
              type="button"
              onClick={() => p.onNavigate('activity')}
              className="hl-link-glide text-xs font-medium text-ink-muted hover:text-ink"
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
      healthStatus: d.accessible ? ('Unknown' as const) : ('Warning' as const),
      bitLockerEnabled: null,
      readSpeedMBps: null,
      writeSpeedMBps: null,
      allowlistedRootCount: 0,
    }));
  }, [p.inventory?.drivesInspected, p.volumes]);

  const filteredProcesses = (p.processes ?? []).filter(
    (proc) =>
      !procFilter.trim() ||
      proc.name.toLowerCase().includes(procFilter.toLowerCase()) ||
      String(proc.pid).includes(procFilter.trim())
  );

  return (
    <div className="space-y-6">
      {/* OS & Hardware */}
      <section data-gsap="hero" className="hl-card rounded-lg border border-line bg-canvas p-5">
        <h1 className="font-display text-lg font-semibold text-ink">My Computer</h1>
        <p className="mt-1 text-xs text-ink-muted">
          Operating system hardware, local drives, and folders accessible to AI apps.
        </p>

        {p.system ? (
          <div data-gsap="stagger-group" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div data-gsap="stagger-item" className="hl-card rounded-md border border-line bg-surface p-3.5 text-xs">
              <p className="text-ink-subtle">Operating system</p>
              <p className="mt-1 font-medium text-ink">{p.system.osName}</p>
              <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                Build {p.system.osBuild} ({p.system.architecture})
              </p>
            </div>
            <div data-gsap="stagger-item" className="hl-card rounded-md border border-line bg-surface p-3.5 text-xs">
              <p className="text-ink-subtle">Processor</p>
              <p className="mt-1 truncate font-medium text-ink">{p.system.cpuModel}</p>
              <p className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                {p.system.cpuCoresLogical} threads ·{' '}
                {p.system.cpuUsagePercent === null || p.system.cpuUsagePercent === undefined
                  ? 'Load unavailable'
                  : `${p.system.cpuUsagePercent}% load`}
              </p>
            </div>
            <div data-gsap="stagger-item" className="hl-card rounded-md border border-line bg-surface p-3.5 text-xs">
              <p className="text-ink-subtle">Memory</p>
              <p className="mt-1 font-medium text-ink tabular-nums">
                {formatBytes(p.system.memoryUsedBytes)} / {formatBytes(p.system.memoryTotalBytes)} ({memPct}%)
              </p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-canvas">
                <div className="h-full bg-ink" style={{ width: `${memPct}%` }} />
              </div>
            </div>
            <div data-gsap="stagger-item" className="hl-card rounded-md border border-line bg-surface p-3.5 text-xs">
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
      <section data-gsap="reveal" className="hl-card rounded-lg border border-line bg-canvas p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
            <h2 className="font-display text-sm font-semibold text-ink">Drives &amp; Storage</h2>
          </div>
          <span className="text-[11px] text-ink-subtle">
            Metadata &amp; free space only — personal files are never indexed automatically
          </span>
        </div>

        <div data-gsap="stagger-group" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {drivesToRender.length === 0 ? (
            <p className="text-xs text-ink-muted">Run Scan &amp; Sync to refresh local drives.</p>
          ) : (
            drivesToRender.map((vol) => {
              const pct = vol.totalBytes > 0 ? Math.round((vol.usedBytes / vol.totalBytes) * 100) : 0;
              return (
                <div key={vol.driveLetter} data-gsap="stagger-item" className="hl-card rounded-md border border-line bg-surface p-3.5 text-xs">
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

      {/* Quick link to combined Approvals & File Access on Home */}
      <section data-gsap="reveal" className="hl-card flex flex-col gap-3 rounded-lg border border-line bg-canvas p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h2 className="font-display text-sm font-semibold text-ink">
            File Access &amp; Approvals
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            {p.roots ? `${p.roots.length} folder(s) currently allowlisted. ` : ''}
            Manage shared folders, read/write rules, and pending approvals right from Home.
          </p>
        </div>
        <button
          type="button"
          onClick={() => p.onNavigate('home')}
          className="hl-btn-secondary hl-btn-sm shrink-0"
        >
          <span>Manage on Home</span>
          <ChevronRight className="h-3.5 w-3.5 text-ink-subtle" />
        </button>
      </section>

      {/* Running Applications (when present in preview) */}
      {p.processes && p.processes.length > 0 && (
        <section data-gsap="reveal" className="hl-card rounded-lg border border-line bg-canvas p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">
                {p.mode === 'live' ? 'Hostline-Managed Processes' : 'Sample Processes'}
              </h2>
              <p className="text-xs text-ink-muted">
                {p.mode === 'live'
                  ? 'Child processes launched directly by Hostline (such as an active tunnel or approved command). This is not a full Windows Task Manager list.'
                  : 'Simulated process entries showing how Hostline separates managed child sessions from unrelated desktop apps.'}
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
                  <tr key={proc.pid} className="transition-colors hover:bg-surface/60">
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
                          className="hl-btn-secondary hl-btn-sm"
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
        : t.readinessState === 'missing-dependency'
          ? 'Missing Dependency'
          : !t.compatible
            ? 'Version Too Old'
            : 'Ready';

    const stateTone = !t.available
      ? 'text-ink-subtle'
      : !t.usableByCurrentUser || t.readinessState === 'missing-dependency' || !t.compatible
        ? 'text-status-warn'
        : 'text-status-ok';

    return (
      <tr key={t.id} className="hover:bg-surface/60">
        <td className="px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-ink">{t.displayName}</span>
            {t.recommended && (
              <span className="font-mono text-[10px] text-ink-subtle">· Required</span>
            )}
            {t.custom && (
              <span className="font-mono text-[10px] text-ink-subtle">· Custom</span>
            )}
          </div>
          {t.missingDependencies && t.missingDependencies.length > 0 && (
            <p className="mt-0.5 text-[11px] text-status-warn">
              Missing dependency: {t.missingDependencies.join(', ')}
            </p>
          )}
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
      <section data-gsap="hero" className="hl-card rounded-lg border border-line bg-canvas p-5">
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
            className="hl-btn-primary hl-btn-sm"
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
        <section className="hl-card rounded-lg border border-line bg-canvas p-4 text-xs">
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
              className="hl-btn-secondary hl-btn-sm"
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
      <section data-gsap="reveal" className="hl-card overflow-hidden rounded-lg border border-line bg-canvas">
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
      <section data-gsap="reveal" className="hl-card overflow-hidden rounded-lg border border-line bg-canvas">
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
      <details className="hl-card rounded-lg border border-line bg-canvas">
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
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchText, setSearchText] = useState<string>('');

  const q = searchText.trim().toLowerCase();
  const visibleCalls = p.toolCalls.filter((c) => {
    if (filterClient !== 'all' && c.clientId !== filterClient) return false;
    if (filterStatus !== 'all' && c.status !== filterStatus) return false;
    if (!q) return true;
    return (
      c.clientName.toLowerCase().includes(q) ||
      c.toolName.toLowerCase().includes(q) ||
      c.argumentsSummary.toLowerCase().includes(q) ||
      c.requestId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <section data-gsap="hero" className="hl-card rounded-lg border border-line bg-canvas p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-lg font-semibold text-ink">Activity</h1>
            <p className="mt-1 text-xs text-ink-muted">
              Plain-English record of AI app actions, approval decisions, and multi-client concurrency queue (up to{' '}
              <span className="font-mono tabular-nums">{p.system?.maxConcurrentRequests ?? 24}</span> parallel).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {p.mode === 'preview' && p.onSimulateConcurrencyBurst && (
              <button
                type="button"
                onClick={p.onSimulateConcurrencyBurst}
                className="hl-btn-primary hl-btn-sm"
              >
                <Activity className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Simulate 12-client burst</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                downloadJsonFile(
                  `hostline-activity-${new Date().toISOString().slice(0, 10)}.json`,
                  { exportedAt: new Date().toISOString(), count: visibleCalls.length, calls: visibleCalls }
                )
              }
              className="hl-btn-secondary hl-btn-sm"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Export activity (.json)</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-ink-subtle" />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search client, tool, or arguments..."
              aria-label="Search activity"
              className="w-full rounded-md border border-line bg-surface py-1.5 pr-3 pl-8 text-xs text-ink"
            />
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
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            aria-label="Filter by status"
            className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink"
          >
            <option value="all">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="awaiting_approval">Awaiting Approval</option>
            <option value="running">Running</option>
            <option value="queued">Queued</option>
            <option value="denied">Denied</option>
            <option value="error">Error</option>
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
                        className="hl-btn-secondary hl-btn-sm"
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
const BLOCKED_SHELL_EXECUTABLES = new Set([
  'cmd',
  'cmd.exe',
  'powershell',
  'powershell.exe',
  'pwsh',
  'pwsh.exe',
  'bash',
  'bash.exe',
  'sh',
  'wscript',
  'wscript.exe',
  'cscript',
  'cscript.exe',
  'mshta',
  'mshta.exe',
  'rundll32',
  'rundll32.exe',
  'regsvr32',
  'regsvr32.exe',
]);

function evaluateCommandPolicy(rawInput: string, allowlist: string[]): {
  verdict: 'allowed' | 'blocked_shell' | 'not_allowlisted' | 'empty';
  binary: string;
  reason: string;
} {
  const parts = rawInput.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return { verdict: 'empty', binary: '', reason: 'Enter a command above to test policy enforcement.' };
  }
  const binary = parts[0].replace(/^["']|["']$/g, '');
  const baseName = binary.split(/[/\\]/).pop()?.toLowerCase() ?? binary.toLowerCase();

  if (BLOCKED_SHELL_EXECUTABLES.has(baseName) || BLOCKED_SHELL_EXECUTABLES.has(`${baseName}.exe`)) {
    return {
      verdict: 'blocked_shell',
      binary,
      reason: `COMMAND_POLICY_BLOCKED: Shell interpreter "${baseName}" cannot be spawned by AI clients to prevent command chaining.`,
    };
  }

  const normalizedAllow = allowlist.map((a) => a.toLowerCase());
  const matched =
    normalizedAllow.length > 0 &&
    normalizedAllow.some((entry) => entry === binary.toLowerCase() || entry.endsWith(`\\${baseName}`) || entry.endsWith(`/${baseName}`));

  if (!matched) {
    return {
      verdict: 'not_allowlisted',
      binary,
      reason:
        allowlist.length === 0
          ? `EXECUTABLE_NOT_ALLOWLISTED: Strict default has 0 allowed executables. Pass --allow-exec or add "${binary}" to agent.json.`
          : `EXECUTABLE_NOT_ALLOWLISTED: "${binary}" is not in your ${allowlist.length} explicitly allowlisted executable(s).`,
    };
  }

  return {
    verdict: 'allowed',
    binary,
    reason: `ALLOWLISTED WITH APPROVAL: "${binary}" matches your allowlist and will prompt the Approval Queue with literal args before running.`,
  };
}

function SecurityView(p: UnifiedDashboardDataProps) {
  const pol = p.policy;
  const net = p.network;
  const allowlist = pol?.allowedExecutables ?? [];
  const [dryRunCommand, setDryRunCommand] = useState('node -v');
  const [newExecInput, setNewExecInput] = useState('');
  const [execError, setExecError] = useState<string | null>(null);
  const [tunnelProviderChoice, setTunnelProviderChoice] = useState<'cloudflared-quick' | 'custom-https'>(
    net?.tunnelProvider === 'custom-https' ? 'custom-https' : 'cloudflared-quick'
  );
  const [customTunnelInput, setCustomTunnelInput] = useState(net?.customTunnelUrl ?? '');
  const [copiedTunnelUrl, setCopiedTunnelUrl] = useState(false);

  const policyCheck = evaluateCommandPolicy(dryRunCommand, allowlist);
  const fullMcpTunnelUrl =
    net?.tunnelEnabled && net.tunnelEndpoint ? `${net.tunnelEndpoint.replace(/\/+$/, '')}/mcp` : null;

  const handleAddExecutable = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newExecInput.trim();
    if (!raw || !p.onUpdatePolicy) return;
    const base = raw.split(/[/\\]/).pop()?.toLowerCase() ?? raw.toLowerCase();
    if (BLOCKED_SHELL_EXECUTABLES.has(base) || BLOCKED_SHELL_EXECUTABLES.has(`${base}.exe`)) {
      setExecError(`Blocked: "${base}" is a shell/script interpreter and cannot be allowlisted.`);
      return;
    }
    setExecError(null);
    const nextList = Array.from(new Set([...allowlist, raw]));
    const result = await p.onUpdatePolicy({ allowedExecutables: nextList });
    if (result !== false) {
      setNewExecInput('');
    }
  };

  return (
    <div className="space-y-6">
      <section data-gsap="hero" className="hl-card rounded-lg border border-line bg-canvas p-5">
        <h1 className="font-display text-lg font-semibold text-ink">Security &amp; HTTPS Tunnel</h1>
        <p className="mt-1 text-xs text-ink-muted">
          Hostline binds strictly to Windows loopback, seals keys inside DPAPI, gates writes/deletes/commands for your approval, and isolates optional HTTPS tunnels solely to authenticated <code className="font-mono">/mcp</code>.
        </p>

        <div data-gsap="stagger-group" className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div data-gsap="stagger-item" className="hl-card rounded-md border border-line bg-surface p-4 text-xs">
            <p className="text-ink-subtle">Local-Only Network</p>
            <p className="mt-1 font-mono font-semibold text-ink">
              {pol ? `${pol.bindAddress}:${pol.port}` : `${BRAND.loopbackHost}:${BRAND.defaultPort}`}
            </p>
            <p className="mt-1 text-ink-muted">
              Optional HTTPS tunnel is{' '}
              <strong className="text-ink">{net?.tunnelEnabled ? 'connected (/mcp only)' : 'disabled by default'}</strong>. Admin <code className="font-mono">/api/v1/*</code> never accepts remote tunnel headers.
            </p>
          </div>

          <div data-gsap="stagger-item" className="hl-card rounded-md border border-line bg-surface p-4 text-xs">
            <p className="text-ink-subtle">Secret Vault Protection</p>
            <p className="mt-1 font-semibold text-ink">
              {pol?.dpapiVaultSealed ? 'Windows DPAPI (CurrentUser)' : 'POSIX 0600 file'}
            </p>
            <p className="mt-1 text-ink-muted">
              Tokens stay sealed inside <code className="font-mono">vault.dpapi.json</code>. Plaintext export is{' '}
              <strong className="text-ink">{pol?.plaintextCredentialsExported ? 'ON (opt-in)' : 'OFF'}</strong>.
            </p>
          </div>

          <div data-gsap="stagger-item" className="hl-card rounded-md border border-line bg-surface p-4 text-xs">
            <p className="text-ink-subtle">Allowed Programs</p>
            <p className="mt-1 font-semibold text-ink tabular-nums">
              {allowlist.length > 0 ? `${allowlist.length} explicit executables` : 'Strict default (0 allowed)'}
            </p>
            <p className="mt-1 text-ink-muted">
              Shell interpreters are permanently blocked from <code className="font-mono">term.exec</code>; allowed binaries spawn directly with <code className="font-mono">shell: false</code>.
            </p>
          </div>
        </div>
      </section>

      {/* Opt-In HTTPS Tunnel for Web AI Chats */}
      <section data-gsap="reveal" className="hl-card rounded-lg border border-line bg-canvas p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
              <h2 className="font-display text-sm font-semibold text-ink">HTTPS Tunnel Bridge</h2>
              <span
                className={`font-mono text-[11px] ${
                  net?.tunnelStatus === 'connected'
                    ? 'text-status-ok'
                    : net?.tunnelStatus === 'failed'
                      ? 'text-status-err'
                      : net?.tunnelStatus === 'starting' || net?.tunnelStatus === 'stopping'
                        ? 'text-status-warn'
                        : 'text-ink-subtle'
                }`}
              >
                ·{' '}
                {net?.tunnelStatus === 'connected'
                  ? 'Connected (HTTPS verified)'
                  : net?.tunnelStatus === 'starting'
                    ? 'Starting...'
                    : net?.tunnelStatus === 'stopping'
                      ? 'Stopping...'
                      : net?.tunnelStatus === 'failed'
                        ? 'Failed'
                        : net?.tunnelStatus === 'stopped'
                          ? 'Stopped (Loopback only)'
                          : 'Disabled (Loopback only)'}
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-xs text-ink-muted">
              Expose only the Bearer-authenticated <code className="font-mono">/mcp</code> endpoint over encrypted HTTPS so remote AI apps can reach your PC safely. Dashboard administration stays strictly local.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-4 rounded-md border border-line bg-surface p-4 text-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="sm:w-56">
              <label className="block text-[11px] font-medium text-ink-subtle">Tunnel provider</label>
              <select
                value={tunnelProviderChoice}
                onChange={(e) => setTunnelProviderChoice(e.target.value as 'cloudflared-quick' | 'custom-https')}
                className="mt-1 w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                <option value="cloudflared-quick">Cloudflare Quick Tunnel (Free)</option>
                <option value="custom-https">Custom HTTPS Reverse Proxy</option>
              </select>
            </div>

            {tunnelProviderChoice === 'custom-https' && (
              <div className="flex-1">
                <label className="block text-[11px] font-medium text-ink-subtle">Custom HTTPS Origin</label>
                <input
                  type="url"
                  value={customTunnelInput}
                  onChange={(e) => setCustomTunnelInput(e.target.value)}
                  placeholder="https://mcp.yourdomain.com"
                  className="mt-1 w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink"
                />
              </div>
            )}

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {p.onStartTunnel && (
                <button
                  type="button"
                  onClick={() =>
                    void p.onStartTunnel?.({
                      provider: tunnelProviderChoice,
                      customTunnelUrl: tunnelProviderChoice === 'custom-https' ? customTunnelInput : null,
                    })
                  }
                  className="hl-btn-primary hl-btn-sm"
                >
                  {net?.tunnelEnabled ? 'Restart Tunnel' : 'Start HTTPS Tunnel'}
                </button>
              )}
              {net?.tunnelEnabled && p.onStopTunnel && (
                <button
                  type="button"
                  onClick={() => void p.onStopTunnel?.()}
                  className="hl-btn-secondary hl-btn-sm"
                >
                  Stop Tunnel
                </button>
              )}
            </div>
          </div>

          {fullMcpTunnelUrl && (
            <div className="flex flex-col gap-2 rounded-md border border-line bg-canvas p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-status-ok">Active HTTPS MCP Endpoint</p>
                <p className="mt-0.5 break-all font-mono text-xs text-ink">{fullMcpTunnelUrl}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(fullMcpTunnelUrl);
                    setCopiedTunnelUrl(true);
                    window.setTimeout(() => setCopiedTunnelUrl(false), 1600);
                  } catch {
                    setCopiedTunnelUrl(false);
                  }
                }}
                className="hl-btn-secondary hl-btn-sm shrink-0"
              >
                {copiedTunnelUrl ? <Check className="h-3.5 w-3.5 text-status-ok" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedTunnelUrl ? 'Copied' : 'Copy MCP URL'}</span>
              </button>
            </div>
          )}

          {p.mode === 'live' && net?.tunnelBinaryAvailable === false && tunnelProviderChoice === 'cloudflared-quick' && (
            <p className="text-[11px] text-status-warn">
              <code className="font-mono">cloudflared</code> was not found in PATH or Program Files. Install quickly via{' '}
              <code className="font-mono">winget install Cloudflare.cloudflared</code>, or select Custom HTTPS Reverse Proxy.
            </p>
          )}
          {net?.tunnelLastError && (
            <p className="text-[11px] text-status-err">{net.tunnelLastError}</p>
          )}
        </div>
      </section>

      {/* All 5 Approval & Confirmation Rules */}
      <section data-gsap="reveal" className="hl-card rounded-lg border border-line bg-canvas p-5">
        <h2 className="font-display text-sm font-semibold text-ink">Approval &amp; Confirmation Rules</h2>
        <div className="mt-3 divide-y divide-line rounded-md border border-line bg-surface px-4 text-xs">
          {[
            {
              key: 'confirmOnWrite' as const,
              label: 'Confirm before writing or renaming files inside Read & Write folders',
              val: pol?.confirmOnWrite ?? true,
            },
            {
              key: 'confirmOnDelete' as const,
              label: 'Confirm before deleting files or moving to Recycle Bin',
              val: pol?.confirmOnDelete ?? true,
            },
            {
              key: 'confirmOnExec' as const,
              label: 'Confirm before running any allowlisted CLI executable',
              val: pol?.confirmOnExec ?? true,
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
              {p.onUpdatePolicy ? (
                <button
                  type="button"
                  onClick={() => void p.onUpdatePolicy?.({ [rule.key]: !rule.val })}
                  className={`hl-btn-sm rounded border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                    rule.val
                      ? 'border-line bg-canvas text-status-ok hover:border-line-strong'
                      : 'border-line bg-surface-subtle text-status-warn hover:border-line-strong'
                  }`}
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

        {/* Interactive Command Policy Dry-Run Checker */}
        <div className="mt-5 border-t border-line pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-ink">Command Safety Dry-Run Checker</h3>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Test whether a binary or command string is permitted under Hostline&apos;s current allowlist without running anything.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['node -v', 'git status', 'powershell -Command whoami', 'cmd /c dir'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setDryRunCommand(sample)}
                  className="rounded border border-line bg-surface px-2 py-1 font-mono text-[10px] text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={dryRunCommand}
            onChange={(e) => setDryRunCommand(e.target.value)}
            placeholder="Type a command like: node -v or powershell -Command dir"
            className="mt-2.5 w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs text-ink"
          />

          <div
            className={`mt-2.5 rounded-md border p-3 text-xs ${
              policyCheck.verdict === 'allowed'
                ? 'border-line bg-surface text-status-ok'
                : policyCheck.verdict === 'empty'
                  ? 'border-line bg-surface text-ink-muted'
                  : 'border-line bg-surface text-status-err'
            }`}
          >
            <p className="font-mono text-[11px] font-medium">{policyCheck.reason}</p>
          </div>
        </div>

        {/* Interactive Allowed Executables Manager */}
        <div className="mt-5 border-t border-line pt-5">
          <h3 className="text-xs font-semibold text-ink">Configured Executable Allowlist</h3>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Add specific compilers or CLI tools (e.g. <code className="font-mono">node</code>, <code className="font-mono">git</code>, <code className="font-mono">python</code>). Shell interpreters are blocked automatically.
          </p>

          {p.onUpdatePolicy && (
            <form onSubmit={handleAddExecutable} className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={newExecInput}
                onChange={(e) => {
                  setNewExecInput(e.target.value);
                  setExecError(null);
                }}
                placeholder="C:\Program Files\nodejs\node.exe or git"
                className="flex-1 rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs text-ink"
              />
              <button
                type="submit"
                disabled={!newExecInput.trim()}
                className="hl-btn-primary hl-btn-sm shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Add executable
              </button>
            </form>
          )}
          {execError && <p className="mt-1.5 text-[11px] text-status-err">{execError}</p>}

          <div className="mt-3 divide-y divide-line rounded-md border border-line bg-surface">
            {allowlist.length === 0 ? (
              <p className="px-3.5 py-3 text-xs text-ink-muted">
                No executables allowlisted — CLI execution is strictly disabled until you allow a tool.
              </p>
            ) : (
              allowlist.map((exe) => (
                <div key={exe} className="flex items-center justify-between gap-2 px-3.5 py-2 font-mono text-[11px] text-ink">
                  <span className="break-all">{exe}</span>
                  {p.onUpdatePolicy && (
                    <button
                      type="button"
                      onClick={() =>
                        void p.onUpdatePolicy?.({
                          allowedExecutables: allowlist.filter((item) => item !== exe),
                        })
                      }
                      aria-label={`Remove ${exe}`}
                      className="shrink-0 text-ink-subtle hover:text-status-err"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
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
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    setDraftConfig(p.configJson ?? '');
  }, [p.configJson]);

  return (
    <div className="space-y-6">
      <section data-gsap="hero" className="hl-card rounded-lg border border-line bg-canvas p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-semibold text-ink">Settings &amp; Installation</h1>
            <p className="mt-1 text-xs text-ink-muted">
              Adaptive installation paths, safe 12-step updates, and uninstallation behavior.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadJsonFile(
                `hostline-diagnostics-${new Date().toISOString().slice(0, 10)}.json`,
                buildSanitizedDiagnostics(p)
              )
            }
            className="hl-btn-secondary hl-btn-sm"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Download diagnostic bundle</span>
          </button>
        </div>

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

      <div data-gsap="stagger-group" className="grid gap-6 lg:grid-cols-2">
        <section data-gsap="stagger-item" className="hl-card rounded-lg border border-line bg-canvas p-5 text-xs">
          <h2 className="font-display text-sm font-semibold text-ink">Updates &amp; Automatic Rollback</h2>
          <p className="mt-1.5 leading-relaxed text-ink-muted">
            Updates run safely from your <strong className="text-ink">Hostline Desktop Controller</strong> (option 6). Every release verifies the GitHub tag and SHA-256 checksum before extracting, runs frozen-lockfile installs and MCP tests, and automatically restores your previous working installation if anything fails—never touching your config, DPAPI vault, or logs.
          </p>
        </section>

        <section data-gsap="stagger-item" className="hl-card rounded-lg border border-line bg-canvas p-5 text-xs">
          <h2 className="font-display text-sm font-semibold text-ink">Safe Uninstallation</h2>
          <p className="mt-1.5 leading-relaxed text-ink-muted">
            Uninstalling from the Desktop Controller (option 9) or <code className="font-mono">hostline-uninstall.bat</code>{' '}
            removes application files and the Desktop shortcut while <strong className="text-ink">preserving</strong> your configuration, DPAPI vault, logs, and backups by default. Saved user data is only removed after a second explicit confirmation.
          </p>
          <Link
            to="/download"
            className="hl-link-glide mt-3 inline-flex font-medium text-ink"
          >
            Download installer &amp; uninstaller scripts →
          </Link>
        </section>
      </div>

      {p.onSaveConfigJson && (
        <section data-gsap="reveal" className="hl-card rounded-lg border border-line bg-canvas p-5">
          <h2 className="font-display text-sm font-semibold text-ink">
            Agent Configuration ({p.mode === 'live' ? 'Live agent.json' : 'Preview JSON'})
          </h2>
          <textarea
            value={draftConfig}
            onChange={(e) => setDraftConfig(e.target.value)}
            rows={10}
            className="hl-scroll mt-3 w-full rounded-md border border-line bg-surface p-3 font-mono text-[11px] text-ink focus:border-accent focus:outline-none"
          />
          {saveErr && <p className="mt-1.5 text-xs text-status-err">{saveErr}</p>}
          <button
            type="button"
            disabled={savingConfig}
            onClick={async () => {
              setSavingConfig(true);
              try {
                const res = await p.onSaveConfigJson?.(draftConfig);
                setSaveErr(res && !res.ok ? res.error ?? 'Invalid JSON' : null);
              } finally {
                setSavingConfig(false);
              }
            }}
            className="hl-btn-primary hl-btn-sm mt-2"
          >
            {savingConfig ? 'Saving...' : p.mode === 'live' ? 'Save to agent.json' : 'Validate & save preview config'}
          </button>
        </section>
      )}

    </div>
  );
}
