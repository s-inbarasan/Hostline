import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { usePreview } from '../../../services/PreviewContext';
import { ServiceIcon } from '../../../components/ServiceIcon';
import { formatBytes, formatUptime } from '../../../utils/format';

export function SystemDiscoverySection() {
  const { system, pushNotice } = usePreview();
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = () => {
    setRefreshing(true);
    window.setTimeout(() => {
      setRefreshing(false);
      pushNotice('ok', 'Simulated system discovery scan refreshed.');
    }, 450);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-ink">System discovery</h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            Hardware, operating system, elevation state, and detected developer runtimes.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={1.75} />
          <span>Re-scan host (mock)</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-line bg-canvas p-5">
          <h2 className="font-display text-sm font-semibold text-ink">Operating system</h2>
          <dl className="mt-3 divide-y divide-line text-xs">
            {[
              ['Hostname', system.hostname],
              ['Edition', system.osName],
              ['Build', system.osBuild],
              ['Kernel', system.kernelVersion],
              ['Architecture', system.architecture],
              ['Active account', system.windowsUser],
              ['Elevation', system.elevationState],
              ['Uptime', formatUptime(system.uptimeSeconds)],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-ink-subtle">{k}</dt>
                <dd className="font-mono text-ink tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="rounded-lg border border-line bg-canvas p-5">
          <h2 className="font-display text-sm font-semibold text-ink">Compute &amp; memory</h2>
          <dl className="mt-3 divide-y divide-line text-xs">
            {[
              ['Processor', system.cpuModel],
              ['Physical cores', system.cpuCoresPhysical === null ? 'Unavailable' : String(system.cpuCoresPhysical)],
              ['Logical processors', String(system.cpuCoresLogical)],
              ['Current CPU load', system.cpuUsagePercent === null ? 'Unavailable' : `${system.cpuUsagePercent.toFixed(1)}%`],
              ['Total memory', formatBytes(system.memoryTotalBytes)],
              ['Used memory', formatBytes(system.memoryUsedBytes)],
              ['Free memory', formatBytes(system.memoryTotalBytes - system.memoryUsedBytes)],
              ['Agent build', system.agentVersion],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-ink-subtle">{k}</dt>
                <dd className="font-mono text-right text-ink tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-line bg-canvas">
        <div className="border-b border-line px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-ink">Detected runtimes and tools</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-line bg-surface text-ink-subtle">
              <tr>
                <th className="px-4 py-2.5 font-medium">Runtime</th>
                <th className="px-4 py-2.5 font-medium">Version</th>
                <th className="px-4 py-2.5 font-medium">Executable path</th>
                <th className="px-4 py-2.5 font-medium">Requirement</th>
                <th className="px-4 py-2.5 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {system.detectedRuntimes.map((rt) => (
                <tr key={rt.id} className="hover:bg-surface/60">
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-2 font-medium text-ink">
                      {rt.id !== 'wsl' ? (
                        <ServiceIcon name={rt.id} size={16} />
                      ) : (
                        <ServiceIcon name="windows" size={16} />
                      )}
                      <span>{rt.name}</span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-ink-muted tabular-nums">
                    {rt.version ?? '—'}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-ink-muted">
                    {rt.executablePath ?? 'Not installed'}
                  </td>
                  <td className="px-4 py-2.5 text-ink-muted">
                    {rt.optional ? 'Optional' : 'Recommended'}
                  </td>
                  <td className={`px-4 py-2.5 text-right font-medium ${rt.available ? 'text-status-ok' : 'text-ink-subtle'}`}>
                    {rt.available ? 'Detected' : 'Missing'}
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
