import { useState } from 'react';
import { RotateCw } from 'lucide-react';
import { usePreview } from '../../../services/PreviewContext';
import { ServiceIcon } from '../../../components/ServiceIcon';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import type { McpToolDefinition } from '../../../../packages/protocol';
import { formatRelativeTime, formatShortDate } from '../../../utils/format';

const ALL_CATEGORIES: McpToolDefinition['category'][] = [
  'filesystem',
  'search',
  'terminal',
  'process',
  'system',
];

export function ClientsSection() {
  const { clients, updateClientStatus, rotateClientToken, toggleClientCategory } = usePreview();
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-semibold text-ink">AI client connections</h1>
        <p className="mt-0.5 text-xs text-ink-muted">
          Each client maintains an independent token, session ID, queue depth, timeout budget, and tool scope.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {clients.map((client) => (
          <div key={client.clientId} className="rounded-lg border border-line bg-canvas p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-surface">
                  <ServiceIcon name={client.iconSlug} size={22} />
                </span>
                <div>
                  <h2 className="font-display text-sm font-semibold text-ink">{client.displayName}</h2>
                  <p className="font-mono text-[11px] text-ink-subtle">
                    {client.sessionId} · {client.transport}
                  </p>
                </div>
              </div>

              <span className={`text-xs font-medium capitalize ${
                client.status === 'connected'
                  ? 'text-status-ok'
                  : client.status === 'revoked'
                    ? 'text-status-err'
                    : client.status === 'paused'
                      ? 'text-status-warn'
                      : 'text-ink-muted'
              }`}>
                {client.status}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-xs sm:grid-cols-4">
              <div>
                <p className="text-ink-subtle">Calls</p>
                <p className="font-mono text-ink tabular-nums">{client.totalCalls}</p>
              </div>
              <div>
                <p className="text-ink-subtle">Queue</p>
                <p className="font-mono text-ink tabular-nums">
                  {client.queueDepth} / {client.maxConcurrentCalls}
                </p>
              </div>
              <div>
                <p className="text-ink-subtle">Timeout</p>
                <p className="font-mono text-ink tabular-nums">{client.timeoutMs / 1000}s</p>
              </div>
              <div>
                <p className="text-ink-subtle">Heartbeat</p>
                <p className="font-mono text-ink tabular-nums">{formatRelativeTime(client.lastHeartbeatAt)}</p>
              </div>
            </div>

            {/* Per-client tool categories */}
            <div className="mt-4 border-t border-line pt-4">
              <p className="text-[11px] font-medium text-ink-subtle">Granted tool categories</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ALL_CATEGORIES.map((cat) => {
                  const granted = client.allowedToolCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleClientCategory(client.clientId, cat)}
                      className={`rounded border px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                        granted
                          ? 'border-accent/40 bg-accent-soft text-accent'
                          : 'border-line bg-surface text-ink-subtle hover:text-ink'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Credentials and lifecycle actions */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs">
              <div className="font-mono text-[11px] text-ink-subtle">
                {client.tokenFingerprint} · expires {formatShortDate(client.tokenExpiresAt)}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => rotateClientToken(client.clientId)}
                  className="inline-flex items-center gap-1 rounded border border-line bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-surface"
                >
                  <RotateCw className="h-3 w-3" />
                  <span>Rotate token</span>
                </button>
                {client.status === 'paused' || client.status === 'revoked' ? (
                  <button
                    type="button"
                    onClick={() => updateClientStatus(client.clientId, 'connected')}
                    className="rounded border border-line bg-canvas px-2.5 py-1 text-[11px] font-medium text-status-ok hover:bg-surface"
                  >
                    Restore
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => updateClientStatus(client.clientId, 'paused')}
                    className="rounded border border-line bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-surface"
                  >
                    Pause
                  </button>
                )}
                {client.status !== 'revoked' && (
                  <button
                    type="button"
                    onClick={() => setRevokeTarget(client.clientId)}
                    className="rounded border border-status-err/30 px-2.5 py-1 text-[11px] font-medium text-status-err hover:bg-status-err/10"
                  >
                    Revoke
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke client credentials?"
        description="The client session token will be invalidated immediately and queued tool calls will stop without affecting other clients."
        detailText={revokeTarget ?? undefined}
        confirmLabel="Revoke token"
        destructive
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => {
          if (revokeTarget) updateClientStatus(revokeTarget, 'revoked');
          setRevokeTarget(null);
        }}
      />
    </div>
  );
}
