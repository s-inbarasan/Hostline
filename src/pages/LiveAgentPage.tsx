import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, Menu, Monitor, PanelLeftClose, PanelLeftOpen, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { BackButton } from '../components/BackButton';
import { BrandLogo } from '../components/BrandLogo';
import { CodeBlock } from '../components/CodeBlock';
import { LiveMonitorConsole } from '../components/LiveMonitorConsole';
import { ScanSyncBanner, ScanSyncHeaderControl } from '../components/ScanSyncBar';
import { ServiceIcon } from '../components/ServiceIcon';
import { ThemeToggle } from '../components/ThemeToggle';
import { BRAND } from '../config/brand';
import { LiveAgentProvider, useLiveAgent } from '../services/LiveAgentContext';
import { useGsapMotion } from '../utils/gsapMotion';
import { useViewportProfile } from '../utils/useViewportProfile';
import {
  UNIFIED_NAV_ITEMS,
  UnifiedDashboardViews,
  type UnifiedSectionId,
} from './dashboard/UnifiedDashboardViews';

function LiveAgentConsoleInner() {
  const live = useLiveAgent();
  const [urlInput, setUrlInput] = useState(live.baseUrl);
  const [pairingCodeInput, setPairingCodeInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [csrfInput, setCsrfInput] = useState('');
  const [showAdvancedAuth, setShowAdvancedAuth] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [activeSection, setActiveSection] = useState<UnifiedSectionId>('home');
  const [viewMode, setViewMode] = useState<'monitor' | 'workspace'>('monitor');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('hostline.sidebarCollapsed') === 'true';
    } catch {
      return false;
    }
  });
  const authPanelRef = useRef<HTMLDivElement | null>(null);
  const viewport = useViewportProfile();

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('hostline.sidebarCollapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const isOnline = live.connectionState === 'online';
  useGsapMotion(authPanelRef, [isOnline]);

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

  const handlePair = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    try {
      await live.pairWithCode({ baseUrl: urlInput, code: pairingCodeInput });
    } finally {
      setConnecting(false);
    }
  };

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
          id="live-dashboard-sidebar"
          className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-line bg-canvas transition-[width,transform] duration-200 ease-out lg:static lg:translate-x-0 ${
            sidebarCollapsed ? 'lg:w-[68px]' : 'lg:w-64'
          } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
        >
          <div
            className={`flex h-14 items-center border-b border-line ${
              sidebarCollapsed ? 'justify-between px-4 lg:justify-center lg:px-0' : 'justify-between px-4'
            }`}
          >
            {sidebarCollapsed ? (
              <>
                <Link to="/" className="shrink-0 lg:hidden">
                  <BrandLogo size="sm" />
                </Link>
                <button
                  type="button"
                  onClick={toggleSidebarCollapsed}
                  title="Expand sidebar"
                  aria-label="Expand sidebar"
                  className="group relative hidden h-9 w-9 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface hover:text-ink lg:inline-flex"
                >
                  <span className="inline-flex items-center justify-center transition-opacity duration-150 group-hover:opacity-0">
                    <BrandLogo size="sm" showWordmark={false} />
                  </span>
                  <PanelLeftOpen
                    className="pointer-events-none absolute h-4 w-4 opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                    strokeWidth={1.75}
                  />
                </button>
              </>
            ) : (
              <>
                <Link to="/" className="shrink-0">
                  <BrandLogo size="sm" />
                </Link>
                <button
                  type="button"
                  onClick={toggleSidebarCollapsed}
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                  className="hidden h-8 w-8 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface hover:text-ink lg:inline-flex"
                >
                  <PanelLeftClose className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="rounded p-1 text-ink-muted hover:bg-surface lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav
            className={`hl-scroll flex-1 overflow-y-auto py-4 ${sidebarCollapsed ? 'px-3 lg:px-2' : 'px-3'}`}
            aria-label="Live workspace sections"
          >
            <p className={`mb-2 px-2.5 text-[11px] font-medium text-ink-subtle ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              Workspace
            </p>
            <div className="space-y-1">
              {UNIFIED_NAV_ITEMS.map(({ id, label, subtitle, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  title={sidebarCollapsed ? label : undefined}
                  aria-label={label}
                  onClick={() => {
                    setActiveSection(id);
                    setViewMode('workspace');
                    setSidebarOpen(false);
                  }}
                  className={`flex w-full items-center rounded-md text-left text-xs transition-colors ${
                    sidebarCollapsed
                      ? 'gap-2.5 px-2.5 py-2 lg:mx-auto lg:h-10 lg:w-10 lg:justify-center lg:gap-0 lg:px-0 lg:py-0'
                      : 'items-start gap-2.5 px-2.5 py-2'
                  } ${
                    viewMode === 'workspace' && activeSection === id
                      ? 'bg-accent-soft text-accent font-medium'
                      : 'text-ink-muted hover:bg-surface hover:text-ink'
                  }`}
                >
                  <Icon
                    className={`shrink-0 ${sidebarCollapsed ? 'h-3.5 w-3.5 lg:h-[18px] lg:w-[18px]' : 'mt-0.5 h-3.5 w-3.5'}`}
                    strokeWidth={1.75}
                  />
                  <div className={`min-w-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                    <p className="truncate leading-tight">{label}</p>
                    <p className="truncate text-[10px] font-normal text-ink-subtle">{subtitle}</p>
                  </div>
                </button>
              ))}
            </div>
          </nav>

          <div
            className={`border-t border-line py-3 text-[11px] text-ink-subtle ${
              sidebarCollapsed ? 'px-4 lg:flex lg:flex-col lg:items-center lg:gap-2.5 lg:px-2' : 'px-4'
            }`}
          >
            <div className={`flex items-center justify-between ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              <span>Live Windows agent</span>
              <Link to="/" className="hl-link-glide font-medium text-ink-muted hover:text-ink">
                Exit to site
              </Link>
            </div>
            <p className={`mt-1 truncate font-mono text-[10px] ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{live.baseUrl}</p>
            <Link
              to="/html-dev"
              className={`hl-link-glide mt-2 inline-flex font-medium text-ink-muted hover:text-ink ${sidebarCollapsed ? 'lg:hidden' : ''}`}
            >
              Switch to sample preview →
            </Link>
            <div
              className={`mt-3 flex items-center gap-3 border-t border-line pt-2.5 ${
                sidebarCollapsed ? 'lg:mt-0 lg:flex-col lg:gap-2 lg:border-t-0 lg:pt-0' : ''
              }`}
            >
              <a
                href={BRAND.repositoryUrl}
                target="_blank"
                rel="noreferrer"
                title="GitHub"
                aria-label="GitHub"
                className="hl-link-glide inline-flex items-center gap-1.5 text-[11px] hover:text-ink"
              >
                <ServiceIcon name="github" size={14} />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>GitHub</span>
              </a>
              <a
                href={BRAND.supportUrl}
                target="_blank"
                rel="noreferrer"
                title="Buy me a coffee"
                aria-label="Buy me a coffee"
                className="hl-link-glide inline-flex items-center gap-1.5 text-[11px] hover:text-ink"
              >
                <ServiceIcon name="buymeacoffee" size={14} />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Coffee</span>
              </a>
            </div>
          </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-line bg-canvas px-3 sm:gap-3 sm:px-5 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {isOnline ? (
              <button
                type="button"
                onClick={() => setSidebarOpen((open) => !open)}
                aria-expanded={sidebarOpen}
                aria-controls="live-dashboard-sidebar"
                aria-label="Toggle navigation menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line text-ink-muted hover:text-ink lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
            ) : (
              <Link to="/" className="shrink-0">
                <BrandLogo size="sm" />
              </Link>
            )}
            <BackButton fallbackTo="/" label={viewport.isMobile ? '' : 'Back'} />
            <span className="hidden text-xs text-ink-subtle sm:inline">Live agent</span>
            <span className="hidden text-xs text-ink-subtle sm:inline">/</span>
            <span className="truncate font-display text-sm font-semibold text-ink">
              {isOnline ? (viewMode === 'monitor' ? 'Monitoring Console' : currentNav.label) : 'Monitoring Console'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            {isOnline && (
              <div className="hidden items-center rounded-md border border-line bg-surface p-0.5 sm:inline-flex" role="tablist" aria-label="Live console view mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'monitor'}
                  onClick={() => setViewMode('monitor')}
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    viewMode === 'monitor' ? 'bg-canvas text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Monitor className="h-3 w-3" />
                  Monitor
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'workspace'}
                  onClick={() => setViewMode('workspace')}
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    viewMode === 'workspace' ? 'bg-canvas text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  Workspace
                </button>
              </div>
            )}

            {isOnline && (
              <ScanSyncHeaderControl
                inventory={live.inventory}
                onScanAndSync={() => live.syncInventory()}
                onCancelScan={() => live.cancelInventoryScan()}
              />
            )}

            <div className="hidden items-center gap-2.5 text-[11px] font-medium text-ink-muted xl:inline-flex whitespace-nowrap">
              <span className="inline-flex items-center gap-1">
                <span className={`h-1.5 w-1.5 rounded-full ${
                  live.connectionState === 'online'
                    ? 'bg-status-ok'
                    : live.connectionState === 'reconnecting'
                      ? 'bg-status-warn'
                      : 'bg-status-err'
                }`} />
                MCP: {live.connectionState === 'online' ? 'Running' : live.connectionState === 'reconnecting' ? 'Reconnecting' : 'Offline'}
              </span>
              {isOnline && (
                <>
                  <span className="text-line-strong">|</span>
                  <span className="inline-flex items-center gap-1">
                    <span className={`h-1.5 w-1.5 rounded-full ${
                      live.network?.tunnelEnabled && live.network?.tunnelReachable !== false
                        ? 'bg-status-ok'
                        : live.network?.tunnelStatus === 'failed'
                          ? 'bg-status-err'
                          : 'bg-ink-subtle'
                    }`} />
                    Tunnel: {live.network?.tunnelEnabled && live.network?.tunnelReachable !== false
                      ? 'Active'
                      : live.network?.tunnelStatus === 'failed'
                        ? 'Failed'
                        : 'Off'}
                  </span>
                </>
              )}
            </div>

            {isOnline && (
              <>
                <button
                  type="button"
                  onClick={() => void live.refreshAll()}
                  className="hl-btn-secondary hl-btn-sm"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={live.disconnect}
                  className="hl-btn-secondary hl-btn-sm"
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
                className="hl-card flex items-start justify-between gap-3 rounded-md border border-line-strong bg-canvas px-3.5 py-2.5 text-xs shadow-lg"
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

        <main className="mx-auto w-full max-w-[1680px] min-w-0 flex-1 p-3 sm:p-5 lg:p-8">
          {!isOnline ? (
            <div ref={authPanelRef} className="mx-auto max-w-3xl space-y-6">
              {/* Honest 3-layer offline status summary */}
              <div className="grid gap-3 sm:grid-cols-3" aria-label="Offline connection layers">
                <div className="rounded-lg border border-line bg-canvas p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-ink">Local MCP Service</span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-status-err">
                      <span className="h-1.5 w-1.5 rounded-full bg-status-err" />
                      Not paired
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-subtle">{BRAND.loopbackHost}:{BRAND.defaultPort}</p>
                </div>
                <div className="rounded-lg border border-line bg-canvas p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-ink">HTTPS Tunnel</span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-ink-muted">
                      <span className="h-1.5 w-1.5 rounded-full bg-ink-subtle" />
                      Unavailable
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-subtle">Requires running local agent</p>
                </div>
                <div className="rounded-lg border border-line bg-canvas p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-ink">External AI Clients</span>
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-ink-muted">
                      <span className="h-1.5 w-1.5 rounded-full bg-ink-subtle" />
                      Unmonitored
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-subtle">Pair below to inspect live activity</p>
                </div>
              </div>

              <section data-gsap="hero" className="hl-card rounded-lg border border-line bg-canvas p-5 sm:p-6">
                <h1 className="font-display text-lg font-semibold text-ink">
                  Connect to your local Hostline agent
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                  This monitoring console connects directly to <code className="font-mono">{BRAND.loopbackHost}:{BRAND.defaultPort}</code> over authenticated HTTP and SSE. No sample data is shown when offline. Pairing codes unlock this browser only — external AI clients use separate scoped Bearer tokens managed inside Connections.
                </p>

                {live.lastError && (
                  <div className="mt-4 rounded-md border border-line-strong bg-surface p-3 text-xs leading-relaxed text-status-err">
                    <p>{live.lastError}</p>
                    <p className="mt-1.5 text-ink-muted">
                      Tip: If your browser blocked a Local Network Access prompt from the public website, open{' '}
                      <code className="font-mono text-ink">http://{BRAND.loopbackHost}:{BRAND.defaultPort}/live</code>{' '}
                      directly from the Desktop Controller (option 2).
                    </p>
                  </div>
                )}

                {/* Primary beginner-friendly one-time pairing flow */}
                <form onSubmit={handlePair} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-ink" htmlFor="hl-agent-url">
                      Local agent address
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
                    <label className="block text-xs font-medium text-ink" htmlFor="hl-pairing-code">
                      One-time pairing code
                    </label>
                    <input
                      id="hl-pairing-code"
                      type="text"
                      required
                      autoComplete="off"
                      value={pairingCodeInput}
                      onChange={(e) => setPairingCodeInput(e.target.value.toUpperCase())}
                      placeholder="XXXX-XXXX (from Controller option 4: AI Connections)"
                      className="mt-1.5 w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-sm tracking-widest text-ink focus:border-accent focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-ink-muted">
                      Pairing codes work once and expire after 5 minutes. Your DPAPI vault stays sealed.
                    </p>
                  </div>

                  <div
                    className={`flex gap-3 pt-1 ${
                      viewport.buttonLayout === 'stack'
                        ? 'flex-col'
                        : 'flex-row flex-wrap items-center'
                    }`}
                  >
                    <button
                      type="submit"
                      disabled={connecting}
                      className={`hl-btn-primary ${
                        viewport.buttonLayout === 'stack' ? 'w-full' : 'w-auto'
                      }`}
                    >
                      {connecting ? 'Pairing...' : 'Pair and open dashboard'}
                    </button>
                    <Link
                      to="/html-dev"
                      className={`hl-btn-secondary ${
                        viewport.buttonLayout === 'stack' ? 'w-full' : 'w-auto'
                      }`}
                    >
                      Open sample preview
                    </Link>
                  </div>
                </form>

                {/* Expandable advanced token sign-in */}
                <div className="mt-5 border-t border-line pt-4">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedAuth((v) => !v)}
                    aria-expanded={showAdvancedAuth}
                    className="text-xs font-medium text-ink-muted hover:text-ink"
                  >
                    {showAdvancedAuth ? 'Hide advanced token sign-in' : 'Advanced: sign in with Operator & CSRF tokens'}
                  </button>

                  {showAdvancedAuth && (
                    <form onSubmit={handleConnect} className="mt-4 space-y-3">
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
                          placeholder="From --reveal-vault in Hostline Controller Maintenance"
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
                          placeholder="From --reveal-vault in Hostline Controller Maintenance"
                          className="mt-1.5 w-full rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs text-ink focus:border-accent focus:outline-none"
                        />
                      </div>

                      <button type="submit" disabled={connecting} className="hl-btn-secondary hl-btn-sm">
                        {connecting ? 'Connecting...' : 'Connect with tokens'}
                      </button>
                    </form>
                  )}
                </div>
              </section>

              <section data-gsap="reveal" className="hl-card space-y-3 rounded-lg border border-line bg-canvas p-5">
                <h2 className="font-display text-sm font-semibold text-ink">
                  Start Hostline on Windows
                </h2>
                <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-ink-muted">
                  <li>Double-click the <strong className="text-ink">Hostline</strong> shortcut on your Desktop.</li>
                  <li>Choose <strong className="text-ink">1. Start Hostline</strong> to launch the background agent on your PC.</li>
                  <li>Choose <strong className="text-ink">2. Open Dashboard</strong> to open the local dashboard directly (no internet required).</li>
                  <li>Choose <strong className="text-ink">4. AI Connections</strong> to generate a one-time pairing code and enter it above.</li>
                </ol>
                <CodeBlock
                  label="cmd.exe (optional)"
                  language="bash"
                  code={`node "%LOCALAPPDATA%\\Hostline\\source\\agent\\hostline-agent.mjs" --data-dir "%LOCALAPPDATA%\\Hostline" --create-pairing-code`}
                />
              </section>
            </div>
          ) : viewMode === 'monitor' ? (
            <LiveMonitorConsole
              baseUrl={live.baseUrl}
              identity={live.identity}
              system={live.system}
              network={live.network}
              clients={live.clients}
              tools={live.tools}
              toolCalls={live.toolCalls}
              logs={live.logs}
              connectionTests={live.connectionTests}
              onRefresh={live.refreshAll}
              onStartTunnel={live.startTunnel}
              onStopTunnel={live.stopTunnel}
              onCheckTunnel={live.checkTunnel}
              onClearLogs={live.clearLogs}
              onTestClient={live.testClientConnection}
              onOpenWorkspaceSection={(section) => {
                setActiveSection(section);
                setViewMode('workspace');
              }}
            />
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
              network={live.network}
              roots={live.roots}
              processes={live.processes}
              audit={live.audit}
              logs={live.logs}
              connectionTests={live.connectionTests}
              configJson={live.configJson}
              onDecideApproval={live.decideApproval}
              onTestClient={live.testClientConnection}
              onCreateClient={live.createClient}
              onRotateClientToken={live.rotateClientToken}
              onUpdateClientStatus={live.updateClientStatus}
              onOpenLocation={live.openConfigLocation}
              onPickFolder={live.pickFolder}
              onReadResource={live.readResource}
              onBrowseDirectory={live.browseDirectory}
              onCancelToolCall={live.cancelToolCall}
              onScanAndSync={(opts) =>
                opts?.elevatedScan ? live.startInventoryScan({ elevatedScan: true }) : live.syncInventory()
              }
              onCancelScan={live.cancelInventoryScan}
              onAddRoot={live.addRoot}
              onRemoveRoot={live.removeRoot}
              onToggleRootAccess={live.toggleRootAccess}
              onToggleRootDelete={live.toggleRootDelete}
              onTerminateProcess={live.terminateProcess}
              onUpdatePolicy={live.updatePolicy}
              onUpdateNetwork={live.updateNetwork}
              onStartTunnel={live.startTunnel}
              onStopTunnel={live.stopTunnel}
              onSaveConfigJson={live.saveConfigJson}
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
