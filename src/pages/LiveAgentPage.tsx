import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, Menu, RefreshCw, X } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { CodeBlock } from '../components/CodeBlock';
import { ScanSyncBanner, ScanSyncHeaderControl } from '../components/ScanSyncBar';
import { ThemeToggle } from '../components/ThemeToggle';
import { BRAND } from '../config/brand';
import { LiveAgentProvider, useLiveAgent } from '../services/LiveAgentContext';
import {
  UNIFIED_NAV_ITEMS,
  UnifiedDashboardViews,
  type UnifiedSectionId,
} from './dashboard/UnifiedDashboardViews';

function LiveAgentConsoleInner() {
  const live = useLiveAgent();
  const [urlInput, setUrlInput] = useState(live.baseUrl);
  const [tokenInput, setTokenInput] = useState('');
  const [csrfInput, setCsrfInput] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [activeSection, setActiveSection] = useState<UnifiedSectionId>('home');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const isOnline = live.connectionState === 'online';

  useEffect(() => {
    if (!sidebarOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [sidebarOpen]);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    try {
      await live.connect({ baseUrl: urlInput, operatorToken: tokenInput, csrfToken: csrfInput });
    } finally {
      setConnecting(false);
    }
  };

  const currentNav = UNIFIED_NAV_ITEMS.find((i) => i.id === activeSection) ?? UNIFIED_NAV_ITEMS[0];

  return (
    <div className="flex min-h-screen bg-surface text-ink">
      {/* Sidebar when connected */}
      {isOnline && sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {isOnline && (
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-line bg-canvas transition-transform duration-200 lg:static lg:translate-x-0 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex h-14 items-center justify-between border-b border-line px-4">
            <Link to="/" className="shrink-0">
              <BrandLogo size="sm" />
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="rounded p-1 text-ink-muted hover:bg-surface lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav className="hl-scroll flex-1 overflow-y-auto px-3 py-4" aria-label="Live workspace sections">
            <p className="mb-2 px-2.5 text-[11px] font-medium text-ink-subtle">Workspace</p>
            <div className="space-y-1">
              {UNIFIED_NAV_ITEMS.map(({ id, label, subtitle, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveSection(id);
                    setSidebarOpen(false);
                  }}
                  className={`flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                    activeSection === id
                      ? 'bg-accent-soft text-accent font-medium'
                      : 'text-ink-muted hover:bg-surface hover:text-ink'
                  }`}
                >
                  <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <div className="min-w-0">
                    <p className="truncate leading-tight">{label}</p>
                    <p className="truncate text-[10px] font-normal text-ink-subtle">{subtitle}</p>
                  </div>
                </button>
              ))}
            </div>
          </nav>

          <div className="border-t border-line px-4 py-3 text-[11px] text-ink-subtle">
            <div className="flex items-center justify-between">
              <span>Live Windows agent</span>
              <Link to="/" className="font-medium text-ink-muted hover:text-ink">
                Exit to site
              </Link>
            </div>
            <p className="mt-1 truncate font-mono text-[10px]">{live.baseUrl}</p>
            <Link to="/html-dev" className="mt-2 inline-block font-medium text-ink hover:underline">
              Switch to sample preview →
            </Link>
          </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-canvas px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {isOnline ? (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line text-ink-muted hover:text-ink lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
            ) : (
              <Link to="/" className="shrink-0">
                <BrandLogo size="sm" />
              </Link>
            )}
            <span className="hidden text-xs text-ink-subtle sm:inline">Live agent</span>
            <span className="hidden text-xs text-ink-subtle sm:inline">/</span>
            <span className="truncate font-display text-sm font-semibold text-ink">
              {isOnline ? currentNav.label : 'Connect over loopback'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            {isOnline && (
              <ScanSyncHeaderControl
                inventory={live.inventory}
                onScanAndSync={() => live.syncInventory()}
                onCancelScan={() => live.cancelInventoryScan()}
              />
            )}

            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted whitespace-nowrap">
              <span
                className={`h-2 w-2 rounded-full ${
                  live.connectionState === 'online'
                    ? 'bg-status-ok'
                    : live.connectionState === 'reconnecting'
                      ? 'bg-status-warn'
                      : 'bg-status-err'
                }`}
              />
              <span className="hidden md:inline">
                {live.connectionState === 'online'
                  ? 'Connected (SSE)'
                  : live.connectionState === 'reconnecting'
                    ? 'Reconnecting'
                    : live.connectionState === 'error'
                      ? 'Error'
                      : 'Offline'}
              </span>
            </span>

            {isOnline && (
              <>
                <button
                  type="button"
                  onClick={() => void live.refreshAll()}
                  className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={live.disconnect}
                  className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface"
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
            Real loopback mode — connects directly to your running Hostline agent with zero mock fallback. Tokens stay in browser memory only.
          </span>
        </div>

        {isOnline && (
          <ScanSyncBanner
            inventory={live.inventory}
            onScanAndSync={() => live.syncInventory()}
            onElevatedScan={() => live.startInventoryScan({ elevatedScan: true })}
            onOpenToolsTab={() => setActiveSection('tools')}
          />
        )}

        {live.notices.length > 0 && (
          <div className="fixed inset-x-3 bottom-3 z-50 flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-full sm:max-w-sm">
            {live.notices.map((n) => (
              <div
                key={n.id}
                className="flex items-start justify-between gap-3 rounded-md border border-line-strong bg-canvas px-3.5 py-2.5 text-xs shadow-lg"
              >
                <span className="leading-relaxed text-ink">{n.text}</span>
                <button
                  type="button"
                  onClick={() => live.dismissNotice(n.id)}
                  aria-label="Dismiss notification"
                  className="text-ink-subtle hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <main className="mx-auto w-full max-w-[1400px] min-w-0 flex-1 p-4 lg:p-6">
          {!isOnline ? (
            <div className="mx-auto max-w-2xl space-y-6">
              <section className="rounded-lg border border-line bg-canvas p-5 sm:p-6">
                <h1 className="font-display text-lg font-semibold text-ink">
                  Connect to your local Hostline agent
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                  This dashboard communicates directly with <code className="font-mono">{BRAND.loopbackHost}:{BRAND.defaultPort}</code> over authenticated HTTP and SSE. No sample data is shown when offline.
                </p>

                {live.lastError && (
                  <div className="mt-4 rounded-md border border-line-strong bg-surface p-3 text-xs text-status-err">
                    {live.lastError}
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
                      placeholder="Reveal from Desktop Controller option 8 (--reveal-vault)"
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
                      placeholder="Reveal from Desktop Controller option 8 (--reveal-vault)"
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
                      to="/html-dev"
                      className="rounded-md border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink hover:bg-surface"
                    >
                      Open sample preview
                    </Link>
                  </div>
                </form>
              </section>

              <section className="space-y-3 rounded-lg border border-line bg-canvas p-5">
                <h2 className="font-display text-sm font-semibold text-ink">
                  Start Hostline via Desktop Controller
                </h2>
                <p className="text-xs text-ink-muted">
                  Double-click the <strong className="text-ink">Hostline</strong> icon on your Desktop, start Hostline (option 1), and choose option 8 to reveal your DPAPI-sealed operator and CSRF tokens when connecting.
                </p>
                <CodeBlock
                  label="cmd.exe"
                  language="bash"
                  code={`# Start local agent and inspect sealed DPAPI tokens:\nnode "%LOCALAPPDATA%\\Hostline\\source\\agent\\hostline-agent.mjs" --data-dir "%LOCALAPPDATA%\\Hostline" --reveal-vault`}
                />
              </section>
            </div>
          ) : (
            <UnifiedDashboardViews
              mode="live"
              activeSection={activeSection}
              onNavigate={setActiveSection}
              baseUrl={live.baseUrl}
              identity={live.identity}
              installation={live.installation}
              system={live.system}
              volumes={live.volumes}
              inventory={live.inventory}
              clients={live.clients}
              tools={live.tools}
              resources={live.resources}
              approvals={live.approvals}
              toolCalls={live.toolCalls}
              policy={live.policy}
              audit={live.audit}
              logs={live.logs}
              connectionTests={live.connectionTests}
              onDecideApproval={live.decideApproval}
              onTestClient={live.testClientConnection}
              onRotateClientToken={live.rotateClientToken}
              onUpdateClientStatus={live.updateClientStatus}
              onOpenLocation={live.openConfigLocation}
              onReadResource={live.readResource}
              onCancelToolCall={live.cancelToolCall}
              onScanAndSync={(opts) =>
                opts?.elevatedScan ? live.startInventoryScan({ elevatedScan: true }) : live.syncInventory()
              }
              onCancelScan={live.cancelInventoryScan}
            />
          )}
        </main>
      </div>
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
