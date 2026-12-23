import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  FolderTree,
  HardDrive,
  KeyRound,
  Layers,
  Lock,
  Terminal,
} from 'lucide-react';
import { BRAND } from '../config/brand';
import { ServiceIcon } from '../components/ServiceIcon';
import { CodeBlock } from '../components/CodeBlock';

const AI_CLIENTS = [
  { icon: 'chatgpt', name: 'ChatGPT', transport: 'Streamable HTTP' },
  { icon: 'claude', name: 'Claude Desktop', transport: 'stdio bridge' },
  { icon: 'codex', name: 'Codex CLI', transport: 'stdio bridge' },
  { icon: 'antigravity', name: 'Antigravity CLI', transport: 'Streamable HTTP' },
];

const WORKSTATION_TOOLS = [
  { icon: 'windows', name: 'Windows 10/11' },
  { icon: 'chrome', name: 'Chrome' },
  { icon: 'powershell', name: 'PowerShell 7' },
  { icon: 'nodejs', name: 'Node.js' },
  { icon: 'git', name: 'Git' },
  { icon: 'vscode', name: 'VS Code' },
  { icon: 'docker', name: 'Docker' },
];

const CAPABILITIES = [
  {
    index: '01.',
    title: 'Multi-client MCP isolation',
    description:
      'ChatGPT, Claude, Codex, and Antigravity CLI each receive an independent token, session ID, request queue, timeout budget, and audit history. Overlapping writes serialize through path-scoped advisory locks.',
    icon: Layers,
  },
  {
    index: '02.',
    title: 'Allowlisted filesystem and storage',
    description:
      'Installation starts with zero exposed folders. Directories must be added explicitly, and every read, write, or search resolves canonical paths to reject symlink and traversal escapes.',
    icon: FolderTree,
  },
  {
    index: '03.',
    title: 'Independent terminal sessions',
    description:
      'Run separate PowerShell 7 and CMD sessions bound to specific clients or local operators. Policy checks screen elevated commands, registry edits, and destructive verbs before execution.',
    icon: Terminal,
  },
  {
    index: '04.',
    title: 'Process and PID inspection',
    description:
      'Monitor CPU, memory, thread count, and ownership across Hostline-managed and host Windows processes. Terminating a process always passes through explicit confirmation.',
    icon: HardDrive,
  },
];

const INSTALL_STEPS = [
  {
    num: '1',
    title: 'Download the bootstrapper',
    body: `Fetch ${BRAND.installerFilename} from /download. The script is plain text so every line can be audited before running.`,
  },
  {
    num: '2',
    title: 'Review local discovery',
    body: 'Inspects OS build, architecture, volume metadata, available runtimes, and port 48721 without scanning personal files.',
  },
  {
    num: '3',
    title: 'Confirm changes explicitly',
    body: 'Explains planned directories and loopback binding, then stops until you type yes. Existing services are never terminated.',
  },
  {
    num: '4',
    title: 'Manage locally in Chrome',
    body: `Opens http://${BRAND.loopbackHost}:${BRAND.defaultPort} with unique DPAPI-protected credentials. Closing the tab leaves the agent running.`,
  },
];

