import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  FolderOpen,
  Lock,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ApprovalRequest,
  ClientConnection,
  McpConnectionTestResult,
  McpResourceDescriptor,
  McpServerIdentity,
  OpenLocationRequest,
} from '../../../../packages/protocol';
import { BRAND } from '../../../config/brand';
import { MCP_CLIENT_GUIDES } from '../../../data/mcpClients';
import { CodeBlock } from '../../../components/CodeBlock';
import { ServiceIcon } from '../../../components/ServiceIcon';
import { usePreview } from '../../../services/PreviewContext';

export interface McpConnectionsViewProps {
  mode: 'preview' | 'live';
  mcpEndpoint: string;
  identity: McpServerIdentity | null;
  clients: ClientConnection[];
  resources: McpResourceDescriptor[];
  approvals: ApprovalRequest[];
  connectionTests: Record<string, McpConnectionTestResult>;
  onDecideApproval: (approvalId: string, decision: 'approve' | 'deny', note?: string) => void | Promise<void>;
  onTestClient: (clientId: string) => unknown;
  onRotateClientToken?: (clientId: string) => void | Promise<string | null>;
  onUpdateClientStatus?: (clientId: string, status: ClientConnection['status']) => void | Promise<void>;
  onOpenLocation?: (targetId: OpenLocationRequest['targetId']) => void | Promise<unknown>;
  onReadResource?: (uri: string) => Promise<{ mimeType: string; text: string } | null>;
  onSimulateApproval?: () => void;
}

const PREVIEW_RESOURCES: McpResourceDescriptor[] = [
  {
    uri: 'hostline://identity',
    name: 'identity',
    title: 'Hostline Server Identity',
    description: 'Server metadata, official icon assets, active capabilities, and platform limitations.',
    mimeType: 'application/json',
  },
  {
    uri: 'hostline://setup/walkthrough',
    name: 'setup-walkthrough',
    title: 'Hostline Setup Walkthrough',
    description: 'Step-by-step setup and permission check guide rendered inside compatible AI chats.',
    mimeType: 'text/markdown',
    interactiveWalkthrough: true,
  },
  {
    uri: 'hostline://apps/setup-card',
    name: 'setup-card-app',
    title: 'Hostline Interactive Setup Card',
    description: 'Self-contained HTML summary card for MCP Apps-capable clients.',
    mimeType: 'text/html;profile=mcp-app',
    interactiveWalkthrough: true,
  },
  {
    uri: 'hostline://policy/summary',
    name: 'policy-summary',
    title: 'Active Security Policy Summary',
    description: 'Read-only summary of loopback binding, allowlisted roots, and approval rules.',
    mimeType: 'application/json',
  },
];

function matchClientRecord(guideId: string, clients: ClientConnection[]): ClientConnection | undefined {
  return clients.find((c) => {
    const slug = `${c.clientId} ${c.iconSlug} ${c.displayName}`.toLowerCase();
    if (guideId === 'generic') return false;
    return slug.includes(guideId);
  });
}

function statusClasses(status: ClientConnection['status']) {
  if (status === 'connected') return 'text-status-ok border-line bg-surface';
  if (status === 'idle') return 'text-ink-muted border-line bg-surface';
  if (status === 'paused') return 'text-status-warn border-line bg-surface';
  return 'text-status-err border-line bg-surface';
}

