import { useState } from 'react';
import { Search } from 'lucide-react';
import { usePreview } from '../../../services/PreviewContext';
import { formatClockTime } from '../../../utils/format';

export function ActivitySection() {
  const { toolCalls, clients, cancelToolCall } = usePreview();
  const [clientFilter, setClientFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const filtered = toolCalls.filter((tc) => {
    if (clientFilter !== 'all' && tc.clientId !== clientFilter) return false;
    if (statusFilter !== 'all' && tc.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      tc.toolName.toLowerCase().includes(q) ||
      tc.requestId.toLowerCase().includes(q) ||
      tc.argumentsSummary.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-semibold text-ink">Tool-call activity</h1>
        <p className="mt-0.5 text-xs text-ink-muted">
          Correlated timeline of MCP requests, execution duration, policy denials, and cancellation state.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
        <div className="relative col-span-2 sm:w-auto">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter request ID or tool..."
            className="w-full rounded-md border border-line bg-canvas py-1.5 pr-3 pl-8 text-xs text-ink focus:border-accent focus:outline-none sm:w-56"
          />
        </div>
        <select
          aria-label="Filter by client"
          value={clientFilter}
          onChange={(e) => setClientFilter(e.target.value)}
          className="w-full rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink sm:w-auto"
        >
          <option value="all">All clients</option>
          {clients.map((c) => (
            <option key={c.clientId} value={c.clientId}>{c.displayName}</option>
          ))}
        </select>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink sm:w-auto"
        >
          <option value="all">All statuses</option>
          <option value="running">Running</option>
          <option value="completed">Completed</option>
          <option value="denied">Denied</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-canvas">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-ink-subtle">No tool calls match the active filters.</div>
        ) : (
          filtered.map((tc) => (
            <div key={tc.requestId} className="p-4 text-xs hover:bg-surface/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-ink-subtle tabular-nums">{formatClockTime(tc.timestamp)}</span>
                  <span className="font-mono font-semibold text-ink">{tc.toolName}</span>
                  <span className="text-ink-muted">{tc.clientName}</span>
                  <span className="font-mono text-[11px] text-ink-subtle">{tc.requestId}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`font-medium capitalize ${
                    tc.status === 'completed' ? 'text-status-ok' : tc.status === 'denied' || tc.status === 'error' ? 'text-status-err' : tc.status === 'running' ? 'text-accent' : 'text-ink-muted'
                  }`}>
                    {tc.status}
                  </span>
                  <span className="font-mono text-ink-subtle tabular-nums">
                    {tc.durationMs > 0 ? `${tc.durationMs} ms` : '—'}
                  </span>
                  {tc.status === 'running' && (
                    <button
                      type="button"
                      onClick={() => cancelToolCall(tc.requestId)}
                      className="rounded border border-line bg-canvas px-2 py-0.5 text-[11px] font-medium text-status-err hover:bg-surface"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-1.5 font-mono text-[11px] text-ink-muted break-all">{tc.argumentsSummary}</p>
              {tc.errorMessage && (
                <p className="mt-1.5 font-mono text-[11px] text-status-err">{tc.errorMessage}</p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
