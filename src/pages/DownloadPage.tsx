import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, FileCode, HardDrive, Info, Loader2, Terminal } from 'lucide-react';
import { BRAND } from '../config/brand';
import { ServiceIcon } from '../components/ServiceIcon';
import { CodeBlock } from '../components/CodeBlock';

const LIFECYCLE_STAGES = [
  { step: '01', stage: 'Download one-time setup', detail: `Saves ${BRAND.installerFilename} locally without executing anything from the browser.`, mode: 'Included' },
  { step: '02', stage: 'Inspect Windows & arch', detail: 'Validates Windows 10 22H2+ / Windows 11 on x64 or arm64 with PowerShell 5.1+.', mode: 'Included' },
  { step: '03', stage: 'Adaptive path discovery', detail: 'Probes LocalAppData -> AppData -> UserProfile -> Documents, rejecting reparse points.', mode: 'Included' },
  { step: '04', stage: 'Detect Node.js & tools', detail: 'Checks Node.js >= 20, npm, Bun, Git, and winget; offers winget LTS install only if missing.', mode: 'Included' },
  { step: '05', stage: 'Explicit confirmation', detail: 'Reviews exact target paths, loopback port, and exits cleanly unless user approves.', mode: 'Included' },
  { step: '06', stage: 'Download & verify SHA-256', detail: 'Fetches pinned release ZIP and enforces SHA-256 checksum & Zip-Slip validation.', mode: 'Included' },
  { step: '07', stage: 'Frozen install & checks', detail: 'Runs frozen-lockfile install, MCP integration suite, TypeScript checks, and production build.', mode: 'Included' },
  { step: '08', stage: 'Automatic rollback guard', detail: 'Restores previous working source automatically if any post-promotion step fails.', mode: 'Included' },
  { step: '09', stage: 'DPAPI secret vault', detail: 'Seals operator & per-client tokens in vault.dpapi.json without plaintext duplicates.', mode: 'Included' },
  { step: '10', stage: 'Permanent Controller setup', detail: 'Installs hostline-controller.bat, hostline-uninstall.bat, and official hostline.ico.', mode: 'Included' },
  { step: '11', stage: 'Desktop "Hostline" shortcut', detail: 'Creates a single idempotent Desktop shortcut pointing to hostline-controller.bat.', mode: 'Included' },
  { step: '12', stage: 'Controller & Scan & Sync', detail: 'Start/stop agent, run 12-step verified updates, or Scan & Sync tools across drives anytime.', mode: 'Included' },
];

const SAMPLE_DISCOVERY_LOG = `  +--------------------------------------------------------------------+
  |  Hostline One-Time Windows Setup                          v0.5.0  |
  |  Permanent Desktop Controller, SHA-256 verification, rollback      |
  +--------------------------------------------------------------------+

  [1/8] Inspecting Windows, install paths, download tools, and dependencies
  ----------------------------------------------------------------------
    System         : Microsoft Windows 11 Pro (Build 26100, x64)
    Session mode   : Standard user (recommended)
    PowerShell     : OK            5.1.26100
    curl.exe       : OK            8.9.1
    Downloader     : curl.exe

    Node.js        : OK            22.12.0 (satisfies >= 20.0.0)
    npm            : OK            10.9.0
    Bun            : OK            1.2.4
    winget         : OK            1.9.25200
    Git            : OK            2.47.1

    [OK] TCP port 48721 is currently free.

  Install location discovery (read-only):
    - LocalAppData : ELIGIBLE (C:\\Users\\m.henderson\\AppData\\Local\\Hostline)
    - AppData      : ELIGIBLE (C:\\Users\\m.henderson\\AppData\\Roaming\\Hostline)
    - UserProfile  : ELIGIBLE (C:\\Users\\m.henderson\\Hostline)
    - Documents    : ELIGIBLE (C:\\Users\\m.henderson\\Documents\\Hostline)

  [3/8] Review planned installation actions
  ----------------------------------------------------------------------
    Release ref     : v0.5.0 (tag)
    Install mode    : FRESH installation (adaptive write-verified selection)
    Controller      : C:\\Users\\m.henderson\\AppData\\Local\\Hostline\\hostline-controller.bat
    Desktop link    : Hostline.lnk (with official Hostline icon)
    Loopback URL    : http://127.0.0.1:48721

  Proceed with directory verification, download, SHA-256 check, and setup? [yes/no]: _`;

