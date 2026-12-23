import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { usePreview } from '../../../services/PreviewContext';
import { BRAND } from '../../../config/brand';
import { ConfirmDialog } from '../../../components/ConfirmDialog';

export function UpdatesMaintenanceSection() {
  const { agentRunning, stopSimulatedAgent, startSimulatedAgent, pushNotice } = usePreview();
  const [checking, setChecking] = useState(false);
  const [lastCheck, setLastCheck] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);

  const checkUpdates = () => {
    setChecking(true);
    window.setTimeout(() => {
      setChecking(false);
      setLastCheck(new Date().toLocaleTimeString('en-US', { hour12: false }));
      pushNotice('info', `Simulated check complete: ${BRAND.version} is the current preview version.`);
    }, 600);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-semibold text-ink">Updates &amp; maintenance</h1>
        <p className="mt-0.5 text-xs text-ink-muted">
          Preview-only controls for the planned signed updater and native agent lifecycle.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-line bg-canvas p-5">
          <h2 className="font-display text-sm font-semibold text-ink">Installed version</h2>
          <dl className="mt-3 divide-y divide-line text-xs">
            {[
              ['Current version', BRAND.version],
              ['Channel', BRAND.releaseChannel],
              ['MCP revision', BRAND.protocolVersion],
              ['Target signature policy', 'Detached signature + SHA-256 (not active)'],
              ['Last checked', lastCheck ?? 'Not checked yet'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between py-2.5">
                <dt className="text-ink-subtle">{k}</dt>
                <dd className="font-mono text-ink tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <button
            type="button"
            onClick={checkUpdates}
            disabled={checking}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>Check for updates (mock)</span>
          </button>
        </div>

        <div className="rounded-lg border border-line bg-canvas p-5">
          <h2 className="font-display text-sm font-semibold text-ink">Agent process lifecycle</h2>
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            In the planned native Windows release, closing your Chrome tab will leave <code className="font-mono text-ink">hostline-agent.exe</code> running in the background. Stopping the agent is always an explicit action below or via Windows service management.
          </p>

          <div className="mt-4 rounded-md border border-line bg-surface px-4 py-3 text-xs">
            Simulated agent state:{' '}
            <span className={`font-semibold ${agentRunning ? 'text-status-ok' : 'text-status-err'}`}>
              {agentRunning ? 'Running on loopback' : 'Stopped'}
            </span>
          </div>

          <div className="mt-5 flex flex-wrap gap-2.5">
            {agentRunning ? (
              <button
                type="button"
                onClick={() => setConfirmStop(true)}
                className="rounded-md border border-status-err/40 bg-status-err/10 px-4 py-2 text-xs font-medium text-status-err hover:bg-status-err/15"
              >
                Stop simulated agent
              </button>
            ) : (
              <button
                type="button"
                onClick={startSimulatedAgent}
                className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-canvas hover:bg-accent-hover"
              >
                Start simulated agent
              </button>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmStop}
        title="Stop simulated Windows agent?"
        description="Stopping the agent disconnects active SSE streams and halts MCP client execution queues. Closing only this browser tab would leave the real agent running."
        confirmLabel="Stop agent"
        destructive
        onCancel={() => setConfirmStop(false)}
        onConfirm={() => {
          stopSimulatedAgent();
          setConfirmStop(false);
        }}
      />
    </div>
  );
}
