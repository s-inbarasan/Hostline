import { useState } from 'react';
import { Download } from 'lucide-react';
import { usePreview } from '../../../services/PreviewContext';
import { BRAND } from '../../../config/brand';
import { ConfirmDialog } from '../../../components/ConfirmDialog';

export function BackupUninstallSection() {
  const { configJson, roots, clients, pushNotice } = usePreview();
  const [confirmUninstall, setConfirmUninstall] = useState(false);

  const exportBackup = () => {
    const bundle = {
      schemaVersion: '1.0',
      exportedAt: new Date().toISOString(),
      environment: 'html-dev-preview',
      note: 'Secrets are never included in plaintext backups; DPAPI keys stay bound to the workstation.',
      config: JSON.parse(configJson),
      allowedRoots: roots,
      clientMetadata: clients.map(({ clientId, displayName, vendor, allowedToolCategories, timeoutMs }) => ({
        clientId,
        displayName,
        vendor,
        allowedToolCategories,
        timeoutMs,
      })),
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hostline-backup-preview.json';
    a.click();
    URL.revokeObjectURL(url);
    pushNotice('ok', 'Downloaded configuration backup snapshot (no secrets included).');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-semibold text-ink">Backup, restore &amp; uninstall</h1>
        <p className="mt-0.5 text-xs text-ink-muted">
          Export non-secret policy snapshots or review clean removal steps for Windows.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-line bg-canvas p-5">
          <h2 className="font-display text-sm font-semibold text-ink">Configuration backup</h2>
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            Exports <code className="font-mono text-ink">agent.json</code>, allowlisted root paths, and client scope metadata. Private tokens remain sealed inside Windows DPAPI and are excluded from JSON backups.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={exportBackup}
              className="inline-flex items-center gap-1.5 rounded-md bg-ink px-4 py-2 text-xs font-medium text-canvas hover:opacity-90"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export backup JSON</span>
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-line bg-canvas p-5">
          <h2 className="font-display text-sm font-semibold text-ink">Clean uninstall</h2>
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            Removing Hostline deletes only <code className="font-mono text-ink">{BRAND.installDirWindows}</code> and the optional Desktop shortcut. Project directories and unrelated Windows services are never touched.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <a
              href={BRAND.uninstallerPath}
              download={BRAND.uninstallerFilename}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink hover:bg-surface"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download {BRAND.uninstallerFilename}</span>
            </a>
            <button
              type="button"
              onClick={() => setConfirmUninstall(true)}
              className="rounded-md border border-status-err/40 bg-status-err/10 px-4 py-2 text-xs font-medium text-status-err hover:bg-status-err/15"
            >
              Preview uninstall prompt
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmUninstall}
        title="Uninstall Hostline (simulation)?"
        description="In production, uninstall stops the local agent, removes %LOCALAPPDATA%\\Hostline, and removes the Desktop shortcut after confirmation. Your files stay untouched."
        detailText={BRAND.installDirWindows}
        confirmLabel="Confirm simulation"
        destructive
        onCancel={() => setConfirmUninstall(false)}
        onConfirm={() => {
          setConfirmUninstall(false);
          pushNotice('info', 'Uninstall preview confirmed — no actual files were removed.');
        }}
      />
    </div>
  );
}
