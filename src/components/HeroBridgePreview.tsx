import { useState } from 'react';
import { Check, Folder, Terminal, X } from 'lucide-react';
import { ServiceIcon } from './ServiceIcon';
import { BRAND } from '../config/brand';

export interface DemoClientState {
  id: string;
  icon: string;
  name: string;
  folder: string;
  requestTitle: string;
  requestDetail: string;
  kind: 'file' | 'command';
  scope: string;
}

export const DEMO_CLIENTS: DemoClientState[] = [
  {
    id: 'claude',
    icon: 'claude',
    name: 'Claude',
    folder: 'C:\\Projects\\storefront',
    requestTitle: 'Update src/header.tsx',
    requestDetail: 'Proposes modifying 14 lines inside the approved storefront directory.',
    kind: 'file',
    scope: 'Files + confirm shell',
  },
  {
    id: 'chatgpt',
    icon: 'chatgpt',
    name: 'ChatGPT',
    folder: 'C:\\Projects\\api-docs',
    requestTitle: 'Read README.md',
    requestDetail: 'Requests read-only access inside the shared api-docs directory.',
    kind: 'file',
    scope: 'Read-only workspace',
  },
  {
    id: 'codex',
    icon: 'codex',
    name: 'Codex',
    folder: 'C:\\Projects\\backend',
    requestTitle: 'Run npm test',
    requestDetail: 'Requests confirmation to execute the local project test suite.',
    kind: 'command',
    scope: 'Scripts with approval',
  },
  {
    id: 'antigravity',
    icon: 'antigravity',
    name: 'Antigravity',
    folder: 'C:\\Projects\\agent-tools',
    requestTitle: 'List workspace files',
    requestDetail: 'Inspects project directory structure inside the allowlisted path.',
    kind: 'file',
    scope: 'Approved root only',
  },
];

interface HeroBridgePreviewProps {
  selectedId?: string;
  onSelectClient?: (id: string) => void;
}

export function HeroBridgePreview({
  selectedId: controlledId,
  onSelectClient,
}: HeroBridgePreviewProps) {
  const [internalId, setInternalId] = useState<string>('claude');
  const [decisions, setDecisions] = useState<Record<string, 'pending' | 'allowed' | 'denied'>>({});

  const selectedId = controlledId ?? internalId;
  const selectClient = (id: string) => {
    setInternalId(id);
    onSelectClient?.(id);
  };

  const active = DEMO_CLIENTS.find((c) => c.id === selectedId) ?? DEMO_CLIENTS[0];
  const decision = decisions[active.id] ?? 'pending';

  const setDecision = (status: 'allowed' | 'denied' | 'pending') => {
    setDecisions((prev) => ({ ...prev, [active.id]: status }));
  };

  return (
    <div className="hl-card mx-auto w-full overflow-hidden rounded-2xl border border-line bg-canvas/95 shadow-lg dark:border-[#242936] dark:bg-[#0d1016]/95">
      {/* Dock Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5 dark:border-[#1e2330]">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-xs font-medium text-ink">{BRAND.name} Gatekeeper</span>
          <span className="text-ink-subtle" aria-hidden="true">/</span>
          <span className="font-mono text-[11px] text-ink-muted">
            {BRAND.loopbackHost}:{BRAND.defaultPort}
          </span>
        </div>
        <span className="font-mono text-[11px] text-ink-subtle">{active.scope}</span>
      </div>

      {/* Assistant Switcher Row */}
      <div className="border-b border-line bg-surface/70 px-3 py-2.5 sm:px-4 dark:border-[#1e2330] dark:bg-[#090b10]">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {DEMO_CLIENTS.map((client) => {
            const isSelected = client.id === active.id;
            return (
              <button
                key={client.id}
                type="button"
                onClick={() => selectClient(client.id)}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-all duration-150 ${
                  isSelected
                    ? 'border-line-strong bg-canvas text-ink shadow-xs dark:border-[#343c4e] dark:bg-[#151923]'
                    : 'border-transparent bg-transparent text-ink-muted hover:bg-canvas/60 hover:text-ink dark:hover:bg-[#12161f]'
                }`}
              >
                <ServiceIcon name={client.icon} size={14} />
                <span className="truncate">{client.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Request & Folder Inspection Body */}
      <div className="grid gap-4 p-4 sm:p-5 md:grid-cols-12 md:items-stretch">
        <div className="flex flex-col justify-between rounded-xl border border-line bg-surface/80 p-4 md:col-span-5 dark:border-[#1e2330] dark:bg-[#090b10]">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas dark:border-[#252b38] dark:bg-[#12161f]">
              <Folder className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-ink-subtle">Approved boundary</p>
              <p className="mt-1 truncate font-mono text-xs font-medium text-ink">{active.folder}</p>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[11px] text-ink-muted dark:border-[#1d222e]">
            <span>Reparse escape checks</span>
            <span className="font-mono text-ink">Enforced</span>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-line bg-surface/80 p-4 md:col-span-7 dark:border-[#1e2330] dark:bg-[#090b10]">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas dark:border-[#252b38] dark:bg-[#12161f]">
              {active.kind === 'command' ? (
                <Terminal className="h-4 w-4 text-ink" strokeWidth={1.75} />
              ) : (
                <ServiceIcon name={active.icon} size={15} />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink">{active.requestTitle}</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">{active.requestDetail}</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 dark:border-[#1d222e]">
            {decision === 'pending' ? (
              <>
                <span className="text-[11px] text-ink-subtle">Awaiting confirmation</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDecision('denied')}
                    className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink dark:border-[#272d3a] dark:bg-[#131720]"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Deny</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDecision('allowed')}
                    className="inline-flex items-center gap-1 rounded-md bg-[#2563eb] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1d4ed8]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Allow once</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className={`text-xs font-medium ${
                    decision === 'allowed' ? 'text-status-ok' : 'text-status-err'
                  }`}
                >
                  {decision === 'allowed'
                    ? `Allowed once for ${active.name}`
                    : `Blocked locally`}
                </span>
                <button
                  type="button"
                  onClick={() => setDecision('pending')}
                  className="text-[11px] font-medium text-ink-muted underline-offset-2 hover:text-ink hover:underline"
                >
                  Reset
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
