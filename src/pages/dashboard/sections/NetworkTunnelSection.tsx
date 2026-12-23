import { useState } from 'react';
import { usePreview } from '../../../services/PreviewContext';
import { ServiceIcon } from '../../../components/ServiceIcon';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { formatBytes } from '../../../utils/format';

export function NetworkTunnelSection() {
  const { network, updateNetwork } = usePreview();
  const [confirmEnable, setConfirmEnable] = useState(false);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-semibold text-ink">Network &amp; tunnel management</h1>
        <p className="mt-0.5 text-xs text-ink-muted">
          Hostline binds strictly to loopback by default. Remote ingress tunnels remain disabled unless explicitly enabled.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-line bg-canvas p-5">
          <h2 className="font-display text-sm font-semibold text-ink">Loopback listener</h2>
          <dl className="mt-3 divide-y divide-line text-xs">
            {[
              ['Bind address', `${network.loopbackHost}:${network.port}`],
              ['Listener state', network.listening ? 'Listening' : 'Stopped'],
              ['TLS mode', network.tlsMode],
              ['SSE subscribers', String(network.activeSseSubscribers)],
              ['Last health check', `${network.lastHealthCheckMs} ms`],
              ['Inbound (last min)', formatBytes(network.bytesInLastMin)],
              ['Outbound (last min)', formatBytes(network.bytesOutLastMin)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5">
                <dt className="text-ink-subtle">{k}</dt>
                <dd className="font-mono text-ink tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-4 border-t border-line pt-4">
            <p className="text-[11px] font-medium text-ink-subtle">Allowed browser origins</p>
            <ul className="mt-2 space-y-1 font-mono text-xs text-ink-muted">
              {network.allowedOrigins.map((origin) => (
                <li key={origin}>{origin}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="rounded-lg border border-line bg-canvas p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-ink">Remote tunnel</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Disabled by default so no port is exposed outside your workstation.
              </p>
            </div>
            <span className={`text-xs font-medium ${network.tunnelEnabled ? 'text-status-warn' : 'text-ink-subtle'}`}>
              {network.tunnelEnabled ? 'Enabled (sim)' : 'Disabled'}
            </span>
          </div>

          <div className="mt-5 rounded-md border border-line bg-surface p-4">
            <div className="flex items-center gap-2.5">
              <ServiceIcon name="cloudflare" size={18} />
              <div className="text-xs">
                <p className="font-medium text-ink">Optional named tunnel adapter</p>
                <p className="text-ink-muted">
                  Provider: <code className="font-mono">{network.tunnelProvider}</code>
                </p>
              </div>
            </div>
            {network.tunnelEnabled && network.tunnelEndpoint && (
              <p className="mt-3 font-mono text-xs text-ink break-all">{network.tunnelEndpoint}</p>
            )}
          </div>

          <div className="mt-5">
            {network.tunnelEnabled ? (
              <button
                type="button"
                onClick={() =>
                  updateNetwork({ tunnelEnabled: false, tunnelProvider: 'none', tunnelEndpoint: null })
                }
                className="rounded-md bg-ink px-4 py-2 text-xs font-medium text-canvas hover:opacity-90"
              >
                Disable remote tunnel
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmEnable(true)}
                className="rounded-md border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink hover:bg-surface"
              >
                Enable simulated tunnel...
              </button>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmEnable}
        title="Enable simulated remote tunnel?"
        description="On a real Windows host, enabling a tunnel allows authenticated remote MCP clients to reach this workstation over the chosen provider. This preview only flips simulated UI state."
        confirmLabel="Enable (preview)"
        onCancel={() => setConfirmEnable(false)}
        onConfirm={() => {
          updateNetwork({
            tunnelEnabled: true,
            tunnelProvider: 'cloudflare-named',
            tunnelEndpoint: 'https://ws04-preview.example.hostline.dev (simulated)',
          });
          setConfirmEnable(false);
        }}
      />
    </div>
  );
}