export function McpConnectionsView({
  mode,
  mcpEndpoint,
  identity,
  clients,
  resources,
  approvals,
  connectionTests,
  onDecideApproval,
  onTestClient,
  onRotateClientToken,
  onUpdateClientStatus,
  onOpenLocation,
  onReadResource,
  onSimulateApproval,
}: McpConnectionsViewProps) {
  const [selectedGuideId, setSelectedGuideId] = useState<string>('claude');
  const [approvalNotes, setApprovalNotes] = useState<Record<string, string>>({});
  const [copiedPath, setCopiedPath] = useState(false);
  const [activeResourceUri, setActiveResourceUri] = useState<string | null>(null);
  const [resourcePreview, setResourcePreview] = useState<{ mimeType: string; text: string } | null>(null);
  const [rotatedTokenNotice, setRotatedTokenNotice] = useState<{ clientId: string; token: string } | null>(null);

  const activeGuide = useMemo(
    () => MCP_CLIENT_GUIDES.find((g) => g.id === selectedGuideId) ?? MCP_CLIENT_GUIDES[0],
    [selectedGuideId]
  );

  const matchedClient = useMemo(
    () => matchClientRecord(activeGuide.id, clients),
    [activeGuide.id, clients]
  );

  const activeTest = matchedClient ? connectionTests[matchedClient.clientId] : undefined;
  const pendingApprovals = approvals.filter((a) => a.status === 'pending');
  const resolvedApprovals = approvals.filter((a) => a.status !== 'pending').slice(0, 6);
  const displayResources = resources.length > 0 ? resources : PREVIEW_RESOURCES;

  const snippet = useMemo(() => activeGuide.buildSnippet(mcpEndpoint), [activeGuide, mcpEndpoint]);

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(activeGuide.configLocationWindows);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1600);
    } catch {
      setCopiedPath(false);
    }
  };

  const handleInspectResource = async (uri: string) => {
    setActiveResourceUri(uri);
    if (onReadResource) {
      const content = await onReadResource(uri);
      setResourcePreview(content);
      return;
    }
    if (uri === 'hostline://identity') {
      setResourcePreview({
        mimeType: 'application/json',
        text: JSON.stringify(
          {
            name: 'hostline-windows-agent',
            version: BRAND.version,
            protocolVersion: BRAND.protocolVersion,
            websiteUrl: BRAND.url,
            mcpEndpoint,
            icons: [
              { src: `${BRAND.url}favicon.svg`, mimeType: 'image/svg+xml' },
              { src: `${BRAND.url}hostline.ico`, mimeType: 'image/x-icon' },
            ],
          },
          null,
          2
        ),
      });
    } else if (uri === 'hostline://setup/walkthrough') {
      setResourcePreview({
        mimeType: 'text/markdown',
        text: [
          '# Hostline Setup Walkthrough (preview sample)',
          '',
          `Endpoint: ${mcpEndpoint}`,
          '1. Confirm loopback reachability on 127.0.0.1.',
          '2. Verify assigned tool categories and allowlisted roots.',
          '3. Run `sys.snapshot` as a read-only connection check.',
          '4. Note: external AI apps control their own UI and icons.',
        ].join('\n'),
      });
    } else if (uri === 'hostline://apps/setup-card') {
      setResourcePreview({
        mimeType: 'text/html;profile=mcp-app',
        text: `<!-- Self-contained safe HTML MCP App card served by live agent -->\n<div class="card">Hostline Local MCP Agent · ${mcpEndpoint}</div>`,
      });
    } else {
      setResourcePreview({
        mimeType: 'application/json',
        text: JSON.stringify(
          {
            bindAddress: BRAND.loopbackHost,
            port: BRAND.defaultPort,
            confirmOnWrite: true,
            confirmOnDelete: true,
            confirmOnExec: true,
          },
          null,
          2
        ),
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Server Identity */}
      <section className="rounded-lg border border-line bg-canvas p-4 sm:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex items-start gap-3">
            <img
              src="/favicon.svg"
              alt="Hostline icon"
              width={36}
              height={36}
              className="mt-0.5 h-9 w-9 shrink-0 rounded-md border border-line bg-surface p-1"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-lg font-semibold text-ink">
                  {identity?.title ?? 'MCP Connections'}
                </h1>
                <span className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                  {mode === 'live' ? 'Live agent' : 'Preview sandbox'}
                </span>
              </div>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-muted">
                {identity?.description ??
                  'Configure ChatGPT, Claude Desktop, Antigravity CLI, Codex CLI, and compatible MCP clients against your authenticated loopback Hostline agent.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 font-mono text-[11px] text-ink-subtle">
                <span>Endpoint: {mcpEndpoint}</span>
                <span>Protocol: {identity?.protocolVersion ?? BRAND.protocolVersion}</span>
                <span>Version: {identity?.version ?? BRAND.version}</span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {onOpenLocation && (
              <button
                type="button"
                onClick={() => void onOpenLocation('hostline-data')}
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface whitespace-nowrap"
              >
                <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                Open data folder
              </button>
            )}
            {mode === 'preview' && onSimulateApproval && (
              <button
                type="button"
                onClick={onSimulateApproval}
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface whitespace-nowrap"
              >
                <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />
                Simulate approval request
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Live Approval Queue */}
      <section className="rounded-lg border border-line bg-canvas">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
            <h2 className="font-display text-sm font-semibold text-ink">Permission approval queue</h2>
            {pendingApprovals.length > 0 && (
              <span className="rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] font-medium text-canvas">
                {pendingApprovals.length} pending
              </span>
            )}
          </div>
          <span className="text-[11px] text-ink-subtle">
            Writes, deletes, and command executions always require explicit approval
          </span>
        </div>

        <div className="divide-y divide-line">
          {pendingApprovals.length === 0 ? (
            <p className="px-4 py-5 text-xs text-ink-muted sm:px-5">
              No operations are currently waiting for approval. Decisions are returned directly to the requesting MCP client.
            </p>
          ) : (
            pendingApprovals.map((req) => (
              <div key={req.approvalId} className="space-y-3 px-4 py-4 sm:px-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">
                      {req.clientName} requested{' '}
                      <span className="font-mono">{req.toolName}</span>
                    </p>
                    <p className="mt-1 break-all font-mono text-[11px] text-ink-muted">
                      {req.targetSummary}
                    </p>
                    {req.details && (
                      <dl className="mt-2 grid gap-1 rounded-md border border-line bg-surface-subtle p-2.5 font-mono text-[11px] text-ink-muted">
                        {req.details.resolvedExecutable && (
                          <div className="flex flex-wrap gap-x-2">
                            <dt className="text-ink-subtle">executable:</dt>
                            <dd className="break-all text-ink">{req.details.resolvedExecutable}</dd>
                          </div>
                        )}
                        {req.details.args && (
                          <div className="flex flex-wrap gap-x-2">
                            <dt className="text-ink-subtle">args:</dt>
                            <dd className="break-all text-ink">{JSON.stringify(req.details.args)}</dd>
                          </div>
                        )}
                        {req.details.cwd && (
                          <div className="flex flex-wrap gap-x-2">
                            <dt className="text-ink-subtle">cwd:</dt>
                            <dd className="break-all text-ink">{req.details.cwd}</dd>
                          </div>
                        )}
                        {req.details.path && (
                          <div className="flex flex-wrap gap-x-2">
                            <dt className="text-ink-subtle">path:</dt>
                            <dd className="break-all text-ink">{req.details.path}</dd>
                          </div>
                        )}
                        {req.details.destinationPath && (
                          <div className="flex flex-wrap gap-x-2">
                            <dt className="text-ink-subtle">destination:</dt>
                            <dd className="break-all text-ink">{req.details.destinationPath}</dd>
                          </div>
                        )}
                      </dl>
                    )}
                    <p className="mt-1.5 text-xs text-ink-subtle">{req.reason}</p>
                  </div>
                  <span className="shrink-0 self-start rounded border border-line bg-surface px-2 py-0.5 font-mono text-[10px] text-status-warn">
                    {req.riskLevel.toUpperCase()} RISK
                  </span>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={approvalNotes[req.approvalId] ?? ''}
                    onChange={(e) =>
                      setApprovalNotes((prev) => ({ ...prev, [req.approvalId]: e.target.value }))
                    }
                    placeholder="Optional note returned to the MCP client..."
                    className="min-w-0 flex-1 rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void onDecideApproval(req.approvalId, 'deny', approvalNotes[req.approvalId])
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface whitespace-nowrap"
                    >
                      <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Deny
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onDecideApproval(req.approvalId, 'approve', approvalNotes[req.approvalId])
                      }
                      className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-canvas hover:bg-accent-hover whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Approve once
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}

          {resolvedApprovals.length > 0 && (
            <div className="bg-surface-subtle px-4 py-3 sm:px-5">
              <p className="mb-2 text-[11px] font-medium text-ink-subtle">Recent decisions</p>
              <div className="space-y-1.5">
                {resolvedApprovals.map((item) => (
                  <div
                    key={item.approvalId}
                    className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="truncate font-mono text-ink-muted">
                      {item.clientName} · {item.toolName} · {item.targetSummary}
                    </span>
                    <span
                      className={`shrink-0 font-mono ${
                        item.status === 'approved'
                          ? 'text-status-ok'
                          : item.status === 'denied' || item.status === 'cancelled'
                            ? 'text-status-err'
                            : 'text-ink-subtle'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Client Configuration Centre */}
      <section className="overflow-hidden rounded-lg border border-line bg-canvas">
        <div className="border-b border-line px-4 py-3 sm:px-5">
          <h2 className="font-display text-sm font-semibold text-ink">Client configuration guides</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Select an AI client for exact configuration file locations, copyable snippets, connection testing, and platform limitations.
          </p>
        </div>

        {/* Client selector tabs */}
        <div className="hl-scroll flex gap-1 overflow-x-auto border-b border-line bg-surface-subtle px-3 py-2 sm:px-5">
          {MCP_CLIENT_GUIDES.map((guide) => {
            const active = guide.id === activeGuide.id;
            return (
              <button
                key={guide.id}
                type="button"
                onClick={() => setSelectedGuideId(guide.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-accent text-canvas'
                    : 'text-ink-muted hover:bg-canvas hover:text-ink'
                }`}
              >
                <ServiceIcon name={guide.iconSlug} size={15} />
                <span>{guide.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-5 p-4 sm:p-5">
          {/* Active client header & test actions */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <ServiceIcon name={activeGuide.iconSlug} size={24} />
              <div>
                <h3 className="font-display text-sm font-semibold text-ink">{activeGuide.label}</h3>
                <p className="text-xs text-ink-muted">{activeGuide.transportLabel}</p>
                {matchedClient && (
                  <p className="mt-0.5 font-mono text-[11px] text-ink-subtle">
                    External client:{' '}
                    {matchedClient.externalClientVerified
                      ? `verified${matchedClient.lastExternalInitializeAt ? ` (${new Date(matchedClient.lastExternalInitializeAt).toLocaleString()})` : ''}`
                      : 'not yet initialized externally'}
                    {matchedClient.tokenExpiresAt
                      ? ` · Token expires ${new Date(matchedClient.tokenExpiresAt).toLocaleDateString()}`
                      : ''}
                  </p>
                )}
              </div>
            </div>

            {matchedClient && (
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded border px-2 py-1 font-mono text-[11px] ${statusClasses(matchedClient.status)}`}
                >
                  {matchedClient.status}
                </span>
                <button
                  type="button"
                  onClick={() => void onTestClient(matchedClient.clientId)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-canvas hover:bg-accent-hover whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Test & discover tools
                </button>
                {onUpdateClientStatus && matchedClient.status === 'paused' && (
                  <button
                    type="button"
                    onClick={() => void onUpdateClientStatus(matchedClient.clientId, 'idle')}
                    className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface whitespace-nowrap"
                  >
                    Reconnect
                  </button>
                )}
                {onRotateClientToken && (
                  <button
                    type="button"
                    onClick={async () => {
                      const next = await onRotateClientToken(matchedClient.clientId);
                      if (next) setRotatedTokenNotice({ clientId: matchedClient.clientId, token: next });
                    }}
                    className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface whitespace-nowrap"
                  >
                    Rotate token
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Newly rotated token (shown once in memory) */}
          {rotatedTokenNotice && matchedClient?.clientId === rotatedTokenNotice.clientId && (
            <div className="rounded-md border border-line-strong bg-surface p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-ink">
                  New scoped token (copy now — shown once):
                </span>
                <button
                  type="button"
                  onClick={() => setRotatedTokenNotice(null)}
                  className="text-ink-subtle hover:text-ink"
                  aria-label="Dismiss token notice"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <pre className="hl-scroll mt-2 overflow-x-auto rounded border border-line bg-canvas px-3 py-2 font-mono text-[11px] text-ink">
                {rotatedTokenNotice.token}
              </pre>
            </div>
          )}

          {/* Connection test result */}
          {activeTest && (
            <div className="rounded-md border border-line bg-surface p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink">
                  Last handshake check ({activeTest.latencyMs} ms)
                </span>
                <span
                  className={`font-mono text-[11px] ${
                    activeTest.handshakeOk ? 'text-status-ok' : 'text-status-err'
                  }`}
                >
                  {activeTest.handshakeOk ? 'HANDSHAKE OK' : activeTest.errorCode || 'CHECK FAILED'}
                </span>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5 text-[11px] text-ink-muted">
                <span>Agent health: {activeTest.agentHealthy === false ? 'offline' : 'healthy'}</span>
                <span>Reachable: {activeTest.reachable ? 'yes' : 'no'}</span>
                <span>Auth valid: {activeTest.authValid ? 'yes' : 'no'}</span>
                <span>Protocol: {activeTest.protocolVersion ?? 'n/a'}</span>
                <span>
                  External verified:{' '}
                  {activeTest.externalClientVerified ? 'yes' : 'no (self-test only)'}
                </span>
              </div>
              {activeTest.errorMessage && (
                <p className="mt-2 text-xs text-status-err">
                  {activeTest.errorCode ? `[${activeTest.errorCode}] ` : ''}
                  {activeTest.errorMessage}
                </p>
              )}
              {activeTest.toolsDiscovered.length > 0 && (
                <p className="mt-2 font-mono text-[11px] text-ink-subtle">
                  Discovered tools: {activeTest.toolsDiscovered.join(', ')}
                </p>
              )}
            </div>
          )}

          {/* Config file location */}
          <div className="rounded-md border border-line bg-surface p-3.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-ink-subtle">Configuration file location (Windows)</p>
                <p className="mt-0.5 break-all font-mono text-xs text-ink">
                  {activeGuide.configLocationWindows}
                </p>
                <p className="mt-1 break-all font-mono text-[11px] text-ink-subtle">
                  macOS/Linux: {activeGuide.configLocationMacLinux}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyPath()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface whitespace-nowrap"
                >
                  {copiedPath ? <Check className="h-3.5 w-3.5 text-status-ok" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedPath ? 'Copied' : 'Copy path'}
                </button>
                {activeGuide.openTargetId && onOpenLocation && (
                  <button
                    type="button"
                    onClick={() => void onOpenLocation(activeGuide.openTargetId!)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface whitespace-nowrap"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Open location
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Copyable config snippet */}
          <CodeBlock
            code={snippet}
            label={activeGuide.snippetLabel}
            language={activeGuide.snippetLanguage}
          />

          {/* Steps & troubleshooting */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-md border border-line bg-surface-subtle p-4">
              <h4 className="text-xs font-semibold text-ink">Setup steps</h4>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-ink-muted">
                {activeGuide.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="rounded-md border border-line bg-surface-subtle p-4">
              <h4 className="text-xs font-semibold text-ink">Troubleshooting</h4>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-ink-muted">
                {activeGuide.troubleshooting.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Platform limitation honesty note */}
          <div className="rounded-md border border-line bg-surface p-3.5 text-xs text-ink-muted">
            <span className="font-semibold text-ink">Platform limitation: </span>
            {activeGuide.platformLimitation}
          </div>
        </div>
      </section>

      {/* MCP Resources & Interactive Setup Walkthrough */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-line bg-canvas">
          <div className="border-b border-line px-4 py-3 sm:px-5">
            <h2 className="font-display text-sm font-semibold text-ink">
              Exposed MCP resources & walkthroughs
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Compatible AI clients can read these Hostline metadata and setup resources directly over MCP.
            </p>
          </div>
          <div className="divide-y divide-line">
            {displayResources.map((res) => (
              <div key={res.uri} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-medium text-ink">{res.uri}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">{res.description}</p>
                  <p className="mt-1 font-mono text-[10px] text-ink-subtle">{res.mimeType}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleInspectResource(res.uri)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Inspect
                </button>
              </div>
            ))}
          </div>
          {activeResourceUri && resourcePreview && (
            <div className="border-t border-line bg-surface-subtle p-4">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-mono font-medium text-ink">{activeResourceUri}</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveResourceUri(null);
                    setResourcePreview(null);
                  }}
                  className="text-ink-subtle hover:text-ink"
                  aria-label="Close resource preview"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <pre className="hl-scroll max-h-56 overflow-auto rounded-md border border-line bg-canvas p-3 font-mono text-[11px] leading-relaxed text-ink">
                {resourcePreview.text}
              </pre>
            </div>
          )}
        </div>

        {/* Platform capability honesty table */}
        <div className="overflow-hidden rounded-lg border border-line bg-canvas">
          <div className="border-b border-line px-4 py-3 sm:px-5">
            <h2 className="font-display text-sm font-semibold text-ink">
              Client presentation capabilities
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Hostline sends consistent metadata and icons, while each platform controls how it renders them.
            </p>
          </div>
          <div className="hl-scroll overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-surface-subtle text-[11px] text-ink-subtle">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Client</th>
                  <th className="px-3 py-2.5 font-medium">Icons</th>
                  <th className="px-3 py-2.5 font-medium">Resources</th>
                  <th className="px-3 py-2.5 font-medium">MCP Apps UI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {MCP_CLIENT_GUIDES.filter((g) => g.id !== 'generic').map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-2.5 font-medium text-ink">
                      <span className="inline-flex items-center gap-2 whitespace-nowrap">
                        <ServiceIcon name={g.iconSlug} size={15} />
                        {g.label}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-ink-muted">
                      {g.supportsCustomIcons ? 'Yes' : 'Host UI'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-ink-muted">
                      {g.supportsMcpResources ? 'Yes' : 'Limited'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-ink-muted">
                      {g.supportsInteractiveApps ? 'Supported' : 'Text only'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-line bg-surface-subtle px-4 py-3 text-[11px] text-ink-subtle sm:px-5">
            Hostline never claims that this dashboard can alter ChatGPT, Claude, Antigravity CLI, or Codex interface chrome directly.
          </div>
        </div>
      </section>
    </div>
  );
}

export function McpConnectionsSection() {
  const {
    clients,
    approvals,
    connectionTests,
    decideApproval,
    simulateApprovalRequest,
    testClientConnection,
    rotateClientToken,
    updateClientStatus,
    pushNotice,
  } = usePreview();

  return (
    <McpConnectionsView
      mode="preview"
      mcpEndpoint={`http://${BRAND.loopbackHost}:${BRAND.defaultPort}/mcp`}
      identity={null}
      clients={clients}
      resources={PREVIEW_RESOURCES}
      approvals={approvals}
      connectionTests={connectionTests}
      onDecideApproval={decideApproval}
      onTestClient={testClientConnection}
      onRotateClientToken={rotateClientToken}
      onUpdateClientStatus={updateClientStatus}
      onSimulateApproval={simulateApprovalRequest}
      onOpenLocation={() => {
        pushNotice('info', 'Preview sandbox cannot open folders on your host computer. Connect a live agent at /live.');
      }}
    />
  );
}
