import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BackButton } from '../../components/BackButton';
import { BrandLogo } from '../../components/BrandLogo';
import { ScanSyncBanner, ScanSyncHeaderControl } from '../../components/ScanSyncBar';
import { ServiceIcon } from '../../components/ServiceIcon';
import { ThemeToggle } from '../../components/ThemeToggle';
import { usePreview } from '../../services/PreviewContext';
import { BRAND } from '../../config/brand';
import { useViewportProfile } from '../../utils/useViewportProfile';
import { UNIFIED_NAV_ITEMS, type UnifiedSectionId } from './UnifiedDashboardViews';

export function DashboardLayout({
  activeSection,
  children,
}: {
  activeSection: UnifiedSectionId;
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();
  const viewport = useViewportProfile();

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

  const {
    connectionState,
    setConnectionState,
    reconnect,
    agentRunning,
    startSimulatedAgent,
    inventory,
    startInventoryScan,
    cancelInventoryScan,
    notices,
    dismissNotice,
  } = usePreview();

  const currentItem = UNIFIED_NAV_ITEMS.find((i) => i.id === activeSection) ?? UNIFIED_NAV_ITEMS[0];

  const statusTone =
    connectionState === 'online'
      ? 'text-status-ok'
      : connectionState === 'reconnecting'
        ? 'text-status-warn'
        : 'text-status-err';

  const statusDot =
    connectionState === 'online'
      ? 'bg-status-ok'
      : connectionState === 'reconnecting'
        ? 'bg-status-warn'
        : 'bg-status-err';

  const statusLabel =
    connectionState === 'online'
      ? 'Simulation: Online'
      : connectionState === 'reconnecting'
        ? 'Simulation: Reconnecting'
        : connectionState === 'error'
          ? 'Simulation: Error'
          : 'Simulation: Offline';

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-surface text-ink">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Clean 7-Section Sidebar */}
      <aside
        id="preview-dashboard-sidebar"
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

        <nav className="hl-scroll flex-1 overflow-y-auto px-3 py-4" aria-label="Dashboard sections">
          <p className="mb-2 px-2.5 text-[11px] font-medium text-ink-subtle">Workspace</p>
          <div className="space-y-1">
            {UNIFIED_NAV_ITEMS.map(({ id, label, subtitle, icon: Icon }) => {
              const to = id === 'home' ? '/html-dev' : `/html-dev/${id}`;
              return (
                <NavLink
                  key={id}
                  to={to}
                  end={id === 'home'}
                  onClick={() => setSidebarOpen(false)}
                  className={() =>
                    `flex items-start gap-2.5 rounded-md px-2.5 py-2 text-xs transition-colors ${
                      activeSection === id
                        ? 'bg-accent-soft text-accent font-medium'
                        : 'text-ink-muted hover:bg-surface hover:text-ink'
                    }`
                  }
                >
                  <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <div className="min-w-0">
                    <p className="truncate leading-tight">{label}</p>
                    <p className="truncate text-[10px] font-normal text-ink-subtle">{subtitle}</p>
                  </div>
                </NavLink>
              );
            })}
          </div>
        </nav>

        <div className="border-t border-line px-4 py-3 text-[11px] text-ink-subtle">
          <div className="flex items-center justify-between">
            <span>Preview sandbox</span>
            <Link to="/" className="hl-link-glide font-medium text-ink-muted hover:text-ink">
              Exit to site
            </Link>
          </div>
          <p className="mt-1 font-mono text-[10px]">
            {BRAND.loopbackHost}:{BRAND.defaultPort} (sample data)
          </p>
          <Link to="/live" className="hl-link-glide mt-2 inline-flex font-medium text-ink">
            Connect live local agent →
          </Link>
          <div className="mt-3 flex items-center gap-3 border-t border-line pt-2.5">
            <a
              href={BRAND.repositoryUrl}
              target="_blank"
              rel="noreferrer"
              className="hl-link-glide inline-flex items-center gap-1.5 text-[11px] hover:text-ink"
            >
              <ServiceIcon name="github" size={13} />
              <span>GitHub</span>
            </a>
            <a
              href={BRAND.supportUrl}
              target="_blank"
              rel="noreferrer"
              className="hl-link-glide inline-flex items-center gap-1.5 text-[11px] hover:text-ink"
            >
              <ServiceIcon name="buymeacoffee" size={13} />
              <span>Coffee</span>
            </a>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-1.5 border-b border-line bg-canvas px-2.5 sm:gap-4 sm:px-5 lg:px-8">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-expanded={sidebarOpen}
              aria-controls="preview-dashboard-sidebar"
              aria-label="Toggle navigation menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line text-ink-muted hover:text-ink lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <BackButton fallbackTo="/" label={viewport.isMobile ? '' : 'Back'} />
            <div className="flex min-w-0 items-center gap-2 text-xs text-ink-subtle">
              <span className="hidden whitespace-nowrap sm:inline">Preview</span>
              <span className="hidden sm:inline">/</span>
              <span className="truncate font-display text-[13px] font-semibold text-ink sm:text-sm">
                {currentItem.label}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <ScanSyncHeaderControl
              inventory={inventory}
              disabled={connectionState !== 'online' || !agentRunning}
              onScanAndSync={() => startInventoryScan()}
              onCancelScan={cancelInventoryScan}
            />

            <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${statusTone}`}>
              <span className={`h-2 w-2 rounded-[2px] ${statusDot}`} />
              <span className="hidden md:inline">{statusLabel}</span>
            </span>

            <select
              aria-label="Simulate connection state"
              value={connectionState}
              onChange={(e) => setConnectionState(e.target.value as typeof connectionState)}
              className="max-w-[84px] rounded-md border border-line bg-surface px-1.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none sm:max-w-none sm:px-2.5"
            >
              <option value="online">Sim: Online</option>
              <option value="reconnecting">Sim: Reconnecting</option>
              <option value="offline">Sim: Offline</option>
              <option value="error">Sim: Error</option>
            </select>

            <ThemeToggle compact />
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-line bg-surface-subtle px-3 py-1.5 text-[11px] text-ink-muted sm:gap-2 sm:px-4 lg:px-6">
          <span>
            Isolated sample preview — no host files, commands, or AI services are accessed.
          </span>
          <span className="hidden font-mono text-ink-subtle md:inline">
            Closing this tab does not stop the Windows agent
          </span>
        </div>

        <ScanSyncBanner
          inventory={inventory}
          onScanAndSync={() => startInventoryScan()}
          onElevatedScan={() => startInventoryScan({ elevatedScan: true })}
          onOpenToolsTab={() => navigate('/html-dev/tools')}
        />

        {connectionState !== 'online' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-4 py-3 text-xs lg:px-6">
            <div className="flex items-center gap-2.5">
              <span className={`h-2 w-2 shrink-0 rounded-[2px] ${statusDot}`} />
              <span className="font-medium text-ink">
                {connectionState === 'reconnecting'
                  ? 'Reconnecting to simulated local agent on 127.0.0.1:48721...'
                  : connectionState === 'error'
                    ? 'Simulated transport error (SSE frame rejected).'
                    : agentRunning
                      ? 'Dashboard disconnected from simulated agent. Last cached view remains visible.'
                      : 'Simulated background agent is stopped.'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {!agentRunning ? (
                <button
                  type="button"
                  onClick={startSimulatedAgent}
                  className="hl-btn-primary hl-btn-sm"
                >
                  Start simulated agent
                </button>
              ) : (
                <button
                  type="button"
                  onClick={reconnect}
                  className="hl-btn-secondary hl-btn-sm"
                >
                  Reconnect now
                </button>
              )}
            </div>
          </div>
        )}

        {notices.length > 0 && (
          <div className="fixed inset-x-3 bottom-3 z-50 flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-full sm:max-w-sm">
            {notices.map((n) => (
              <div
                key={n.id}
                className="hl-card flex items-start justify-between gap-3 rounded-md border border-line-strong bg-canvas px-3.5 py-2.5 text-xs shadow-lg"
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

        <main className="mx-auto w-full max-w-[1680px] min-w-0 flex-1 p-3 sm:p-5 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
