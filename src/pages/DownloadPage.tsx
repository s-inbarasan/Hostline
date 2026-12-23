import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Download, FileCode, HardDrive, Info, Terminal } from 'lucide-react';
import { BRAND } from '../config/brand';
import { ServiceIcon } from '../components/ServiceIcon';
import { CodeBlock } from '../components/CodeBlock';

const LIFECYCLE_STAGES = [
  { step: '01', stage: 'Download bootstrapper', detail: `Saves ${BRAND.installerFilename} locally without running silently.`, mode: 'Included' },
  { step: '02', stage: 'Inspect Windows & arch', detail: 'Reads OS build and validates x64 or arm64 architecture.', mode: 'Included' },
  { step: '03', stage: 'Enumerate disk metadata', detail: 'Lists drive letters, filesystems, and free space (no file crawl).', mode: 'Included' },
  { step: '04', stage: 'Detect runtimes & Chrome', detail: 'Checks Node.js, Git, PowerShell 7, winget, and Google Chrome.', mode: 'Included' },
  { step: '05', stage: 'Check port conflicts', detail: `Checks whether TCP port ${BRAND.defaultPort} is occupied by any listener; never stops an existing PID.`, mode: 'Included' },
  { step: '06', stage: 'Display discovery results', detail: 'Prints every detected dependency, volume, and port status.', mode: 'Included' },
  { step: '07', stage: 'Explain planned changes', detail: 'Lists exact directory paths, binding address, and zero-crawl scope.', mode: 'Included' },
  { step: '08', stage: 'Explicit confirmation', detail: 'Exits cleanly with zero changes unless user types "yes".', mode: 'Included' },
  { step: '09', stage: 'Download & verify binary', detail: 'Fetches signed archive and verifies SHA-256 checksum.', mode: 'Native release' },
  { step: '10', stage: 'Install local agent', detail: `Extracts verified runtime to ${BRAND.installDirWindows}.`, mode: 'Native release' },
  { step: '11', stage: 'Configure vault & roots', detail: 'Generates DPAPI-sealed tokens and empty directory allowlist.', mode: 'Native release' },
  { step: '12', stage: 'Start & verify health', detail: 'Launches agent on loopback and polls /api/v1/health.', mode: 'Native release' },
  { step: '13', stage: 'Open Chrome dashboard', detail: `Opens http://${BRAND.loopbackHost}:${BRAND.defaultPort} in Chrome.`, mode: 'Native release' },
  { step: '14', stage: 'Optional Desktop shortcut', detail: 'Creates a shortcut only after a native agent is installed and its health check succeeds.', mode: 'Native release' },
];

const SAMPLE_DISCOVERY_LOG = `  +--------------------------------------------------------------------+
  |  Hostline Windows Setup                            v0.4.2-preview  |
  |  Local-first desktop orchestration bootstrapper                    |
  +--------------------------------------------------------------------+

  [1/7] Operating system and architecture
  ----------------------------------------------------------------------
    System       : Microsoft Windows 11 Pro (Build 26100)
    Architecture : x64
    Account      : DEV-WS-04\\m.henderson
    Session mode : Standard user (recommended)
    Target path  : C:\\Users\\m.henderson\\AppData\\Local\\Hostline

  [2/7] Storage volumes (metadata only - no personal files scanned)
  ----------------------------------------------------------------------
    C:  Windows OS        NTFS      931.5 GB total    546.9 GB free
    D:  Workspaces        NTFS     1863.0 GB total   1030.3 GB free

  [3/7] Detected developer tools and browser
  ----------------------------------------------------------------------
    Node.js        : FOUND     v22.12.0
    Git            : FOUND     git version 2.47.1.windows.1
    PowerShell 7   : FOUND     PowerShell 7.4.6
    winget         : FOUND     v1.9.25200
    VS Code        : FOUND     1.96.2
    Docker         : FOUND     Docker version 27.4.0
    Google Chrome  : FOUND     C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe

  [4/7] Checking loopback binding (127.0.0.1:48721)
  ----------------------------------------------------------------------
    [OK] No listener currently owns TCP port 48721.

  [5/7] Review planned changes before continuing
  ----------------------------------------------------------------------
    Directories to prepare : C:\\Users\\m.henderson\\AppData\\Local\\Hostline
                             (bin, config, logs, backups)
    Local dashboard URL    : http://127.0.0.1:48721
    Remote tunnel          : DISABLED by default
    Initial allowed roots  : NONE (0 directories exposed)
    Personal files scanned : NONE

  Proceed with Hostline directory setup? [yes/no]: _`;

export function DownloadPage() {
  const [downloadedFile, setDownloadedFile] = useState<string | null>(null);

  const handleDownloadNote = (name: string) => {
    setDownloadedFile(name);
    window.setTimeout(() => setDownloadedFile(null), 4000);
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
              <a
                href={BRAND.installerPath}
                download={BRAND.installerFilename}
                onClick={() => handleDownloadNote(BRAND.installerFilename)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-hover whitespace-nowrap shrink-0 sm:min-h-0 sm:w-auto"
              >
                <Download className="h-4 w-4" strokeWidth={1.75} />
                <span>Download {BRAND.installerFilename}</span>
              </a>
              <a
                href={BRAND.uninstallerPath}
                download={BRAND.uninstallerFilename}
                onClick={() => handleDownloadNote(BRAND.uninstallerFilename)}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md border border-line bg-canvas px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface whitespace-nowrap shrink-0 sm:min-h-0 sm:w-auto"
              >
                <FileCode className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
                <span>Uninstaller script</span>
              </a>
              <a
                href={BRAND.assets.windowsIco}
                download="hostline.ico"
                onClick={() => handleDownloadNote('hostline.ico')}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md border border-line bg-canvas px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-surface whitespace-nowrap shrink-0 sm:min-h-0 sm:w-auto"
              >
                <HardDrive className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
                <span>Windows ICO</span>
              </a>
            </div>

            {downloadedFile && (
              <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-status-ok">
                <Check className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Browser download initiated for {downloadedFile}.</span>
              </p>
            )}

            <div className="mt-8 rounded-lg border border-line bg-surface p-4">
              <div className="flex items-start gap-3">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.75} />
                <div className="text-xs leading-relaxed text-ink-muted">
                  <span className="font-semibold text-ink">Honest runtime boundary:</span> This
                  website cannot execute Windows scripts or install background services from the
                  browser. The downloadable <code className="font-mono text-ink">{BRAND.installerFilename}</code>{' '}
                  in version <code className="font-mono text-ink">{BRAND.version}</code> performs safe
                  local discovery and stops before fetching signed native binaries (which will be
                  distributed with release checksums).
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
            Planned 14-step installation lifecycle
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">
            The preview asks before preparing its workspace. Native release steps remain planned and are not active in this build.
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
