import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderOpen,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  ApprovalRequest,
  ClientConnection,
  ClientVendor,
  McpConnectionTestResult,
  McpResourceDescriptor,
  McpServerIdentity,
  McpToolDefinition,
  NetworkStatus,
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
  network?: NetworkStatus | null;
  clients: ClientConnection[];
  resources: McpResourceDescriptor[];
  approvals: ApprovalRequest[];
  connectionTests: Record<string, McpConnectionTestResult>;
  onDecideApproval: (approvalId: string, decision: 'approve' | 'deny', note?: string) => void | Promise<void>;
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
  onReadResource?: (uri: string) => Promise<{ mimeType: string; text: string } | null>;
  onNavigateSecurity?: () => void;
  onSimulateApproval?: () => void;
}

function matchClientRecord(guideId: string, clients: ClientConnection[]): ClientConnection | undefined {
  return clients.find((c) => {
    const slug = `${c.clientId} ${c.iconSlug} ${c.displayName}`.toLowerCase();
    if (guideId === 'generic') return false;
    return slug.includes(guideId);
  });
}

function supportBadgeClasses(status: 'supported-tested' | 'supported-unverified' | 'not-supported') {
  if (status === 'supported-tested') return 'border-line text-status-ok bg-surface';
  if (status === 'supported-unverified') return 'border-line text-status-warn bg-surface';
  return 'border-line text-status-err bg-surface';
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
  network,
  clients,
  connectionTests,
  onTestClient,
  onCreateClient,
  onRotateClientToken,
  onUpdateClientStatus,
  onOpenLocation,
  onNavigateSecurity,
}: McpConnectionsViewProps) {
  const [selectedGuideId, setSelectedGuideId] = useState<string>('chatgpt');
  const [copiedPath, setCopiedPath] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const [rotatedTokenNotice, setRotatedTokenNotice] = useState<{ clientId: string; label?: string; token: string } | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientVendor, setNewClientVendor] = useState<ClientVendor>('openai');
  const [newClientCats, setNewClientCats] = useState<McpToolDefinition['category'][]>(['system', 'filesystem', 'search']);
  const [creatingClient, setCreatingClient] = useState(false);

  const tunnelMcpEndpoint =
    network?.tunnelEnabled && network.tunnelEndpoint
      ? `${network.tunnelEndpoint.replace(/\/+$/, '')}/mcp`
      : null;
  const activeCopyEndpoint = tunnelMcpEndpoint ?? mcpEndpoint;

  const activeGuide = useMemo(
    () => MCP_CLIENT_GUIDES.find((g) => g.id === selectedGuideId) ?? MCP_CLIENT_GUIDES[0],
    [selectedGuideId]
  );

  const matchedClient = useMemo(
    () => matchClientRecord(activeGuide.id, clients),
    [activeGuide.id, clients]
  );

  const activeTest = matchedClient ? connectionTests[matchedClient.clientId] : undefined;
  const snippet = useMemo(() => activeGuide.buildSnippet(activeCopyEndpoint), [activeGuide, activeCopyEndpoint]);

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(activeGuide.configLocationWindows);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1600);
    } catch {
      setCopiedPath(false);
    }
  };

  const handleDownloadSnippet = () => {
    const ext =
      activeGuide.snippetLanguage === 'toml'
        ? 'toml'
        : activeGuide.snippetLanguage === 'bash'
          ? 'sh'
          : 'json';
    const filename = `hostline-${activeGuide.id}-config.${ext}`;
    const blob = new Blob([snippet], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6">
      {/* Header & Server Endpoint */}
      <section data-gsap="hero" className="hl-card rounded-lg border border-line bg-canvas p-4 sm:p-5">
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
                <h1 className="font-display text-lg font-semibold text-ink">Connections</h1>
                <span className="font-mono text-[11px] text-ink-subtle">
                  · {mode === 'live' ? 'Live agent' : 'Preview sandbox'}
                </span>
              </div>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-muted">
                Connect ChatGPT, Claude, Codex, Gemini, and other AI apps to Hostline. Pending approval prompts appear on Home or directly in your AI app.
              </p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 font-mono text-[11px] text-ink-subtle">
                <span>Local: {mcpEndpoint}</span>
                {tunnelMcpEndpoint && (
                  <span className="text-status-ok">Tunnel: {tunnelMcpEndpoint}</span>
                )}
                <span>v{identity?.version ?? BRAND.version}</span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(activeCopyEndpoint);
                  setCopiedEndpoint(true);
                  window.setTimeout(() => setCopiedEndpoint(false), 1600);
                } catch {
                  setCopiedEndpoint(false);
                }
              }}
              className="hl-btn-primary hl-btn-sm"
            >
              {copiedEndpoint ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedEndpoint ? 'Copied URL' : tunnelMcpEndpoint ? 'Copy Tunnel URL' : 'Copy MCP URL'}</span>
            </button>
            {onCreateClient && (
              <button
                type="button"
                onClick={() => setShowCreateForm((prev) => !prev)}
                className="hl-btn-secondary hl-btn-sm"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add client</span>
              </button>
            )}
            {onNavigateSecurity && (
              <button
                type="button"
                onClick={onNavigateSecurity}
                className="hl-btn-secondary hl-btn-sm"
              >
                {tunnelMcpEndpoint ? 'Manage Tunnel' : 'HTTPS Tunnel'}
              </button>
            )}
            {onOpenLocation && (
              <button
                type="button"
                onClick={() => void onOpenLocation('hostline-data')}
                className="hl-btn-secondary hl-btn-sm"
              >
                <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Data folder</span>
              </button>
            )}
          </div>
        </div>

        {showCreateForm && onCreateClient && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newClientName.trim() || creatingClient) return;
              setCreatingClient(true);
              try {
                const iconSlug =
                  newClientVendor === 'openai'
                    ? 'chatgpt'
                    : newClientVendor === 'anthropic'
                      ? 'claude'
                      : newClientVendor === 'google'
                        ? 'gemini'
                        : newClientVendor === 'codex'
                          ? 'codex'
                          : 'cursor';
                const res = await onCreateClient({
                  displayName: newClientName.trim(),
                  vendor: newClientVendor,
                  iconSlug,
                  allowedToolCategories: newClientCats,
                });
                if (res?.issuedToken) {
                  setRotatedTokenNotice({
                    clientId: res.client.clientId,
                    label: res.client.displayName,
                    token: res.issuedToken,
                  });
                  setNewClientName('');
                  setShowCreateForm(false);
                }
              } finally {
                setCreatingClient(false);
              }
            }}
            className="mt-4 space-y-3 rounded-md border border-line bg-surface p-4 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-ink">Create scoped Bearer token for a new AI app</p>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="text-ink-subtle hover:text-ink"
                aria-label="Close create client form"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                placeholder="e.g. Claude, Cursor, Perplexity"
                className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink sm:col-span-2"
              />
              <select
                value={newClientVendor}
                onChange={(e) => setNewClientVendor(e.target.value as ClientVendor)}
                aria-label="Client platform"
                className="rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                <option value="openai">ChatGPT</option>
                <option value="anthropic">Claude</option>
                <option value="google">Gemini / Antigravity</option>
                <option value="codex">Codex</option>
                <option value="custom">Other AI tool</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[11px] text-ink-subtle">Scopes:</span>
                {(['system', 'filesystem', 'search', 'terminal', 'process'] as const).map((cat) => {
                  const checked = newClientCats.includes(cat);
                  return (
                    <label key={cat} className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-ink">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setNewClientCats((prev) =>
                            prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
                          )
                        }
                      />
                      <span className="font-mono">{cat}</span>
                    </label>
                  );
                })}
              </div>
              <button
                type="submit"
                disabled={creatingClient || !newClientName.trim()}
                className="hl-btn-primary hl-btn-sm"
              >
                {creatingClient ? 'Issuing token...' : 'Create & issue token'}
              </button>
            </div>
          </form>
        )}

        {rotatedTokenNotice && (
          <div className="mt-4 rounded-md border border-line-strong bg-surface p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">
                New client Bearer token {rotatedTokenNotice.label ? `(${rotatedTokenNotice.label})` : ''} — copy now (shown once):
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(rotatedTokenNotice.token);
                      setCopiedToken(true);
                      window.setTimeout(() => setCopiedToken(false), 1800);
                    } catch {
                      setCopiedToken(false);
                    }
                  }}
                  className="hl-btn-primary hl-btn-sm"
                >
                  {copiedToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedToken ? 'Copied token' : 'Copy token'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRotatedTokenNotice(null)}
                  className="text-ink-subtle hover:text-ink"
                  aria-label="Dismiss token notice"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <pre className="hl-scroll mt-2 overflow-x-auto rounded border border-line bg-canvas px-3 py-2 font-mono text-[11px] text-ink">
              {rotatedTokenNotice.token}
            </pre>
          </div>
        )}
      </section>

      {/* Connected AI Clients */}
      {clients.length > 0 && (
        <section data-gsap="reveal" className="hl-card rounded-lg border border-line bg-canvas p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">
                Connected AI apps ({clients.length})
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Each app uses its own scoped Bearer token that you can test, rotate, or pause independently.
              </p>
            </div>
          </div>
          <div className="mt-3 divide-y divide-line rounded-md border border-line bg-surface">
            {clients.map((c) => (
              <div
                key={c.clientId}
                className="flex flex-col gap-2.5 px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-canvas">
                    <ServiceIcon name={c.iconSlug} size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{c.displayName}</p>
                    <p className="truncate font-mono text-[10px] text-ink-subtle">
                      {c.tokenFingerprint} · {c.allowedToolCategories.join(', ')} · {c.totalCalls} calls
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <span className={`rounded border px-2 py-0.5 font-mono text-[10px] ${statusClasses(c.status)}`}>
                    {c.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => void onTestClient(c.clientId)}
                    className="hl-btn-secondary hl-btn-sm"
                  >
                    Test
                  </button>
                  {onRotateClientToken && (
                    <button
                      type="button"
                      onClick={async () => {
                        const next = await onRotateClientToken(c.clientId);
                        if (next) setRotatedTokenNotice({ clientId: c.clientId, label: c.displayName, token: next });
                      }}
                      className="hl-btn-secondary hl-btn-sm"
                    >
                      Rotate key
                    </button>
                  )}
                  {onUpdateClientStatus && (
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateClientStatus(
                          c.clientId,
                          c.status === 'paused' || c.status === 'revoked' ? 'idle' : 'paused'
                        )
                      }
                      className="hl-btn-secondary hl-btn-sm"
                    >
                      {c.status === 'paused' || c.status === 'revoked' ? 'Enable' : 'Pause'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Simplified Client Setup Guides */}
      <section data-gsap="reveal" className="hl-card overflow-hidden rounded-lg border border-line bg-canvas">
        <div className="border-b border-line px-4 py-3 sm:px-5">
          <h2 className="font-display text-sm font-semibold text-ink">Quick setup by AI app</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Pick an app to copy its exact configuration file path, ready-to-paste snippet, and test its handshake.
          </p>
        </div>

        {/* Client selector tabs */}
        <div className="hl-scroll flex gap-1.5 overflow-x-auto border-b border-line bg-surface-subtle px-3 py-2 sm:px-5">
          {MCP_CLIENT_GUIDES.map((guide) => {
            const active = guide.id === activeGuide.id;
            return (
              <button
                key={guide.id}
                type="button"
                onClick={() => setSelectedGuideId(guide.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-all duration-150 whitespace-nowrap ${
                  active
                    ? 'border-line-strong bg-canvas text-ink shadow-xs'
                    : 'border-transparent text-ink-muted hover:border-line hover:bg-canvas/70 hover:text-ink'
                }`}
              >
                <ServiceIcon name={guide.iconSlug} size={15} />
                <span>{guide.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {/* Active client header & test actions */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <ServiceIcon name={activeGuide.iconSlug} size={24} />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-sm font-semibold text-ink">{activeGuide.label}</h3>
                  <span className={`rounded border px-2 py-0.5 font-mono text-[10px] ${supportBadgeClasses(activeGuide.supportStatus)}`}>
                    {activeGuide.supportLabel}
                  </span>
                </div>
                <p className="text-xs text-ink-muted">{activeGuide.transportLabel}</p>
              </div>
            </div>

            {matchedClient && activeGuide.supportStatus !== 'not-supported' && (
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded border px-2 py-1 font-mono text-[11px] ${statusClasses(matchedClient.status)}`}>
                  {matchedClient.status}
                </span>
                <button
                  type="button"
                  onClick={() => void onTestClient(matchedClient.clientId)}
                  className="hl-btn-primary hl-btn-sm"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Test connection
                </button>
              </div>
            )}
          </div>

          {/* Honest support, tunnel & auth notes */}
          <div className={`rounded-md border p-3 text-xs leading-relaxed ${
            activeGuide.supportStatus === 'not-supported'
              ? 'border-line-strong bg-surface text-status-err'
              : 'border-line bg-surface-subtle text-ink-muted'
          }`}>
            <p>{activeGuide.platformLimitation}</p>
            {activeGuide.accountRequirement && (
              <p className="mt-1 text-ink">{activeGuide.accountRequirement}</p>
            )}
            <p className="mt-1 text-[11px] text-ink-subtle">{activeGuide.authNote}</p>
          </div>

          {activeGuide.requiresTunnel && !tunnelMcpEndpoint && activeGuide.supportStatus !== 'not-supported' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line-strong bg-surface px-3.5 py-2.5 text-xs">
              <span className="text-status-warn">
                This cloud client requires a verified HTTPS tunnel URL before it can reach your local Hostline service.
              </span>
              {onNavigateSecurity && (
                <button type="button" onClick={onNavigateSecurity} className="hl-btn-secondary hl-btn-sm">
                  Enable HTTPS Tunnel
                </button>
              )}
            </div>
          )}

          {/* Connection test result */}
          {activeTest && (
            <div className="rounded-md border border-line bg-surface p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink">
                  Last check ({activeTest.latencyMs} ms)
                </span>
                <span
                  className={`font-mono text-[11px] ${
                    activeTest.handshakeOk ? 'text-status-ok' : 'text-status-err'
                  }`}
                >
                  {activeTest.handshakeOk ? 'OK' : activeTest.errorCode || 'FAILED'}
                </span>
              </div>
              {activeTest.errorMessage && (
                <p className="mt-1.5 text-xs text-status-err">
                  {activeTest.errorCode ? `[${activeTest.errorCode}] ` : ''}
                  {activeTest.errorMessage}
                </p>
              )}
              {activeTest.toolsDiscovered.length > 0 && (
                <p className="mt-1.5 font-mono text-[11px] text-ink-subtle">
                  Tools: {activeTest.toolsDiscovered.join(', ')}
                </p>
              )}
            </div>
          )}

          {/* Config file location */}
          <div className="rounded-md border border-line bg-surface p-3.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-ink-subtle">Config location</p>
                <p className="mt-0.5 break-all font-mono text-xs text-ink">
                  {activeGuide.configLocationWindows}
                </p>
              </div>
              {activeGuide.supportStatus !== 'not-supported' && (
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-cursor="copy"
                    onClick={() => void handleCopyPath()}
                    className="hl-btn-secondary hl-btn-sm"
                  >
                    {copiedPath ? <Check className="h-3.5 w-3.5 text-status-ok" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedPath ? 'Copied' : 'Copy path'}
                  </button>
                  {activeGuide.openTargetId && onOpenLocation && (
                    <button
                      type="button"
                      onClick={() => void onOpenLocation(activeGuide.openTargetId!)}
                      className="hl-btn-secondary hl-btn-sm"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Open
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Copyable / downloadable config snippet */}
          {activeGuide.supportStatus !== 'not-supported' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-ink">Configuration snippet (Streamable HTTP)</span>
                <button
                  type="button"
                  onClick={handleDownloadSnippet}
                  className="hl-btn-secondary hl-btn-sm"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Download file</span>
                </button>
              </div>
              <CodeBlock
                code={snippet}
                label={activeGuide.snippetLabel}
                language={activeGuide.snippetLanguage}
              />
            </div>
          )}

          {/* Steps */}
          <div className="rounded-md border border-line bg-surface-subtle p-4">
            <h4 className="text-xs font-semibold text-ink">
              {activeGuide.supportStatus === 'not-supported' ? 'Recommended alternatives' : 'Setup steps'}
            </h4>
            <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-ink-muted">
              {activeGuide.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </div>
  );
}

export function McpConnectionsSection() {
  const {
    clients,
    network,
    approvals,
    connectionTests,
    decideApproval,
    simulateApprovalRequest,
    testClientConnection,
    createClient,
    rotateClientToken,
    updateClientStatus,
    pushNotice,
  } = usePreview();

  return (
    <McpConnectionsView
      mode="preview"
      mcpEndpoint={`http://${BRAND.loopbackHost}:${BRAND.defaultPort}/mcp`}
      identity={null}
      network={network}
      clients={clients}
      resources={[]}
      approvals={approvals}
      connectionTests={connectionTests}
      onDecideApproval={decideApproval}
      onTestClient={testClientConnection}
      onCreateClient={createClient}
      onRotateClientToken={rotateClientToken}
      onUpdateClientStatus={updateClientStatus}
      onSimulateApproval={simulateApprovalRequest}
      onOpenLocation={() => {
        pushNotice('info', 'Preview sandbox cannot open folders on your host computer. Connect a live agent at /live.');
      }}
    />
  );
}
