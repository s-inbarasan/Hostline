import { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { usePreview } from '../../../services/PreviewContext';
import { formatClockTime } from '../../../utils/format';

export function LogsDiagnosticsSection() {
  const { logs, clearLogs, system, network, pushNotice } = usePreview();
  const [level, setLevel] = useState<'ALL' | 'INFO' | 'WARN' | 'ERROR'>('ALL');

  const filtered = logs.filter((l) => level === 'ALL' || l.level === level);

  const exportDiagnostics = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      environment: 'html-dev-preview',
      system: { hostname: system.hostname, osBuild: system.osBuild, version: system.agentVersion },
      network,
      logs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hostline-preview-diagnostics.json';
    a.click();
    URL.revokeObjectURL(url);
    pushNotice('ok', 'Exported simulated diagnostics JSON bundle.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-ink">Logs &amp; diagnostics</h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            Structured component log buffer with local diagnostic bundle export.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportDiagnostics}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={clearLogs}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink-muted hover:text-status-err"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1 rounded-md border border-line bg-canvas p-0.5 w-fit">
        {(['ALL', 'INFO', 'WARN', 'ERROR'] as const).map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => setLevel(lvl)}
            className={`rounded px-3 py-1 text-xs font-medium ${
              level === lvl ? 'bg-surface-subtle text-ink' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {lvl}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-lg border border-line bg-[#0f1115] font-mono text-xs text-[#e5e7eb]">
        <div className="hl-scroll-dark max-h-[460px] divide-y divide-[#1f232b] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-[#6b7280]">No log entries in this view.</div>
          ) : (
            filtered.map((entry) => (
              <div key={entry.id} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-baseline sm:gap-3">
                <span className="shrink-0 text-[#6b7280] tabular-nums">{formatClockTime(entry.timestamp)}</span>
                <span className={`w-12 shrink-0 font-semibold ${
                  entry.level === 'ERROR' ? 'text-[#f87171]' : entry.level === 'WARN' ? 'text-[#fbbf24]' : 'text-[#60a5fa]'
                }`}>
                  {entry.level}
                </span>
                <span className="w-32 shrink-0 text-[#9ca3af]">{entry.component}</span>
                <span className="break-all text-[#e5e7eb]">{entry.message}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