export function LandingPage() {
  return (
    <div className="bg-canvas text-ink">
      {/* Hero Split */}
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-6xl items-stretch gap-8 px-4 py-10 sm:gap-10 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-12 lg:py-20">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-medium text-ink-muted">
              Windows 10 &amp; 11 · {BRAND.mcpTransportSpec}
            </p>
            <h1 className="mt-3 font-display text-[clamp(2rem,4vw,3.5rem)] font-semibold leading-[1.08] tracking-tight text-ink sm:mt-4">
              Local-first Windows orchestration for AI clients.
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink-muted sm:mt-5 sm:text-base">
              Connect ChatGPT, Claude, Codex, and Antigravity CLI to a Windows workstation through
              a single authenticated loopback agent. Every directory, shell session, and client
              token stays under explicit local control.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
              <Link
                to="/download"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-transparent bg-ink px-5 py-2.5 text-sm font-medium text-canvas shadow-sm transition-all duration-150 hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong whitespace-nowrap shrink-0 sm:min-h-0 sm:w-auto dark:border-line-strong dark:bg-surface-subtle dark:text-ink dark:hover:bg-[#232730]"
              >
                <ServiceIcon name="windows" size={16} />
                <span>Download Windows Setup</span>
              </Link>
              <Link
                to="/html-dev"
                className="group inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 text-sm font-medium text-ink underline-offset-4 transition-colors hover:text-ink-muted hover:underline whitespace-nowrap shrink-0 sm:min-h-0 sm:w-auto sm:justify-start"
              >
                <span>Open sample preview</span>
                <ArrowUpRight className="h-4 w-4 text-ink-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" strokeWidth={1.75} />
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-5 text-xs text-ink-muted sm:mt-10 sm:flex sm:flex-wrap sm:items-center sm:gap-x-6 sm:pt-6">
              {AI_CLIENTS.map((client) => (
                <span key={client.name} className="inline-flex items-center gap-2 whitespace-nowrap">
                  <ServiceIcon name={client.icon} size={16} />
                  <span>{client.name}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="group relative h-full min-h-[220px] overflow-hidden rounded-lg border border-line bg-surface transition-colors hover:border-line-strong sm:min-h-[300px]">
              <img
                src={BRAND.assets.heroWorkstation}
                alt="Minimalist Windows developer workstation running a local monochrome terminal console"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column technical facts strip (symmetric borders on mobile & desktop) */}
        <div className="border-t border-line bg-line">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-px md:grid-cols-4">
            {[
              { label: 'Default listener', value: `${BRAND.loopbackHost}:${BRAND.defaultPort}` },
              { label: 'Remote tunnel', value: 'Disabled by default' },
              { label: 'Initial file roots', value: '0 allowlisted paths' },
              { label: 'Secret vault', value: 'Windows DPAPI' },
            ].map((item) => (
              <div key={item.label} className="bg-surface px-4 py-4 sm:px-6 sm:py-5">
                <p className="text-[11px] text-ink-subtle sm:text-xs">{item.label}</p>
                <p className="mt-1 font-mono text-xs font-medium text-ink tabular-nums sm:text-sm">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Architecture Illustration — vertical stack on mobile, 3-col horizontal on md+ */}
      <section className="border-b border-line py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Clear trust boundary between AI clients and Windows
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
              External clients never gain direct shell or drive access. Requests cross a loopback
              transport, pass per-client token and policy checks, and execute strictly inside
              approved roots.
            </p>
          </div>

          <div className="mt-8 rounded-lg border border-line bg-surface p-4 sm:mt-10 sm:p-6 md:p-8">
            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-12">
              {/* AI Clients */}
              <div className="space-y-2 md:col-span-3 md:space-y-2.5">
                <p className="text-xs font-medium text-ink-subtle">External AI clients</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-1 md:gap-2.5">
                  {AI_CLIENTS.map((c) => (
                    <div
                      key={c.name}
                      className="flex items-center justify-between rounded-md border border-line bg-canvas px-3 py-2.5"
                    >
                      <span className="inline-flex min-w-0 items-center gap-2 text-xs font-medium text-ink">
                        <ServiceIcon name={c.icon} size={16} />
                        <span className="truncate">{c.name}</span>
                      </span>
                      <span className="ml-2 shrink-0 font-mono text-[10px] text-ink-subtle">scoped</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Connector 1 */}
              <div className="flex flex-col items-center justify-center py-1 text-ink-subtle md:col-span-1 md:py-0">
                <ArrowDown className="h-4 w-4 md:hidden" strokeWidth={1.5} />
                <svg viewBox="0 0 60 20" className="hidden w-full md:block" fill="none" aria-hidden="true">
                  <line x1="0" y1="10" x2="52" y2="10" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
                  <path d="M48 5L56 10L48 15" stroke="currentColor" strokeWidth="1.5" />
                </svg>
                <span className="mt-1 font-mono text-[10px]">MCP</span>
              </div>

              {/* Center: Hostline Local Agent */}
              <div className="rounded-lg border border-line-strong bg-canvas p-4 sm:p-5 md:col-span-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-ink">
                    {BRAND.name} Local Agent
                  </span>
                  <span className="font-mono text-[11px] text-accent">
                    {BRAND.loopbackHost}:{BRAND.defaultPort}
                  </span>
                </div>
                <div className="mt-4 space-y-2 border-t border-line pt-4 text-xs text-ink-muted">
                  <div className="flex items-center justify-between gap-2">
                    <span>Auth &amp; CSRF guard</span>
                    <span className="font-mono text-[11px] text-ink">per-client</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Execution queues</span>
                    <span className="font-mono text-[11px] text-ink">isolated</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Path allowlist resolver</span>
                    <span className="font-mono text-[11px] text-ink">canonical</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Audit trail</span>
                    <span className="font-mono text-[11px] text-ink">append-only</span>
                  </div>
                </div>
                <div className="mt-4 border-t border-line pt-3 text-[11px] text-ink-subtle">
                  Managed via local Chrome UI · Tunnel disabled by default
                </div>
              </div>

              {/* Connector 2 */}
              <div className="flex flex-col items-center justify-center py-1 text-ink-subtle md:col-span-1 md:py-0">
                <ArrowDown className="h-4 w-4 md:hidden" strokeWidth={1.5} />
                <svg viewBox="0 0 60 20" className="hidden w-full md:block" fill="none" aria-hidden="true">
                  <line x1="0" y1="10" x2="52" y2="10" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M48 5L56 10L48 15" stroke="currentColor" strokeWidth="1.5" />
                </svg>
                <span className="mt-1 font-mono text-[10px]">policy</span>
              </div>

              {/* Windows Resources */}
              <div className="space-y-2 md:col-span-3 md:space-y-2.5">
                <p className="text-xs font-medium text-ink-subtle">Windows resources</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-1 md:gap-2.5">
                  {[
                    { label: 'Allowlisted folders', meta: 'D:\\Projects' },
                    { label: 'Shell sessions', meta: 'pwsh / cmd' },
                    { label: 'Process manager', meta: 'PID scoped' },
                    { label: 'Storage metadata', meta: 'NTFS / ReFS' },
                  ].map((r) => (
                    <div
                      key={r.label}
                      className="flex items-center justify-between rounded-md border border-line bg-canvas px-3 py-2.5"
                    >
                      <span className="truncate text-xs font-medium text-ink">{r.label}</span>
                      <span className="ml-2 shrink-0 font-mono text-[10px] text-ink-subtle">{r.meta}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="border-b border-line py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-xl">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                Built for daily engineering work on Windows
              </h2>
              <p className="mt-2.5 text-sm text-ink-muted sm:text-base">
                Every subsystem is modeled directly in typed protocol contracts so operators can
                inspect queues, permissions, and process ownership without guesswork.
              </p>
            </div>
            <Link
              to="/docs/architecture"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline whitespace-nowrap shrink-0"
            >
              <span>Read architecture spec</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </Link>
          </div>

          <div className="mt-8 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:mt-10 md:grid-cols-2">
            {CAPABILITIES.map(({ index, title, description, icon: Icon }) => (
              <div key={title} className="bg-canvas p-5 sm:p-7">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-medium text-ink-subtle">{index}</span>
                  <Icon className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
                </div>
                <h3 className="mt-4 font-display text-base font-semibold tracking-tight text-ink sm:mt-5 sm:text-lg">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{description}</p>
              </div>
            ))}
          </div>

          {/* Supported workstation tools bar */}
          <div className="mt-8 flex flex-col gap-4 border-t border-line pt-6 sm:mt-10 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <span className="text-xs font-medium text-ink-subtle">
              Native environment integration
            </span>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-xs text-ink-muted sm:gap-x-6">
              {WORKSTATION_TOOLS.map((tool) => (
                <span key={tool.name} className="inline-flex items-center gap-2 whitespace-nowrap">
                  <ServiceIcon name={tool.icon} size={16} />
                  <span>{tool.name}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Dashboard Preview Callout + Hardware Asset */}
      <section className="border-b border-line bg-surface py-14 sm:py-20">
        <div className="mx-auto grid max-w-6xl items-stretch gap-8 px-4 sm:gap-10 sm:px-6 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-5">
            <p className="text-xs font-medium text-ink-subtle">Interactive console</p>
            <h2 className="mt-3 font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Inspect all 15 dashboard views before installing
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              The isolated sample preview mirrors the locally hosted Chrome dashboard using
              realistic fixture data. Test offline handling, reconnection, terminal sessions,
              process inspection, and per-client permission rules without touching your machine.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
              <Link
                to="/html-dev"
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md bg-ink px-4 py-2.5 text-xs font-medium text-canvas transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 sm:min-h-0 sm:w-auto"
              >
                <span>Open sample preview</span>
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
              </Link>
              <Link
                to="/docs/api"
                className="inline-flex min-h-[36px] items-center justify-center text-xs font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline sm:min-h-0 sm:justify-start"
              >
                View API contracts
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="h-full overflow-hidden rounded-lg border border-line bg-canvas">
              <img
                src={BRAND.assets.socialPreview}
                alt="Precision anodized modular connector hardware representing Hostline local-first routing"
                referrerPolicy="no-referrer"
                className="h-48 w-full object-cover sm:h-64"
              />
              <div className="grid grid-cols-3 divide-x divide-line border-t border-line">
                <div className="px-3 py-3.5 sm:px-4 sm:py-4">
                  <p className="font-mono text-base font-semibold text-ink tabular-nums sm:text-lg">15</p>
                  <p className="text-[11px] text-ink-muted sm:text-xs">Console sections</p>
                </div>
                <div className="px-3 py-3.5 sm:px-4 sm:py-4">
                  <p className="font-mono text-base font-semibold text-ink tabular-nums sm:text-lg">4</p>
                  <p className="text-[11px] text-ink-muted sm:text-xs">Sample AI clients</p>
                </div>
                <div className="px-3 py-3.5 sm:px-4 sm:py-4">
                  <p className="font-mono text-base font-semibold text-ink tabular-nums sm:text-lg">0</p>
                  <p className="text-[11px] text-ink-muted sm:text-xs">Host calls</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Local-first Security & Configuration Example */}
      <section className="border-b border-line py-14 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:gap-12 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Security as architecture, not an afterthought
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              Sensitive credentials are sealed via Windows DPAPI, mutations require origin and CSRF
              verification, and remote tunneling ships disabled.
            </p>
            <div className="mt-7 space-y-5 sm:mt-8">
              {[
                {
                  icon: Lock,
                  title: 'Strict loopback listener',
                  body: `Binds to ${BRAND.loopbackHost}:${BRAND.defaultPort} with exact Origin checks and CSRF tokens on state changes.`,
                },
                {
                  icon: KeyRound,
                  title: 'Scoped revocable credentials',
                  body: 'Each client receives its own token and allowed tool categories. Revoking one client never disrupts others.',
                },
              ].map(({ icon: Icon, title, body }) => (
                <div key={title} className="flex items-start gap-3.5">
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <div>
                    <h3 className="font-display text-sm font-semibold text-ink">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-ink-muted">{body}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-7">
              <Link
                to="/docs/security"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
              >
                <span>Read full security model</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-6">
            <CodeBlock
              label="agent.json — default policy"
              language="json"
              code={`{
  "bindHost": "${BRAND.loopbackHost}",
  "port": ${BRAND.defaultPort},
  "requireOriginMatch": true,
  "requireCsrfHeader": true,
  "remoteTunnel": {
    "enabled": false
  },
  "execution": {
    "confirmOnDelete": true,
    "confirmOnProcessTerminate": true,
    "defaultTimeoutMs": 30000
  },
  "allowedRoots": []
}`}
            />
          </div>
        </div>
      </section>

      {/* Installation Walkthrough */}
      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                Transparent Windows setup
              </h2>
              <p className="mt-2 text-sm text-ink-muted">
                Four explicit stages from download to local Chrome dashboard.
              </p>
            </div>
            <Link
              to="/download"
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md border border-transparent bg-ink px-4 py-2 text-xs font-medium text-canvas shadow-sm transition-all duration-150 hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong whitespace-nowrap shrink-0 sm:min-h-0 sm:w-auto dark:border-line-strong dark:bg-surface-subtle dark:text-ink dark:hover:bg-[#232730]"
            >
              <ServiceIcon name="windows" size={14} />
              <span>Get {BRAND.installerFilename}</span>
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 sm:mt-10 sm:grid-cols-2 lg:grid-cols-4">
            {INSTALL_STEPS.map((step) => (
              <div key={step.num} className="border-t border-line-strong pt-4 sm:pt-5">
                <span className="font-mono text-xs text-ink-subtle">Step {step.num}</span>
                <h3 className="mt-2 font-display text-sm font-semibold text-ink">{step.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-ink-muted">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
