import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, RefreshCw, X } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { CodeBlock } from '../components/CodeBlock';
import { ThemeToggle } from '../components/ThemeToggle';
import { BRAND } from '../config/brand';
import { LiveAgentProvider, useLiveAgent } from '../services/LiveAgentContext';
import { McpConnectionsView } from './dashboard/sections/McpConnectionsSection';

function LiveAgentConsoleInner() {
  const {
    baseUrl,
    connectionState,
    lastError,
    connect,
    disconnect,
    refreshAll,
    identity,
    clients,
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
    notices,
    dismissNotice,
  } = useLiveAgent();

  const [urlInput, setUrlInput] = useState(baseUrl);
  const [tokenInput, setTokenInput] = useState('');
  const [csrfInput, setCsrfInput] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [activeTab, setActiveTab] = useState<'connections' | 'activity' | 'audit' | 'logs'>('connections');

  const isOnline = connectionState === 'online';

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    try {
      await connect({ baseUrl: urlInput, operatorToken: tokenInput, csrfToken: csrfInput });
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface text-ink">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-canvas px-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/" className="shrink-0">
            <BrandLogo size="sm" />
          </Link>
          <span className="hidden text-xs text-ink-subtle sm:inline">/</span>
          <span className="truncate font-display text-sm font-semibold text-ink">
            Live local agent
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted whitespace-nowrap">
            <span
              className={`h-2 w-2 rounded-full ${
                connectionState === 'online'
                  ? 'bg-status-ok'
                  : connectionState === 'reconnecting'
                    ? 'bg-status-warn'
                    : 'bg-status-err'
              }`}
            />
            <span className="hidden sm:inline">
              {connectionState === 'online'
                ? 'Connected (SSE)'
                : connectionState === 'reconnecting'
                  ? 'Reconnecting'
                  : connectionState === 'error'
                    ? 'Error'
                    : 'Offline'}
            </span>
          </span>

          {isOnline && (
            <>
              <button
                type="button"
                onClick={() => void refreshAll()}
                className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              <button
                type="button"
                onClick={disconnect}
                className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Disconnect</span>
              </button>
            </>
          )}

          <ThemeToggle compact />
        </div>
      </header>

      <div className="border-b border-line bg-surface-subtle px-4 py-1.5 text-[11px] text-ink-muted lg:px-6">
        <span>
          Real loopback mode — connects directly to your running Hostline agent with zero mock fallback. Operator tokens stay in memory only.
        </span>
      </div>

      {notices.length > 0 && (
        <div className="fixed inset-x-3 bottom-3 z-50 flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-full sm:max-w-sm">
          {notices.map((n) => (
            <div
              key={n.id}
              className="flex items-start justify-between gap-3 rounded-md border border-line-strong bg-canvas px-3.5 py-2.5 text-xs shadow-lg"
            >
              <span className="leading-relaxed text-ink">{n.text}</span>
              <button
                type="button"
                onClick={() => dismissNotice(n.id)}
                aria-label="Dismiss notification"
                className="text-ink-subtle hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <main className="mx-auto max-w-[1400px] p-4 lg:p-6">
        {!isOnline ? (
          <div className="mx-auto max-w-2xl space-y-6">
            <section className="rounded-lg border border-line bg-canvas p-5 sm:p-6">
              <h1 className="font-display text-lg font-semibold text-ink">
                Connect to your local Hostline agent
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                This console communicates directly with <code className="font-mono">{BRAND.loopbackHost}:{BRAND.defaultPort}</code> over authenticated HTTP and SSE. No sample data is shown when offline.
              </p>

              {lastError && (
                <div className="mt-4 rounded-md border border-line-strong bg-surface p-3 text-xs text-status-err">
                  {lastError}
                </div>
              )}

              <form onSubmit={handleConnect} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-ink" htmlFor="hl-agent-url">
                    Loopback agent URL
                  </label>
                  <input
                    id="hl-agent-url"
                    type="text"
                    required
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder={`http://${BRAND.loopbackHost}:${BRAND.defaultPort}`}
                    className="mt-1.5 w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink" htmlFor="hl-op-token">
                    Operator Bearer token
                  </label>
                  <input
                    id="hl-op-token"
                    type="password"
                    required
                    autoComplete="off"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste operatorToken from runtime-credentials.json"
                    className="mt-1.5 w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-ink" htmlFor="hl-csrf-token">
                    CSRF token
                  </label>
                  <input
                    id="hl-csrf-token"
                    type="password"
                    required
                    autoComplete="off"
                    value={csrfInput}
                    onChange={(e) => setCsrfInput(e.target.value)}
                    placeholder="Paste csrfToken from runtime-credentials.json"
                    className="mt-1.5 w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={connecting}
                    className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-canvas hover:bg-accent-hover disabled:opacity-60"
                  >
                    {connecting ? 'Connecting...' : 'Connect over loopback'}
                  </button>
                  <Link
                    to="/html-dev/mcp-connections"
                    className="rounded-md border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink hover:bg-surface"
                  >
                    Open sample preview
                  </Link>
                </div>
              </form>
            </section>

            <section className="space-y-3 rounded-lg border border-line bg-canvas p-5">
              <h2 className="font-display text-sm font-semibold text-ink">
                Start the local agent first
              </h2>
              <p className="text-xs text-ink-muted">
                Run the zero-dependency Hostline agent locally. It generates fresh operator and per-client tokens on startup in <code className="font-mono">runtime-credentials.json</code> (mode <code className="font-mono">0600</code>).
              </p>
              <CodeBlock
                label="terminal"
                language="bash"
                code={`npm run agent\n# Credentials written to:\n# Windows: %LOCALAPPDATA%\\Hostline\\runtime-credentials.json\n# macOS/Linux: ~/.local/share/hostline/runtime-credentials.json`}
              />
            </section>
          </div>
        ) : (
          <div className="space-y-5">
            {policy && (
              <section className="rounded-lg border border-line bg-canvas p-4">
                <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="text-[11px] text-ink-subtle">Loopback binding</p>
                    <p className="mt-0.5 font-mono text-ink">
                      {policy.bindAddress}:{policy.port}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-ink-subtle">Secret vault protection</p>
                    <p className="mt-0.5 font-mono text-ink">
                      {policy.dpapiVaultSealed ? 'Windows DPAPI (CurrentUser)' : 'POSIX 0600 / unsealed'}
                      {policy.plaintextCredentialsExported ? ' · plaintext export ON' : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-ink-subtle">Executable allowlist</p>
                    <p className="mt-0.5 font-mono text-ink">
                      {policy.allowedExecutables?.length
                        ? `${policy.allowedExecutables.length} configured`
                        : '0 configured (strict default)'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-ink-subtle">Exec limits</p>
                    <p className="mt-0.5 font-mono text-ink">
                      {policy.defaultCommandTimeoutMs} ms ·{' '}
                      {Math.round((policy.maxOutputBytes ?? 65536) / 1024)} KB max
                    </p>
                  </div>
                </div>
                {policy.allowedExecutables && policy.allowedExecutables.length > 0 && (
                  <p className="mt-3 border-t border-line pt-2.5 break-all font-mono text-[11px] text-ink-muted">
                    Allowed binaries: {policy.allowedExecutables.join(' · ')}
                  </p>
                )}
              </section>
            )}

            <div className="hl-scroll flex gap-1 overflow-x-auto border-b border-line pb-2">
              {(
                [
                  { id: 'connections', label: 'MCP connections & approvals' },
                  { id: 'activity', label: `Tool activity (${toolCalls.length})` },
                  { id: 'audit', label: `Audit log (${audit.length})` },
                  { id: 'logs', label: `Agent logs (${logs.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-accent text-canvas'
                      : 'text-ink-muted hover:bg-canvas hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'connections' && (
              <McpConnectionsView
                mode="live"
                mcpEndpoint={identity?.mcpEndpoint ?? `${baseUrl.replace(/\/+$/, '')}/mcp`}
                identity={identity}
                clients={clients}
                resources={resources}
                approvals={approvals}
                connectionTests={connectionTests}
                onDecideApproval={decideApproval}
                onTestClient={testClientConnection}
                onRotateClientToken={rotateClientToken}
                onUpdateClientStatus={updateClientStatus}
                onOpenLocation={openConfigLocation}
                onReadResource={readResource}
              />
            )}

            {activeTab === 'activity' && (
              <section className="overflow-hidden rounded-lg border border-line bg-canvas">
                <div className="hl-scroll overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-line bg-surface-subtle text-[11px] text-ink-subtle">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Client</th>
                        <th className="px-3 py-2.5 font-medium">Tool</th>
                        <th className="px-3 py-2.5 font-medium">Summary</th>
                        <th className="px-3 py-2.5 font-medium">Status</th>
                        <th className="px-4 py-2.5 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {toolCalls.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-6 text-center text-ink-muted">
                            No MCP tool calls received yet.
                          </td>
                        </tr>
                      ) : (
                        toolCalls.map((call) => (
                          <tr key={call.requestId}>
                            <td className="px-4 py-2.5 font-medium text-ink whitespace-nowrap">{call.clientName}</td>
                            <td className="px-3 py-2.5 font-mono text-[11px] text-ink">{call.toolName}</td>
                            <td className="max-w-xs truncate px-3 py-2.5 font-mono text-[11px] text-ink-muted">
                              {call.argumentsSummary}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[11px] text-ink-muted">{call.status}</td>
                            <td className="px-4 py-2.5 text-right">
                              {(call.status === 'running' || call.status === 'awaiting_approval') && (
                                <button
                                  type="button"
                                  onClick={() => void cancelToolCall(call.requestId)}
                                  className="rounded border border-line px-2 py-1 text-[11px] text-ink hover:bg-surface"
                                >
                                  Cancel
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {activeTab === 'audit' && (
              <section className="overflow-hidden rounded-lg border border-line bg-canvas">
                <div className="hl-scroll overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-line bg-surface-subtle text-[11px] text-ink-subtle">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Timestamp</th>
                        <th className="px-3 py-2.5 font-medium">Actor</th>
                        <th className="px-3 py-2.5 font-medium">Action</th>
                        <th className="px-3 py-2.5 font-medium">Target</th>
                        <th className="px-4 py-2.5 font-medium">Outcome</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {audit.map((entry) => (
                        <tr key={entry.id}>
                          <td className="px-4 py-2 font-mono text-[11px] text-ink-subtle whitespace-nowrap">
                            {new Date(entry.timestamp).toLocaleTimeString()}
                          </td>
                          <td className="px-3 py-2 text-ink whitespace-nowrap">{entry.actor}</td>
                          <td className="px-3 py-2 font-mono text-[11px] text-ink">{entry.action}</td>
                          <td className="max-w-xs truncate px-3 py-2 font-mono text-[11px] text-ink-muted">
                            {entry.target}
                          </td>
                          <td className="px-4 py-2 font-mono text-[11px] text-ink-muted">{entry.outcome}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {activeTab === 'logs' && (
              <section className="rounded-lg border border-line bg-canvas p-4">
                <pre className="hl-scroll max-h-[520px] overflow-auto font-mono text-[11px] leading-relaxed text-ink-muted">
                  {logs.length === 0
                    ? 'No diagnostic log lines captured yet.'
                    : logs.map((l) => `${l.timestamp} [${l.level}] ${l.component}: ${l.message}`).join('\n')}
                </pre>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export function LiveAgentPage() {
  return (
    <LiveAgentProvider>
      <LiveAgentConsoleInner />
    </LiveAgentProvider>
  );
}
