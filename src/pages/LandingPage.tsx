import { useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  FolderCheck,
  HardDrive,
  KeyRound,
  Layers,
  Lock,
  Terminal,
} from 'lucide-react';
import { BRAND } from '../config/brand';
import { ServiceIcon } from '../components/ServiceIcon';
import { ConsoleMiniPreview } from '../components/ConsoleMiniPreview';
import { ThreeBridgeCanvas } from '../components/ThreeBridgeCanvas';
import { WindowsMark } from '../components/WindowsMark';
import { useGsapMotion } from '../utils/gsapMotion';
import { useViewportProfile } from '../utils/useViewportProfile';

const AI_CLIENTS = [
  { icon: 'chatgpt', name: 'ChatGPT' },
  { icon: 'claude', name: 'Claude' },
  { icon: 'codex', name: 'Codex' },
  { icon: 'antigravity', name: 'Antigravity' },
];

const WORKSTATION_TOOLS = [
  { icon: 'windows', name: 'Windows 10 & 11' },
  { icon: 'chrome', name: 'Chrome' },
  { icon: 'powershell', name: 'PowerShell' },
  { icon: 'nodejs', name: 'Node.js' },
  { icon: 'git', name: 'Git' },
  { icon: 'vscode', name: 'VS Code' },
  { icon: 'docker', name: 'Docker' },
];

const CAPABILITIES = [
  {
    icon: Layers,
    title: 'Independent client tokens',
    body: 'Each assistant keeps its own key and permission profile so you can pause or revoke one app without interrupting the others.',
  },
  {
    icon: FolderCheck,
    title: 'Explicit folder allowlist',
    body: 'Fresh setups share zero folders by default. Symlink and junction escapes outside approved directories are blocked automatically.',
  },
  {
    icon: Terminal,
    title: 'Approval before execution',
    body: 'File edits, deletions, and local terminal commands pause until you confirm or deny them inside the Chrome console.',
  },
  {
    icon: HardDrive,
    title: 'Read-only Windows scan',
    body: 'Detects Node.js, Python, Git, PowerShell, VS Code, and Docker across local drives without modifying system settings.',
  },
];

const PRIVACY_DEFAULTS = [
  { label: 'Network interface', value: `${BRAND.loopbackHost}:${BRAND.defaultPort}` },
  { label: 'Remote access', value: 'Disabled by default' },
  { label: 'Shared folders on install', value: 'None — explicit opt-in' },
  { label: 'Credential vault', value: 'Windows DPAPI sealed' },
  { label: 'Destructive commands', value: 'Prompt for confirmation' },
];

const INSTALL_STEPS = [
  {
    num: '1',
    title: 'Save hostline-setup.bat',
    body: 'Download the readable Windows script cleanly from the Download page.',
  },
  {
    num: '2',
    title: 'Verify environment',
    body: 'Checks Windows, Node.js 20+, and picks an accessible user folder.',
  },
  {
    num: '3',
    title: 'Create Desktop icon',
    body: 'Confirms paths with you once, builds safely, and adds a single Desktop launcher.',
  },
  {
    num: '4',
    title: 'Manage in Chrome',
    body: `Opens your private control dashboard at ${BRAND.loopbackHost}:${BRAND.defaultPort}.`,
  },
];

