import { useMemo, useState } from 'react';
import { ArrowUpDown, Search } from 'lucide-react';
import { usePreview } from '../../../services/PreviewContext';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { formatBytes } from '../../../utils/format';

type SortKey = 'pid' | 'name' | 'cpuPercent' | 'memoryBytes';

export function ProcessesSection() {
  const { processes, terminateProcess } = usePreview();
  const [search, setSearch] = useState('');
  const [managedOnly, setManagedOnly] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('cpuPercent');
  const [sortDesc, setSortDesc] = useState(true);
  const [selectedPid, setSelectedPid] = useState<number | null>(processes[0]?.pid ?? null);
  const [confirmPid, setConfirmPid] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...processes]
      .filter((p) => {
        if (managedOnly && !p.managedByHostline) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          String(p.pid).includes(q) ||
          p.commandLine.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const dir = sortDesc ? -1 : 1;
        if (sortKey === 'name') return a.name.localeCompare(b.name) * dir;
        return (a[sortKey] - b[sortKey]) * dir;
      });
  }, [processes, search, managedOnly, sortKey, sortDesc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDesc((d) => !d);
    else {
      setSortKey(key);
      setSortDesc(key !== 'name');
    }
  };

  const selected = processes.find((p) => p.pid === selectedPid) ?? null;
  const targetConfirm = processes.find((p) => p.pid === confirmPid) ?? null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-semibold text-ink">Process &amp; PID manager</h1>
        <p className="mt-0.5 text-xs text-ink-muted">
          Inspect running processes and manage Hostline-owned child PIDs. Termination always requires confirmation.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
          <div className="relative w-full sm:w-auto">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, PID, command..."
              className="w-full rounded-md border border-line bg-canvas py-1.5 pr-3 pl-8 text-xs text-ink focus:border-accent focus:outline-none sm:w-60"
            />
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink-muted">
            <input
              type="checkbox"
              checked={managedOnly}
              onChange={(e) => setManagedOnly(e.target.checked)}
              className="rounded border-line accent-accent"
            />
            <span>Hostline-managed only</span>
          </label>
        </div>
        <span className="font-mono text-xs text-ink-subtle tabular-nums">
          {filtered.length} processes
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-lg border border-line bg-canvas lg:col-span-8">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-line bg-surface text-ink-subtle">
                <tr>
                  <th className="px-4 py-2.5 font-medium">
                    <button type="button" onClick={() => toggleSort('pid')} className="inline-flex items-center gap-1 hover:text-ink">
                      PID <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 font-medium">
                    <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 hover:text-ink">
                      Process <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    <button type="button" onClick={() => toggleSort('cpuPercent')} className="inline-flex items-center gap-1 hover:text-ink">
                      CPU <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    <button type="button" onClick={() => toggleSort('memoryBytes')} className="inline-flex items-center gap-1 hover:text-ink">
                      Memory <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 font-medium">Ownership</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((p) => (
                  <tr
                    key={p.pid}
                    onClick={() => setSelectedPid(p.pid)}
                    className={`cursor-pointer hover:bg-surface/60 ${selectedPid === p.pid ? 'bg-accent-soft/60' : ''}`}
                  >
                    <td className="px-4 py-2.5 font-mono text-ink-subtle tabular-nums">{p.pid}</td>
                    <td className="px-4 py-2.5 font-mono font-medium text-ink">{p.name}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">{p.cpuPercent.toFixed(1)}%</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-muted">{formatBytes(p.memoryBytes)}</td>
                    <td className="px-4 py-2.5 text-ink-muted">{p.managedByHostline ? 'Hostline child' : 'Host OS'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-lg border border-line bg-canvas p-5 lg:col-span-4">
          {selected ? (
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">{selected.name}</h2>
              <p className="font-mono text-xs text-ink-subtle">PID {selected.pid} · PPID {selected.ppid}</p>

              <dl className="mt-4 divide-y divide-line text-xs">
                {[
                  ['Status', selected.status],
                  ['User', selected.user],
                  ['Threads', String(selected.threads)],
                  ['CPU', `${selected.cpuPercent.toFixed(1)}%`],
                  ['Memory', formatBytes(selected.memoryBytes)],
                  ['Owner client', selected.ownerClientId ?? 'None'],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between py-2">
                    <dt className="text-ink-subtle">{k}</dt>
                    <dd className="font-mono text-ink tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-4">
                <p className="text-[11px] text-ink-subtle">Command line</p>
                <p className="mt-1 break-all rounded border border-line bg-surface p-2.5 font-mono text-[11px] text-ink">
                  {selected.commandLine}
                </p>
              </div>

              <div className="mt-5">
                {selected.managedByHostline ? (
                  <button
                    type="button"
                    onClick={() => setConfirmPid(selected.pid)}
                    className="w-full rounded-md border border-status-err/40 bg-status-err/10 px-3 py-2 text-xs font-medium text-status-err hover:bg-status-err/15"
                  >
                    Stop managed process (PID {selected.pid})
                  </button>
                ) : (
                  <p className="text-[11px] leading-relaxed text-ink-subtle">
                    Host OS processes not spawned by Hostline are protected from termination in default policy.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-ink-subtle">Select a process row to inspect details.</p>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(targetConfirm)}
        title="Terminate simulated process?"
        description="A graceful stop followed by forced termination would be dispatched to this Hostline-owned PID."
        detailText={targetConfirm ? `PID ${targetConfirm.pid} — ${targetConfirm.commandLine}` : undefined}
        confirmLabel="Terminate PID"
        destructive
        onCancel={() => setConfirmPid(null)}
        onConfirm={() => {
          if (targetConfirm) terminateProcess(targetConfirm.pid);
          setConfirmPid(null);
        }}
      />
    </div>
  );
}
