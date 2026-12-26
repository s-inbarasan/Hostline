import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, Download, Info, Loader2, Terminal } from 'lucide-react';
import { BRAND } from '../config/brand';
import { ServiceIcon } from '../components/ServiceIcon';
import { WindowsMark } from '../components/WindowsMark';
import { CodeBlock } from '../components/CodeBlock';
import { useGsapMotion } from '../utils/gsapMotion';

const QUICK_STEPS = [
  {
    num: '1',
    title: 'Download the setup file',
    detail: `Click the blue Download button below to save ${BRAND.installerFilename} to your Downloads folder.`,
  },
  {
    num: '2',
    title: 'Double-click to inspect your PC',
    detail: 'Windows opens a simple console window showing where Hostline will install and checking if Node.js 20+ is installed.',
  },
  {
    num: '3',
    title: 'Confirm & open from Desktop',
    detail: 'Type yes when ready. Hostline installs once, seals keys with Windows DPAPI, and creates a Hostline shortcut on your Desktop.',
  },
];

const LIFECYCLE_STAGES = [
  { step: '01', stage: 'Save the installer', detail: `Downloads ${BRAND.installerFilename} cleanly without making browser or system changes.`, mode: 'Step 1' },
  { step: '02', stage: 'Check Windows & PowerShell', detail: 'Confirms Windows 10 (22H2+) or Windows 11 with built-in PowerShell.', mode: 'Auto' },
  { step: '03', stage: 'Pick a safe user folder', detail: 'Automatically tests LocalAppData, AppData, UserProfile, and Documents until it finds a writable location.', mode: 'Auto' },
  { step: '04', stage: 'Check Node.js & tools', detail: 'Looks for Node.js 20+, npm, Git, and winget; offers a guided winget install only if Node.js is missing.', mode: 'Auto' },
  { step: '05', stage: 'Ask before changing anything', detail: 'Lists the exact folder and localhost port (48721) and waits for you to type yes.', mode: 'Approval' },
  { step: '06', stage: 'Verify downloaded files', detail: 'Downloads the release archive and checks file integrity before extracting.', mode: 'Safe' },
  { step: '07', stage: 'Build & run quick checks', detail: 'Installs packages and runs self-checks automatically to make sure the agent works cleanly.', mode: 'Verified' },
  { step: '08', stage: 'Automatic safety rollback', detail: 'If anything fails while updating, Hostline automatically restores your previous working copy.', mode: 'Safety' },
  { step: '09', stage: 'Encrypt local keys', detail: 'Locks all tokens inside vault.dpapi.json using Windows DPAPI encryption.', mode: 'Private' },
  { step: '10', stage: 'Create Desktop shortcut', detail: 'Adds a permanent Hostline shortcut on your Desktop so you never have to re-download.', mode: 'One-time' },
];

const SAMPLE_DISCOVERY_LOG = `  +--------------------------------------------------------------------+
  |  Hostline One-Time Windows Setup                          v0.5.0  |
  |  Permanent Desktop Controller, integrity check, auto rollback      |
  +--------------------------------------------------------------------+

  [1/8] Checking Windows, safe install folders, and required tools
  ----------------------------------------------------------------------
    System         : Microsoft Windows 11 Pro (x64)
    PowerShell     : OK
    Node.js        : OK (22.12.0)
    Port 48721     : Free and ready

  Install folder check:
    - LocalAppData : Ready (C:\\Users\\alex\\AppData\\Local\\Hostline)

  [3/8] Summary before making changes
  ----------------------------------------------------------------------
    Install folder : C:\\Users\\alex\\AppData\\Local\\Hostline
    Desktop icon   : Hostline (opens dashboard & agent menu)
    Local web UI   : http://127.0.0.1:48721

  Proceed with setup? [yes/no]: _`;