export function DownloadPage() {
  const [downloadState, setDownloadState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [downloadedFile, setDownloadedFile] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const triggerDownload = async (url: string, filename: string) => {
    setDownloadState('loading');
    setDownloadError(null);
    setDownloadedFile(filename);
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} while downloading ${filename}.`);
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setDownloadState('done');
      window.setTimeout(() => {
        setDownloadState('idle');
        setDownloadedFile(null);
      }, 4500);
    } catch (err) {
      setDownloadState('error');
      setDownloadError(
        err instanceof Error
          ? `${err.message} Please check your connection and try again.`
          : `Could not download ${filename}. Please retry.`
      );
    }
  };

  return (
    <div className="bg-canvas text-ink">
      {/* Header */}
      <section className="border-b border-line py-10 sm:py-16">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:gap-10 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <ServiceIcon name="windows" size={16} />
              <span>Windows 10 (22H2+) &amp; Windows 11 · x64 / arm64</span>
            </div>
            <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              Download {BRAND.name} for Windows
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink-muted sm:text-base">
              Start with the single readable batch bootstrapper. It performs environment discovery,
              reports exact port and volume metadata, and asks for explicit confirmation before
              making any local changes.
            </p>

            <div className="mt-7 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <button
                type="button"
                disabled={downloadState === 'loading'}
                onClick={() => void triggerDownload(BRAND.installerPath, BRAND.installerFilename)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-transparent bg-ink px-5 py-2.5 text-sm font-medium text-canvas shadow-sm transition-all duration-150 hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong disabled:opacity-70 whitespace-nowrap shrink-0 sm:min-h-0 sm:w-auto dark:border-line-strong dark:bg-surface-subtle dark:text-ink dark:hover:bg-[#232730]"
              >
                {downloadState === 'loading' && downloadedFile === BRAND.installerFilename ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                ) : (
                  <ServiceIcon name="windows" size={16} />
                )}
                <span>
                  {downloadState === 'loading' && downloadedFile === BRAND.installerFilename
                    ? 'Preparing download...'
                    : `Download ${BRAND.installerFilename}`}
                </span>
              </button>
              <button
                type="button"
                disabled={downloadState === 'loading'}
                onClick={() => void triggerDownload(BRAND.uninstallerPath, BRAND.uninstallerFilename)}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md border border-line bg-canvas px-4 py-2.5 text-sm font-medium text-ink transition-all duration-150 hover:border-line-strong hover:bg-surface active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0 sm:min-h-0 sm:w-auto"
              >
                <FileCode className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
                <span>Uninstaller script</span>
              </button>
              <button
                type="button"
                disabled={downloadState === 'loading'}
                onClick={() => void triggerDownload(BRAND.assets.windowsIco, 'hostline.ico')}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md border border-line bg-canvas px-4 py-2.5 text-sm font-medium text-ink transition-all duration-150 hover:border-line-strong hover:bg-surface active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0 sm:min-h-0 sm:w-auto"
              >
                <HardDrive className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
                <span>Windows ICO</span>
              </button>
              <Link
                to="/live"
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md border border-line bg-canvas px-4 py-2.5 text-sm font-medium text-ink transition-all duration-150 hover:border-line-strong hover:bg-surface active:scale-[0.98] whitespace-nowrap shrink-0 sm:min-h-0 sm:w-auto"
              >
                <Terminal className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
                <span>Live agent console</span>
              </Link>
            </div>

            {downloadState === 'done' && downloadedFile && (
              <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-status-ok" role="status">
                <Check className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Download started for {downloadedFile}.</span>
              </p>
            )}

            {downloadState === 'error' && downloadError && (
              <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-status-err" role="alert">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>{downloadError}</span>
              </p>
            )}

            <div className="mt-8 rounded-lg border border-line bg-surface p-4">
              <div className="flex items-start gap-3">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.75} />
                <div className="text-xs leading-relaxed text-ink-muted">
                  <span className="font-semibold text-ink">Honest runtime boundary:</span> This
                  website cannot execute Windows scripts directly from the browser. Run{' '}
                  <code className="font-mono text-ink">{BRAND.installerFilename}</code> once locally
                  to inspect your system, verify checksums, register the permanent{' '}
                  <strong className="text-ink">Hostline</strong> Desktop Controller, and seal your
                  local credentials inside the Windows DPAPI vault.
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-lg border border-line bg-surface p-6">
              <h2 className="font-display text-sm font-semibold text-ink">Release metadata</h2>
              <dl className="mt-4 divide-y divide-line text-xs">
                {[
                  ['Version', BRAND.version],
                  ['Release channel', BRAND.releaseChannel],
                  ['Published', BRAND.releaseDate],
                  ['Target directory', BRAND.installDirWindows],
                  ['Default binding', `${BRAND.loopbackHost}:${BRAND.defaultPort}`],
                  ['Browser interface', 'Google Chrome (or default)'],
                  ['Remote tunnel', 'Disabled by default'],
                ].map(([label, value]) => (
                  <div key={label} className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <dt className="text-ink-subtle">{label}</dt>
                    <dd className="break-all font-mono text-ink tabular-nums sm:text-right">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-5 border-t border-line pt-4">
                <p className="text-xs text-ink-subtle">Integrity verification</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  {BRAND.installerSha256Placeholder}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sample discovery output */}
      <section className="border-b border-line bg-surface py-16">
        <div className="mx-auto max-w-6xl px-6">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-subtle">
            <Terminal className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Example bootstrapper transcript (sample output)</span>
          </div>
          <h2 className="mt-2 font-display text-xl font-semibold text-ink sm:text-2xl">
            What the discovery prompt shows before making changes
          </h2>
          <div className="mt-6">
            <CodeBlock label="cmd.exe — hostline-setup.bat" language="text" code={SAMPLE_DISCOVERY_LOG} />
          </div>
        </div>
      </section>

      {/* 14-step Lifecycle Table */}
      <section className="border-b border-line py-16">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="font-display text-xl font-semibold text-ink sm:text-2xl">
            12-step one-time setup &amp; Desktop Controller workflow
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">
            Install once using adaptive per-user path discovery and manage start, stop, updates, and Global Scan &amp; Sync from the registered Desktop Controller.
          </p>

          <div className="mt-8 overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-line bg-surface text-ink-subtle">
                <tr>
                  <th className="w-16 px-4 py-3 font-medium">Step</th>
                  <th className="w-56 px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Behavior &amp; safety invariant</th>
                  <th className="w-36 px-4 py-3 text-right font-medium">Current build</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-canvas">
                {LIFECYCLE_STAGES.map((row) => (
                  <tr key={row.step} className="hover:bg-surface/60">
                    <td className="px-4 py-3 font-mono text-ink-subtle tabular-nums">{row.step}</td>
                    <td className="px-4 py-3 font-medium text-ink">{row.stage}</td>
                    <td className="px-4 py-3 text-ink-muted">{row.detail}</td>
                    <td className="px-4 py-3 text-right font-mono text-[11px] text-ink-muted">
                      {row.mode}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Verification commands */}
      <section className="py-16">
        <div className="mx-auto grid max-w-6xl gap-8 px-6 md:grid-cols-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              Compute the file fingerprint
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              This command computes a local fingerprint only. It does not authenticate the file. The preview
              bootstrapper has no published signature or trusted checksum; only run a copy obtained
              directly from the Hostline repository after reviewing its contents.
            </p>
            <CodeBlock
              className="mt-4"
              label="PowerShell"
              language="powershell"
              code={`Get-FileHash "$env:USERPROFILE\\Downloads\\${BRAND.installerFilename}" -Algorithm SHA256`}
            />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              Explore the dashboard first
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              Want to inspect the local management console before downloading anything? Open the
              isolated preview environment backed entirely by sample data.
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
              <Link
                to="/html-dev"
                className="inline-flex min-h-[42px] items-center justify-center rounded-md bg-ink px-4 py-2 text-xs font-medium text-canvas hover:opacity-90 sm:min-h-0"
              >
                Open sample preview
              </Link>
              <Link
                to="/docs/installation"
                className="inline-flex min-h-[42px] items-center justify-center rounded-md border border-line bg-canvas px-4 py-2 text-xs font-medium text-ink hover:bg-surface sm:min-h-0"
              >
                Installation documentation
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
