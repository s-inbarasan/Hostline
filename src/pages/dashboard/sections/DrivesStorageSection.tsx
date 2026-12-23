import { usePreview } from '../../../services/PreviewContext';
import { formatBytes } from '../../../utils/format';

export function DrivesStorageSection() {
  const { volumes } = usePreview();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-semibold text-ink">Drives &amp; storage</h1>
        <p className="mt-0.5 text-xs text-ink-muted">
          Logical volume metadata enumerated without crawling personal directories.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {volumes.map((vol) => {
          const usedPct = Math.round((vol.usedBytes / vol.totalBytes) * 100);
          return (
            <div key={vol.driveLetter} className="rounded-lg border border-line bg-canvas p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-ink">
                    {vol.driveLetter} {vol.label}
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-subtle">
                    {vol.filesystem} · {vol.busType} · {vol.bitLockerEnabled ? 'BitLocker on' : 'BitLocker off'}
                  </p>
                </div>
                <span className={`text-xs font-medium ${
                  vol.healthStatus === 'Healthy' ? 'text-status-ok' : vol.healthStatus === 'Warning' ? 'text-status-warn' : 'text-status-err'
                }`}>
                  {vol.healthStatus}
                </span>
              </div>

              <div className="mt-4">
                <div className="flex justify-between text-xs text-ink-muted tabular-nums">
                  <span>{formatBytes(vol.usedBytes)} used</span>
                  <span>{usedPct}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-sm bg-surface-subtle">
                  <div
                    className={`h-full ${usedPct > 80 ? 'bg-status-warn' : 'bg-accent'}`}
                    style={{ width: `${usedPct}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-ink-subtle tabular-nums">
                  <span>{formatBytes(vol.freeBytes)} free</span>
                  <span>{formatBytes(vol.totalBytes)} total</span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-3 text-xs">
                <div>
                  <p className="text-ink-subtle">Read</p>
                  <p className="font-mono text-ink tabular-nums">{vol.readSpeedMBps} MB/s</p>
                </div>
                <div>
                  <p className="text-ink-subtle">Write</p>
                  <p className="font-mono text-ink tabular-nums">{vol.writeSpeedMBps} MB/s</p>
                </div>
                <div>
                  <p className="text-ink-subtle">Allowlisted</p>
                  <p className="font-mono text-ink tabular-nums">{vol.allowlistedRootCount} roots</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-lg border border-line bg-canvas">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-line bg-surface text-ink-subtle">
              <tr>
                <th className="px-4 py-2.5 font-medium">Volume</th>
                <th className="px-4 py-2.5 font-medium">FS / Bus</th>
                <th className="px-4 py-2.5 text-right font-medium">Total</th>
                <th className="px-4 py-2.5 text-right font-medium">Used</th>
                <th className="px-4 py-2.5 text-right font-medium">Free</th>
                <th className="px-4 py-2.5 font-medium">Encryption</th>
                <th className="px-4 py-2.5 text-right font-medium">Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {volumes.map((v) => (
                <tr key={v.driveLetter}>
                  <td className="px-4 py-2.5 font-mono font-medium text-ink">
                    {v.driveLetter} <span className="font-sans font-normal text-ink-muted">{v.label}</span>
                  </td>
                  <td className="px-4 py-2.5 text-ink-muted">{v.filesystem} / {v.busType}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">{formatBytes(v.totalBytes)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-muted">{formatBytes(v.usedBytes)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">{formatBytes(v.freeBytes)}</td>
                  <td className="px-4 py-2.5 text-ink-muted">{v.bitLockerEnabled ? 'BitLocker' : 'None'}</td>
                  <td className={`px-4 py-2.5 text-right font-medium ${v.healthStatus === 'Healthy' ? 'text-status-ok' : 'text-status-warn'}`}>
                    {v.healthStatus}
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
