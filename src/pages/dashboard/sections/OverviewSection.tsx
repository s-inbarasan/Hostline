import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Play } from 'lucide-react';
import { usePreview } from '../../../services/PreviewContext';
import { PREVIEW_METRICS_SERIES } from '../../../data/previewData';
import { ServiceIcon } from '../../../components/ServiceIcon';
import { formatBytes, formatClockTime, formatUptime } from '../../../utils/format';

export function OverviewSection() {
  const { system, clients, toolCalls, terminals, processes, runSimulatedToolCall, volumes } = usePreview();

  const connectedClients = clients.filter((c) => c.status === 'connected' || c.status === 'idle').length;
  const memPct = Math.round((system.memoryUsedBytes / system.memoryTotalBytes) * 100);
  const totalFreeBytes = volumes.reduce((acc, v) => acc + v.freeBytes, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-ink">
            {system.hostname}
          </h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            {system.osName} {system.osBuild} · {system.architecture} · Uptime {formatUptime(system.uptimeSeconds)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => runSimulatedToolCall('sys.snapshot', 'cli-claude')}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-canvas transition-colors hover:bg-accent-hover whitespace-nowrap shrink-0"
        >
          <Play className="h-3.5 w-3.5" strokeWidth={2} />
          <span>Run sample tool call</span>
        </button>
      </div>

      {/* Flat single-elevation KPI strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">
        {[
          { label: 'CPU usage', value: system.cpuUsagePercent === null ? 'Unavailable' : `${system.cpuUsagePercent.toFixed(1)}%`, sub: system.cpuCoresPhysical === null ? `${system.cpuCoresLogical}t` : `${system.cpuCoresPhysical}c / ${system.cpuCoresLogical}t` },
          { label: 'Memory in use', value: `${memPct}%`, sub: `${formatBytes(system.memoryUsedBytes)} of ${formatBytes(system.memoryTotalBytes)}` },
          { label: 'AI clients active', value: `${connectedClients} / ${clients.length}`, sub: `${terminals.length} terminals · ${processes.filter((p) => p.managedByHostline).length} managed PIDs` },
          { label: 'Free disk capacity', value: formatBytes(totalFreeBytes, 2), sub: `${volumes.length} discovered volumes` },
        ].map((item) => (
          <div key={item.label} className="bg-canvas p-3.5 sm:p-4">
            <p className="text-[11px] text-ink-subtle sm:text-xs">{item.label}</p>
            <p className="mt-1 font-mono text-xl font-semibold tracking-tight text-ink tabular-nums sm:text-2xl">
              {item.value}
            </p>
            <p className="mt-1 text-[11px] text-ink-muted tabular-nums">{item.sub}</p>
          </div>
        ))}
      </div>

      {/* Main Split: Telemetry Chart + Active Clients */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-line bg-canvas p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">Host utilization (sample)</h2>
              <p className="text-xs text-ink-subtle">CPU and memory percentage over last 16 minutes</p>
            </div>
            <span className="font-mono text-[11px] text-ink-muted">interval 2m</span>
          </div>

          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={PREVIEW_METRICS_SERIES} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--hl-line)" vertical={false} />
                <XAxis dataKey="time" tick={{ fontSize: 11, fill: 'var(--hl-ink-subtle)' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--hl-ink-subtle)' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--hl-canvas)',
                    borderColor: 'var(--hl-line)',
                    borderRadius: 6,
                    fontSize: 12,
                    color: 'var(--hl-ink)',
                  }}
                />
                <Area type="monotone" dataKey="mem" name="Memory %" stroke="#64748b" fill="#64748b" fillOpacity={0.08} strokeWidth={1.5} />
                <Area type="monotone" dataKey="cpu" name="CPU %" stroke="#18181b" fill="#18181b" fillOpacity={0.12} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col rounded-lg border border-line bg-canvas lg:col-span-5">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-ink">AI client connections</h2>
            <Link to="/html-dev/clients" className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
              <span>Manage</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="divide-y divide-line">
            {clients.map((c) => (
              <div key={c.clientId} className="flex items-center justify-between px-5 py-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ServiceIcon name={c.iconSlug} size={18} />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{c.displayName}</p>
                    <p className="font-mono text-[11px] text-ink-subtle truncate">
                      {c.transport} · {c.tokenFingerprint}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0 ml-3">
                  <p className={`font-medium capitalize ${
                    c.status === 'connected' ? 'text-status-ok' : c.status === 'revoked' ? 'text-status-err' : 'text-ink-muted'
                  }`}>
                    {c.status}
                  </p>
                  <p className="font-mono text-[11px] text-ink-subtle tabular-nums">{c.totalCalls} calls</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Tool Call Activity */}
      <div className="overflow-hidden rounded-lg border border-line bg-canvas">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-ink">Recent tool-call activity</h2>
          <Link to="/html-dev/activity" className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
            <span>Full timeline</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-line bg-surface text-ink-subtle">
              <tr>
                <th className="px-4 py-2.5 font-medium">Time</th>
                <th className="px-4 py-2.5 font-medium">Client</th>
                <th className="px-4 py-2.5 font-medium">Tool</th>
                <th className="px-4 py-2.5 font-medium">Arguments</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {toolCalls.slice(0, 6).map((tc) => (
                <tr key={tc.requestId} className="hover:bg-surface/60">
                  <td className="px-4 py-2.5 font-mono text-ink-subtle tabular-nums">
                    {formatClockTime(tc.timestamp)}
                  </td>
                  <td className="px-4 py-2.5 text-ink">{tc.clientName}</td>
                  <td className="px-4 py-2.5 font-mono text-ink">{tc.toolName}</td>
                  <td className="max-w-[260px] truncate px-4 py-2.5 font-mono text-[11px] text-ink-muted">
                    {tc.argumentsSummary}
                  </td>
                  <td className={`px-4 py-2.5 font-medium capitalize ${
                    tc.status === 'completed' ? 'text-status-ok' : tc.status === 'denied' || tc.status === 'error' ? 'text-status-err' : tc.status === 'running' ? 'text-accent' : 'text-ink-muted'
                  }`}>
                    {tc.status}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-ink-muted tabular-nums">
                    {tc.durationMs > 0 ? `${tc.durationMs} ms` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
