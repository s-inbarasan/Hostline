import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Check, Folder, Lock, Monitor, Users } from 'lucide-react';
import { ServiceIcon } from './ServiceIcon';
import { BRAND } from '../config/brand';

type MiniTab = 'overview' | 'clients' | 'folders' | 'safety';

const MINI_TABS: { id: MiniTab; label: string; icon: typeof Monitor }[] = [
  { id: 'overview', label: 'Overview', icon: Monitor },
  { id: 'clients', label: 'AI Apps', icon: Users },
  { id: 'folders', label: 'Folders', icon: Folder },
  { id: 'safety', label: 'Safety', icon: Lock },
];

export function ConsoleMiniPreview() {
  const [tab, setTab] = useState<MiniTab>('overview');
  const [sharedFolders, setSharedFolders] = useState<Record<string, boolean>>({
    'C:\\Projects\\web-app': true,
    'C:\\Projects\\scripts': true,
    'C:\\Users\\Alex\\Documents': false,
  });

  const toggleFolder = (path: string) => {
    setSharedFolders((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  return (
    <div className="hl-card flex h-full flex-col overflow-hidden rounded-2xl bg-surface shadow-[0_18px_48px_-24px_rgba(14,17,23,0.16)] dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.75)]">
      {/* Window Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-2 font-mono text-xs text-ink-muted">
          <span className="font-medium text-ink">
            {BRAND.loopbackHost}:{BRAND.defaultPort}
          </span>
        </div>
        <Link
          to="/html-dev"
          className="hl-hover-lift inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
        >
          <span>Full preview</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap items-center gap-1 border-b border-line px-3.5 py-2.5 sm:gap-1.5 sm:px-4">
        {MINI_TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 ${
                active
                  ? 'bg-surface-subtle text-ink'
                  : 'text-ink-muted hover:bg-surface-subtle/60 hover:text-ink'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Dynamic Panel Content */}
      <div className="flex-1 p-4 sm:p-6">
        {tab === 'overview' && (
          <div className="space-y-5 sm:space-y-6">
            <div className="grid grid-cols-1 gap-3.5 border-b border-line pb-4 min-[400px]:grid-cols-3 sm:gap-4 sm:pb-5">
              <div>
                <p className="text-[11px] text-ink-subtle">Network bind</p>
                <p className="mt-0.5 font-mono text-xs font-medium text-ink sm:mt-1">{BRAND.loopbackHost}</p>
              </div>
              <div>
                <p className="text-[11px] text-ink-subtle">Allowed folders</p>
                <p className="mt-0.5 font-mono text-xs font-medium text-ink tabular-nums sm:mt-1">
                  {Object.values(sharedFolders).filter(Boolean).length} active
                </p>
              </div>
              <div>
                <p className="text-[11px] text-ink-subtle">Token isolation</p>
                <p className="mt-0.5 font-mono text-xs font-medium text-ink sm:mt-1">Per-assistant</p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-ink-muted">
              Approve project directories, issue independent tokens, and review terminal or file
              requests live inside Chrome without modifying host settings.
            </p>
          </div>
        )}

        {tab === 'clients' && (
          <div className="divide-y divide-line">
            {[
              { icon: 'chatgpt', name: 'ChatGPT', access: 'Read-only workspace' },
              { icon: 'claude', name: 'Claude', access: 'Files + confirm shell' },
              { icon: 'gemini', name: 'Gemini', access: 'Approved folders' },
              { icon: 'codex', name: 'Codex', access: 'Tests & build scripts' },
              { icon: 'antigravity', name: 'Antigravity', access: 'Approved workspace' },
            ].map((c) => (
              <div
                key={c.name}
                className="flex items-center justify-between py-3 first:pt-0 last:pb-0 text-xs"
              >
                <span className="flex items-center gap-3 font-medium text-ink">
                  <ServiceIcon name={c.icon} size={16} />
                  <span>{c.name}</span>
                </span>
                <span className="text-ink-muted">{c.access}</span>
              </div>
            ))}
          </div>
        )}

        {tab === 'folders' && (
          <div className="divide-y divide-line">
            {Object.entries(sharedFolders).map(([path, enabled]) => (
              <button
                key={path}
                type="button"
                onClick={() => toggleFolder(path)}
                className="flex w-full items-center justify-between py-3 first:pt-0 last:pb-0 text-left text-xs transition-opacity hover:opacity-85"
              >
                <span className="truncate font-mono text-ink">{path}</span>
                <span
                  className={`ml-3 inline-flex items-center gap-1 font-mono text-[11px] font-medium ${
                    enabled ? 'text-status-ok' : 'text-ink-subtle'
                  }`}
                >
                  {enabled ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Allowed</span>
                    </>
                  ) : (
                    <span>Blocked</span>
                  )}
                </span>
              </button>
            ))}
          </div>
        )}

        {tab === 'safety' && (
          <div className="divide-y divide-line text-xs">
            {[
              { rule: 'Confirm before deleting files', state: 'On' },
              { rule: 'Block unlisted executables', state: 'On' },
              { rule: 'Disable remote network tunnels', state: 'On' },
              { rule: 'Seal tokens with Windows DPAPI', state: 'Enforced' },
            ].map((item) => (
              <div
                key={item.rule}
                className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
              >
                <span className="text-ink">{item.rule}</span>
                <span className="font-mono text-[11px] font-medium text-status-ok">{item.state}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Summary Footer */}
      <div className="grid grid-cols-3 divide-x divide-line border-t border-line bg-surface-subtle/40">
        <div className="px-3 py-3 sm:px-5 sm:py-3.5">
          <p className="font-mono text-sm font-medium text-ink tabular-nums">7</p>
          <p className="text-[11px] leading-snug text-ink-muted">Workspace views</p>
        </div>
        <div className="px-3 py-3 sm:px-5 sm:py-3.5">
          <p className="font-mono text-sm font-medium text-ink tabular-nums">4</p>
          <p className="text-[11px] leading-snug text-ink-muted">AI clients</p>
        </div>
        <div className="px-3 py-3 sm:px-5 sm:py-3.5">
          <p className="font-mono text-sm font-medium text-ink tabular-nums">Local</p>
          <p className="text-[11px] leading-snug text-ink-muted">Sample sandbox</p>
        </div>
      </div>
    </div>
  );
}
