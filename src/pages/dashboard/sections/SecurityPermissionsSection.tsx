import { useState } from 'react';
import type { FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { usePreview } from '../../../services/PreviewContext';
import { formatClockTime } from '../../../utils/format';

export function SecurityPermissionsSection() {
  const { policy, updatePolicy, audit } = usePreview();
  const [newPattern, setNewPattern] = useState('');

  const addPattern = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newPattern.trim();
    if (!trimmed) return;
    updatePolicy({ blockedCommandPatterns: [...policy.blockedCommandPatterns, trimmed] });
    setNewPattern('');
  };

  const removePattern = (pattern: string) => {
    updatePolicy({
      blockedCommandPatterns: policy.blockedCommandPatterns.filter((p) => p !== pattern),
    });
  };

  const toggles: { key: keyof typeof policy; label: string; desc: string }[] = [
    { key: 'requireOriginMatch', label: 'Strict Origin validation', desc: 'Reject HTTP calls whose Origin header differs from the localhost dashboard.' },
    { key: 'requireCsrfHeader', label: 'CSRF token enforcement', desc: 'Require rotating X-Hostline-CSRF header on all mutating endpoints.' },
    { key: 'confirmOnDelete', label: 'Confirm file deletions', desc: 'Route delete requests to explicit operator confirmation.' },
    { key: 'confirmOnProcessTerminate', label: 'Confirm process termination', desc: 'Require confirmation before stopping any Hostline-owned PID.' },
    { key: 'confirmOnOutsideCwd', label: 'Confirm commands outside cwd', desc: 'Prompt before terminal execution changes outside approved roots.' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-semibold text-ink">Security &amp; permissions</h1>
        <p className="mt-0.5 text-xs text-ink-muted">
          Preview state only. The native agent and its enforcement engine are not included in this build.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-line bg-canvas p-5 lg:col-span-6">
          <h2 className="font-display text-sm font-semibold text-ink">Core policies</h2>
          <div className="mt-3 divide-y divide-line">
            {toggles.map(({ key, label, desc }) => {
              const checked = Boolean(policy[key]);
              return (
                <div key={key} className="flex items-start justify-between gap-4 py-3">
                  <div>
                    <p className="text-xs font-medium text-ink">{label}</p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">{desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() => updatePolicy({ [key]: !checked })}
                    className={`shrink-0 rounded border px-2.5 py-1 text-[11px] font-medium ${
                      checked
                        ? 'border-status-ok/40 bg-status-ok/10 text-status-ok'
                        : 'border-line bg-surface text-ink-subtle'
                    }`}
                  >
                    {checked ? 'On' : 'Off'}
                  </button>
                </div>
              );
            })}
          </div>
          <div className="mt-4 border-t border-line pt-3 text-xs text-ink-muted">
            DPAPI vault: <span className="font-medium text-ink-muted">Not implemented in preview</span>
          </div>
        </div>

        <div className="rounded-lg border border-line bg-canvas p-5 lg:col-span-6">
          <h2 className="font-display text-sm font-semibold text-ink">Blocked command patterns</h2>
          <p className="mt-1 text-xs text-ink-muted">
            These patterns are sample policy data only; this preview never spawns a host shell.
          </p>

          <form onSubmit={addPattern} className="mt-4 flex gap-2">
            <input
              type="text"
              value={newPattern}
              onChange={(e) => setNewPattern(e.target.value)}
              placeholder="e.g. diskpart"
              className="flex-1 rounded-md border border-line bg-surface px-3 py-1.5 font-mono text-xs text-ink focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-md bg-ink px-3 py-1.5 text-xs font-medium text-canvas hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </form>

          <div className="mt-4 space-y-2">
            {policy.blockedCommandPatterns.map((pattern) => (
              <div
                key={pattern}
                className="flex items-center justify-between gap-2 rounded border border-line bg-surface px-3 py-2 font-mono text-xs text-ink"
              >
                <span className="truncate">{pattern}</span>
                <button
                  type="button"
                  onClick={() => removePattern(pattern)}
                  aria-label={`Remove pattern ${pattern}`}
                  className="text-ink-subtle hover:text-status-err"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Audit Log */}
      <div className="overflow-hidden rounded-lg border border-line bg-canvas">
        <div className="border-b border-line px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-ink">Sample audit log (in-memory)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-line bg-surface text-ink-subtle">
              <tr>
                <th className="px-4 py-2.5 font-medium">Time</th>
                <th className="px-4 py-2.5 font-medium">Actor</th>
                <th className="px-4 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">Target</th>
                <th className="px-4 py-2.5 font-medium">Outcome</th>
                <th className="px-4 py-2.5 text-right font-medium">Request ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {audit.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-2.5 font-mono text-ink-subtle tabular-nums">{formatClockTime(a.timestamp)}</td>
                  <td className="px-4 py-2.5 font-mono text-ink">{a.actor}</td>
                  <td className="px-4 py-2.5 font-mono text-ink">{a.action}</td>
                  <td className="max-w-[260px] truncate px-4 py-2.5 font-mono text-[11px] text-ink-muted">{a.target}</td>
                  <td className={`px-4 py-2.5 font-medium capitalize ${
                    a.outcome === 'blocked' || a.outcome === 'failed' ? 'text-status-err' : 'text-status-ok'
                  }`}>
                    {a.outcome}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-[11px] text-ink-subtle">{a.requestId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