export function LandingPage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewport = useViewportProfile();

  useGsapMotion(containerRef, []);

  return (
    <div ref={containerRef} className="bg-canvas text-ink">
      {/* 1. Viewport-Balanced Split Hero — Dynamic Mobile/Tablet/Desktop Sizing */}
      <section className="relative flex items-center overflow-x-clip lg:min-h-[calc(100svh-4rem)]">
        <div className="hl-shell grid items-center gap-5 py-6 sm:gap-8 sm:py-10 lg:grid-cols-12 lg:gap-8 lg:py-8">
          {/* Left Copy & Actions */}
          <div className="flex flex-col justify-center lg:col-span-5">
            <h1
              data-gsap="hero"
              className="hl-hero-title font-display font-medium leading-[0.98] tracking-[-0.04em] text-ink"
            >
              Local Windows control for every AI client.
            </h1>

            <p
              data-gsap="hero"
              className="hl-hero-lead mt-4 max-w-lg leading-[1.58] text-ink-muted sm:mt-6"
            >
              Connect ChatGPT, Claude, Gemini, Codex, Antigravity, and other AI tools to your
              workstation through one loopback bridge inside the folders and tools you approve.
            </p>

            <div
              data-gsap="hero"
              className={`mt-6 flex gap-3 sm:mt-8 ${
                viewport.buttonLayout === 'stack'
                  ? 'flex-col'
                  : 'flex-row flex-wrap items-center'
              }`}
            >
              <Link
                to="/download"
                className={`hl-btn-download ${
                  viewport.buttonLayout === 'stack' ? 'w-full' : 'w-auto'
                }`}
              >
                <WindowsMark size={14} />
                <span>Download for Windows</span>
              </Link>
              <Link
                to="/html-dev"
                className={`hl-btn-secondary group ${
                  viewport.buttonLayout === 'stack' ? 'w-full' : 'w-auto'
                }`}
              >
                <span>Open sample preview</span>
                <ArrowUpRight
                  className="h-4 w-4 text-ink-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  strokeWidth={1.75}
                />
              </Link>
            </div>

            {/* Frameless AI Client Logos — balanced 2x2 on phones, single row on tablets/desktops */}
            <div
              data-gsap="hero"
              className="mt-7 grid grid-cols-2 gap-x-5 gap-y-3 text-sm font-medium text-ink-muted sm:mt-9 sm:flex sm:flex-wrap sm:items-center sm:gap-x-7 sm:gap-y-4 lg:mt-11"
            >
              {AI_CLIENTS.map((client) => (
                <span
                  key={client.name}
                  className="hl-hover-lift inline-flex items-center gap-2.5 whitespace-nowrap hover:text-ink"
                >
                  <ServiceIcon name={client.icon} size={18} />
                  <span>{client.name}</span>
                </span>
              ))}
            </div>
          </div>

          {/* Right Cinematic 3D Stage — Blunt, Heavily Blurred Edges & Corners (Zero Hard Boundary) */}
          <div data-gsap="hero" className="relative lg:col-span-7">
            <div
              aria-hidden="true"
              className="hl-aura-feather pointer-events-none absolute inset-6 rounded-[64px] bg-gradient-to-br from-[#2563eb]/14 via-[#0f172a]/8 to-[#38bdf8]/12 blur-[48px] sm:inset-12 sm:rounded-[88px] sm:blur-[56px] dark:from-[#2563eb]/22 dark:via-[#0b1120]/45 dark:to-[#0ea5e9]/16"
            />
            <ThreeBridgeCanvas className="hl-hero-stage relative z-10 w-full" />
            <div
              aria-hidden="true"
              className="hl-edge-defocus pointer-events-none absolute inset-0 z-20 backdrop-blur-[5px]"
            />
          </div>
        </div>
      </section>

      {/* 2. Open Typographic Capabilities Grid (Zero Box Frames / Zero Boundary Noise) */}
      <section className="py-12 sm:py-20 lg:py-24">
        <div className="hl-shell">
          <div data-gsap="reveal" className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <h2 className="max-w-xl font-display text-2xl font-medium tracking-[-0.025em] text-ink sm:text-4xl">
              Explicit boundaries at every step.
            </h2>
            <Link
              to="/docs/architecture"
              className="hl-link-glide shrink-0 text-sm font-medium text-ink-muted hover:text-ink"
            >
              <span>Read architecture</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </Link>
          </div>

          <div
            data-gsap="stagger-group"
            className="mt-9 grid grid-cols-1 gap-x-14 gap-y-8 md:grid-cols-2 md:gap-y-11 lg:mt-14"
          >
            {CAPABILITIES.map(({ icon: Icon, title, body }) => (
              <div key={title} data-gsap="stagger-item" className="group flex items-start gap-4">
                <Icon
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#2563eb] transition-transform duration-150 group-hover:scale-110 dark:text-[#60a5fa]"
                  strokeWidth={1.75}
                />
                <div>
                  <h3 className="font-display text-base font-medium text-ink sm:text-lg">{title}</h3>
                  <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink-muted">{body}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Frameless Windows Toolchain Row */}
          <div
            data-gsap="reveal"
            className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-3.5 border-t border-line pt-7 text-xs font-medium text-ink-muted sm:mt-14 sm:gap-x-8 sm:pt-8 sm:text-sm"
          >
            {WORKSTATION_TOOLS.map((tool) => (
              <span
                key={tool.name}
                className="hl-hover-lift inline-flex items-center gap-2 whitespace-nowrap hover:text-ink"
              >
                <ServiceIcon name={tool.icon} size={17} />
                <span>{tool.name}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Interactive HTML Console Preview */}
      <section className="py-12 sm:py-20 lg:py-24">
        <div className="hl-shell grid items-center gap-8 sm:gap-10 lg:grid-cols-12 lg:gap-12">
          <div data-gsap="reveal" className="flex flex-col justify-center lg:col-span-5">
            <h2 className="font-display text-2xl font-medium tracking-[-0.025em] text-ink sm:text-4xl">
              Try the browser console before installing.
            </h2>
            <p className="mt-3.5 text-sm leading-relaxed text-ink-muted sm:mt-4 sm:text-base">
              Explore folder rules, client configs, and approval prompts inside the offline sample
              workspace with zero changes to your PC.
            </p>
            <div
              className={`mt-6 flex gap-3 sm:mt-7 ${
                viewport.buttonLayout === 'stack'
                  ? 'flex-col'
                  : 'flex-row flex-wrap items-center'
              }`}
            >
              <Link
                to="/html-dev"
                className={`hl-btn-primary ${
                  viewport.buttonLayout === 'stack' ? 'w-full' : 'w-auto'
                }`}
              >
                <span>Open full preview</span>
                <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>
              <Link
                to="/live"
                className={`hl-btn-secondary ${
                  viewport.buttonLayout === 'stack' ? 'w-full' : 'w-auto'
                }`}
              >
                <span>Connect live agent</span>
              </Link>
            </div>
          </div>

          <div data-gsap="reveal" className="lg:col-span-7">
            <ConsoleMiniPreview />
          </div>
        </div>
      </section>

      {/* 4. Private Defaults & Spec Rows */}
      <section className="py-12 sm:py-20 lg:py-24">
        <div className="hl-shell grid gap-10 sm:gap-12 lg:grid-cols-12">
          <div data-gsap="reveal" className="lg:col-span-5">
            <h2 className="font-display text-2xl font-medium tracking-[-0.025em] text-ink sm:text-4xl">
              Private defaults on Windows.
            </h2>
            <div className="mt-7 space-y-5 sm:mt-8 sm:space-y-6">
              {[
                {
                  icon: Lock,
                  title: 'Loopback-only listener',
                  body: `Runs exclusively on ${BRAND.loopbackHost}:${BRAND.defaultPort} with no cloud account or tracking.`,
                },
                {
                  icon: KeyRound,
                  title: 'One-click key revocation',
                  body: 'Pause or rotate any individual client token without disturbing other AI apps.',
                },
              ].map(({ icon: Icon, title, body }) => (
                <div key={title} className="flex items-start gap-3.5">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#2563eb] dark:text-[#60a5fa]" strokeWidth={1.75} />
                  <div>
                    <h3 className="font-display text-sm font-medium text-ink sm:text-base">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-ink-muted">{body}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-7">
              <Link
                to="/docs/security"
                className="hl-link-glide text-sm font-medium text-ink-muted hover:text-ink"
              >
                <span>Security documentation</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>
            </div>
          </div>

          <div data-gsap="reveal" className="min-w-0 lg:col-span-7">
            <dl className="divide-y divide-line border-t border-b border-line text-sm">
              {PRIVACY_DEFAULTS.map((row) => (
                <div
                  key={row.label}
                  className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <dt className="text-ink-muted">{row.label}</dt>
                  <dd className="font-mono text-xs font-medium text-ink sm:text-sm">{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* 5. Four-Step Setup & Quiet Closing CTA */}
      <section className="py-12 sm:py-20 lg:py-24">
        <div className="hl-shell">
          <div data-gsap="reveal" className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <h2 className="font-display text-2xl font-medium tracking-[-0.025em] text-ink sm:text-4xl">
              Set up once in four steps.
            </h2>
            <Link
              to="/download"
              className={`hl-btn-download ${
                viewport.buttonLayout === 'stack' ? 'w-full' : 'w-auto'
              }`}
            >
              <WindowsMark size={14} />
              <span>Download Setup</span>
            </Link>
          </div>

          <div
            data-gsap="stagger-group"
            className="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4"
          >
            {INSTALL_STEPS.map((step) => (
              <div key={step.num} data-gsap="stagger-item" className="border-t border-line pt-5">
                <span className="font-mono text-xs text-ink-subtle tabular-nums">{step.num}.</span>
                <h3 className="mt-2 font-display text-base font-medium text-ink">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{step.body}</p>
              </div>
            ))}
          </div>

          <div
            data-gsap="reveal"
            className="mt-16 flex flex-col items-start justify-between gap-6 border-t border-line pt-10 sm:flex-row sm:items-center"
          >
            <div>
              <h3 className="font-display text-lg font-medium text-ink">
                Open source and built to run locally.
              </h3>
              <p className="mt-1 text-sm text-ink-muted">
                Inspect every line on GitHub or support ongoing Windows releases.
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-5">
              <a
                href={BRAND.repositoryUrl}
                target="_blank"
                rel="noreferrer"
                className="hl-hover-lift inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-ink-muted hover:text-ink"
              >
                <ServiceIcon name="github" size={18} />
                <span>View on GitHub</span>
              </a>
              <a
                href={BRAND.supportUrl}
                target="_blank"
                rel="noreferrer"
                className={`hl-btn-secondary ${
                  viewport.buttonLayout === 'stack' ? 'w-full' : 'w-auto'
                }`}
              >
                <ServiceIcon name="buymeacoffee" size={16} />
                <span>Buy me a coffee</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