export function DownloadPage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  useGsapMotion(containerRef, []);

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
    <div ref={containerRef} className="bg-canvas text-ink">
      {/* Header */}
      <section className="border-b border-line py-10 sm:py-16">

        <div className="hl-shell grid gap-8 sm:gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h1
              data-gsap="hero"
              className="font-display text-3xl font-medium tracking-tight text-ink sm:text-4xl lg:text-5xl"
            >
              Download {BRAND.name} for Windows
            </h1>
            <p
              data-gsap="hero"
              className="mt-4 max-w-xl text-sm leading-relaxed text-ink-muted sm:text-base"
            >
              Run a single plain-text setup script. It inspects your Windows environment, prints target paths and port bindings, and waits for confirmation before changing files.
            </p>

            <div
              data-gsap="hero"
              className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center"
            >
              <button
                type="button"
                disabled={downloadState === 'loading'}
                onClick={() => void triggerDownload(BRAND.installerPath, BRAND.installerFilename)}
                className="hl-btn-download w-full sm:w-auto"
              >
                {downloadState === 'loading' && downloadedFile === BRAND.installerFilename ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                ) : (
                  <WindowsMark size={15} />
                )}
                <span>
                  {downloadState === 'loading' && downloadedFile === BRAND.installerFilename
                    ? 'Preparing download...'
                    : `Download ${BRAND.installerFilename}`}
                </span>
              </button>
              <Link to="/live" className="hl-btn-secondary w-full sm:w-auto">
                <Terminal className="h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.75} />
                <span>Live console</span>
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

            <div data-gsap="hero" className="hl-card mt-8 rounded-xl border border-line bg-surface p-4">
              <div className="flex items-start gap-3">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.75} />
                <div className="text-xs leading-relaxed text-ink-muted">
                  <span className="font-semibold text-ink">Safe browser boundary:</span> Websites
                  never run code on your Windows PC directly. Download{' '}
                  <code className="font-mono text-ink">{BRAND.installerFilename}</code>, double-click
                  it when ready, and confirm inside the window to set up your local Hostline app.
                </div>
              </div>
            </div>
          </div>

          <div data-gsap="hero" className="lg:col-span-5">
            <div className="hl-card rounded-xl border border-line bg-surface p-6">
              <h2 className="font-display text-sm font-medium text-ink">Installer details</h2>
              <dl className="mt-4 divide-y divide-line text-xs">
                {[
                  ['Version', BRAND.version],
                  ['Works on', 'Windows 10 (22H2+) & Windows 11'],
                  ['Default folder', BRAND.installDirWindows],
                  ['Local address', `http://${BRAND.loopbackHost}:${BRAND.defaultPort}`],
                  ['Dashboard app', 'Google Chrome (or default browser)'],
                  ['Remote access', 'Off by default'],
                  ['Admin rights needed', 'No — installs per user'],
                ].map(([label, value]) => (
                  <div key={label} className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <dt className="text-ink-subtle">{label}</dt>
                    <dd className="break-all font-mono text-ink tabular-nums sm:text-right">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3.5 text-xs">
                <button
                  type="button"
                  disabled={downloadState === 'loading'}
                  onClick={() => void triggerDownload(BRAND.uninstallerPath, BRAND.uninstallerFilename)}
                  className="hl-link-glide inline-flex items-center gap-1.5 text-ink-muted hover:text-ink disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Uninstaller ({BRAND.uninstallerFilename})</span>
                </button>
                <button
                  type="button"
                  disabled={downloadState === 'loading'}
                  onClick={() => void triggerDownload(BRAND.assets.windowsIco, 'hostline.ico')}
                  className="hl-link-glide inline-flex items-center gap-1.5 text-ink-muted hover:text-ink disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Icon (.ico)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Simple 3-Step Beginner Walkthrough */}
      <section className="border-b border-line bg-surface py-12 sm:py-16">
        <div className="hl-shell">
          <div data-gsap="reveal">
            <h2 className="font-display text-xl font-medium text-ink sm:text-2xl">
              How to install in 3 steps
            </h2>
          </div>
          <div data-gsap="stagger-group" className="mt-6 grid gap-4 md:grid-cols-3">
            {QUICK_STEPS.map((s) => (
              <div
                key={s.num}
                data-gsap="stagger-item"
                className="hl-card rounded-xl border border-line bg-canvas p-5"
              >
                <span className="font-mono text-xs font-semibold text-ink-subtle">Step {s.num}</span>
                <h3 className="mt-2 font-display text-sm font-semibold text-ink">{s.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-ink-muted">{s.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sample discovery output */}
      <section className="border-b border-line py-12 sm:py-16">
        <div data-gsap="reveal" className="hl-shell">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-subtle">
            <Terminal className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Preview of what the installer prints</span>
          </div>
          <h2 className="mt-2 font-display text-xl font-semibold text-ink sm:text-2xl">
            Everything is shown clearly before asking yes/no
          </h2>
          <div className="mt-6">
            <CodeBlock label="Windows Console — hostline-setup.bat" language="text" code={SAMPLE_DISCOVERY_LOG} />
          </div>
        </div>
      </section>

      {/* Clear Step-by-Step Checklist */}
      <section className="border-b border-line bg-surface py-12 sm:py-16">
        <div className="hl-shell">
          <div data-gsap="reveal">
            <h2 className="font-display text-xl font-semibold text-ink sm:text-2xl">
              Complete setup &amp; safety checklist
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-ink-muted">
              Every action the one-time installer performs so there are zero surprises.
            </p>
          </div>

          <div
            data-gsap="reveal"
            className="mt-8 overflow-x-auto rounded-xl border border-line"
          >
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-line bg-canvas text-ink-subtle">
                <tr>
                  <th className="w-16 px-4 py-3 font-medium">Step</th>
                  <th className="w-56 px-4 py-3 font-medium">What happens</th>
                  <th className="px-4 py-3 font-medium">Details</th>
                  <th className="w-28 px-4 py-3 text-right font-medium">Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line bg-canvas">
                {LIFECYCLE_STAGES.map((row) => (
                  <tr key={row.step} className="transition-colors hover:bg-surface/70">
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

      {/* Open Source & Support */}
      <section className="py-12 sm:py-16">
        <div data-gsap="reveal" className="hl-shell grid gap-8 md:grid-cols-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              Optional: check file fingerprint
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              You can inspect the downloaded batch file in Notepad anytime, or print its local SHA-256 hash in PowerShell.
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
              Preview the console or view code
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              Test the interactive HTML console first, inspect the source repository on GitHub, or support development.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:gap-3">
              <Link to="/html-dev" className="hl-btn-primary col-span-2 w-full sm:w-auto">
                <span>Open sample preview</span>
              </Link>
              <a
                href={BRAND.repositoryUrl}
                target="_blank"
                rel="noreferrer"
                className="hl-btn-secondary w-full px-3 sm:w-auto sm:px-[1.15rem]"
              >
                <ServiceIcon name="github" size={15} />
                <span>GitHub</span>
              </a>
              <a
                href={BRAND.supportUrl}
                target="_blank"
                rel="noreferrer"
                className="hl-btn-secondary w-full px-3 sm:w-auto sm:px-[1.15rem]"
              >
                <ServiceIcon name="buymeacoffee" size={15} />
                <span>Coffee</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
