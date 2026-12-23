import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Activity,
  Archive,
  Cpu,
  FileText,
  FolderTree,
  HardDrive,
  LayoutDashboard,
  Lock,
  Menu,
  Network,
  Plug,
  RefreshCw,
  ScrollText,
  Sliders,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';
import { ThemeToggle } from '../../components/ThemeToggle';
import { usePreview } from '../../services/PreviewContext';
import { BRAND } from '../../config/brand';

export interface DashboardNavItem {
  id: string;
  label: string;
  group: 'Monitor' | 'Orchestrate' | 'System';
  icon: typeof LayoutDashboard;
}

export const DASHBOARD_NAV: DashboardNavItem[] = [
  { id: 'overview', label: 'Overview', group: 'Monitor', icon: LayoutDashboard },
  { id: 'system', label: 'System discovery', group: 'Monitor', icon: Cpu },
  { id: 'storage', label: 'Drives & storage', group: 'Monitor', icon: HardDrive },
  { id: 'filesystem', label: 'Filesystem explorer', group: 'Monitor', icon: FolderTree },
  { id: 'terminals', label: 'Terminal sessions', group: 'Orchestrate', icon: Terminal },
  { id: 'mcp-connections', label: 'MCP connections', group: 'Orchestrate', icon: Plug },
  { id: 'tools', label: 'MCP tool registry', group: 'Orchestrate', icon: Wrench },
  { id: 'clients', label: 'AI client connections', group: 'Orchestrate', icon: Network },
  { id: 'processes', label: 'Process & PID manager', group: 'Orchestrate', icon: Activity },
  { id: 'activity', label: 'Tool-call activity', group: 'Orchestrate', icon: ScrollText },
  { id: 'security', label: 'Security & permissions', group: 'System', icon: Lock },
  { id: 'network', label: 'Network & tunnel', group: 'System', icon: Network },
  { id: 'configuration', label: 'Configuration', group: 'System', icon: Sliders },
  { id: 'logs', label: 'Logs & diagnostics', group: 'System', icon: FileText },
  { id: 'updates', label: 'Updates & maintenance', group: 'System', icon: RefreshCw },
  { id: 'backup', label: 'Backup & uninstall', group: 'System', icon: Archive },
];

const GROUPS: DashboardNavItem['group'][] = ['Monitor', 'Orchestrate', 'System'];

export function DashboardLayout({
  activeSection,
  children,
}: {
  activeSection: string;
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
    notices,
    dismissNotice,
  } = usePreview();

  const currentItem = DASHBOARD_NAV.find((i) => i.id === activeSection) ?? DASHBOARD_NAV[0];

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
      ? 'Connected'
      : connectionState === 'reconnecting'
        ? 'Reconnecting'
        : connectionState === 'error'
          ? 'Connection error'
          : 'Offline';

  return (
    <div className="flex min-h-screen bg-surface text-ink">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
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

        <nav className="hl-scroll flex-1 overflow-y-auto px-3 py-4" aria-label="Dashboard sections">
          {GROUPS.map((group) => (
            <div key={group} className="mb-5 last:mb-0">
              <p className="mb-1.5 px-2.5 text-[11px] font-medium text-ink-subtle">{group}</p>
              <div className="space-y-0.5">
                {DASHBOARD_NAV.filter((i) => i.group === group).map(({ id, label, icon: Icon }) => {
                  const to = id === 'overview' ? '/html-dev' : `/html-dev/${id}`;
                  return (
                    <NavLink
                      key={id}
                      to={to}
                      end={id === 'overview'}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                          isActive
                            ? 'bg-accent-soft text-accent'
                            : 'text-ink-muted hover:bg-surface hover:text-ink'
                        }`
                      }
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                      <span className="truncate">{label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-line px-4 py-3 text-[11px] text-ink-subtle">
          <div className="flex items-center justify-between">
            <span>Preview sandbox</span>
            <Link to="/" className="font-medium text-ink-muted hover:text-ink">
              Exit to site
            </Link>
          </div>
          <p className="mt-1 font-mono text-[10px]">
            {BRAND.loopbackHost}:{BRAND.defaultPort} (mock)
          </p>
          <Link
            to="/live"
            className="mt-2 inline-block font-medium text-ink hover:underline"
          >
            Connect live local agent →
          </Link>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-line bg-canvas px-3 sm:gap-4 sm:px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line text-ink-muted hover:text-ink lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-xs text-ink-subtle">
              <span className="hidden whitespace-nowrap sm:inline">Preview</span>
              <span className="hidden sm:inline">/</span>
              <span className="truncate font-display text-sm font-semibold text-ink">
                {currentItem.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 sm:gap-2.5">
            <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${statusTone}`}>
              <span className={`h-2 w-2 rounded-full ${statusDot}`} />
              <span className="hidden sm:inline">{statusLabel}</span>
            </span>

            <select
              aria-label="Simulate connection state"
              value={connectionState}
              onChange={(e) => setConnectionState(e.target.value as typeof connectionState)}
              className="max-w-[116px] rounded-md border border-line bg-surface px-2 py-1.5 text-xs text-ink focus:border-accent focus:outline-none sm:max-w-none sm:px-2.5 sm:py-1"
            >
              <option value="online">Sim: Online</option>
              <option value="reconnecting">Sim: Reconnecting</option>
              <option value="offline">Sim: Offline</option>
              <option value="error">Sim: Error</option>
            </select>

            <ThemeToggle compact />
          </div>
        </header>

        {/* Preview isolation notice bar */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-line bg-surface-subtle px-3 py-1.5 text-[11px] text-ink-muted sm:gap-2 sm:px-4 lg:px-6">
          <span>
            Isolated sample preview — no host files, commands, or AI services are accessed.
          </span>
          <span className="hidden font-mono text-ink-subtle md:inline">
            Closing this tab does not stop the Windows agent
          </span>
        </div>

        {/* Simulated Connection-Loss / Error Banner */}
        {connectionState !== 'online' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-4 py-3 text-xs lg:px-6">
            <div className="flex items-center gap-2.5">
              <span className={`h-2 w-2 shrink-0 rounded-full ${statusDot}`} />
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
                  className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-canvas hover:bg-accent-hover whitespace-nowrap shrink-0"
                >
                  Start simulated agent
                </button>
              ) : (
                <button
                  type="button"
                  onClick={reconnect}
                  className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface whitespace-nowrap shrink-0"
                >
                  Reconnect now
                </button>
              )}
            </div>
          </div>
        )}

        {/* Toast Notices */}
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

        {/* Viewport Content */}
        <main className="mx-auto w-full max-w-[1400px] min-w-0 flex-1 p-3 sm:p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
