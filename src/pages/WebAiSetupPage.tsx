import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  Globe,
  Laptop,
  Lock,
  Terminal,
  ArrowRight,
} from 'lucide-react';
import { ServiceIcon } from '../components/ServiceIcon';
import { BRAND } from '../config/brand';

type PlatformTab = 'chatgpt' | 'claude' | 'gemini' | 'desktop';
type EndpointMode = 'tunnel' | 'loopback';

interface CopyFieldProps {
  label: string;
  value: string;
  hint?: string;
  mono?: boolean;
  masked?: boolean;
}

function CopyField({ label, value, hint, mono = true, masked = false }: CopyFieldProps) {
  const [copied, setCopied] = useState(false);
  const [revealed, setRevealed] = useState(!masked);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard permission fallback handled gracefully */
    }
  };

  const displayValue =
    masked && !revealed ? value.replace(/(Bearer\s+)?(.{4}).*(.{4})$/, (_, p = '', a, b) => `${p}${a}••••••••••••${b}`) : value;

  return (
    <div className="rounded-lg border border-line bg-surface p-3.5 transition-colors hover:border-line-strong">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold text-ink">{label}</span>
          {hint && <span className="ml-2 text-[11px] text-ink-subtle">{hint}</span>}
        </div>
        <div className="flex items-center gap-1.5">
          {masked && (
            <button
              type="button"
              onClick={() => setRevealed((v) => !v)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-surface-subtle px-2 text-[11px] font-medium text-ink-muted hover:text-ink"
              title={revealed ? 'Hide sensitive value' : 'Reveal sensitive value'}
            >
              {revealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              <span>{revealed ? 'Hide' : 'Show'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
              copied
                ? 'border-[#16a34a]/40 bg-[#16a34a]/10 text-[#15803d] dark:text-[#4ade80]'
                : 'border-line bg-canvas text-ink hover:border-line-strong hover:bg-surface-subtle'
            }`}
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
      <div
        className={`mt-2 break-all rounded-md border border-line/70 bg-canvas px-3 py-2 text-xs text-ink ${
          mono ? 'font-mono' : ''
        }`}
      >
        {displayValue}
      </div>
    </div>
  );
}

interface CopyCodeBlockProps {
  title: string;
  code: string;
  subtitle?: string;
}

function CopyCodeBlock({ title, code, subtitle }: CopyCodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-subtle px-4 py-2.5">
        <div>
          <p className="text-xs font-semibold text-ink">{title}</p>
          {subtitle && <p className="text-[11px] text-ink-subtle">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
            copied
              ? 'border-[#16a34a]/40 bg-[#16a34a]/10 text-[#15803d] dark:text-[#4ade80]'
              : 'border-line bg-canvas text-ink hover:border-line-strong'
          }`}
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy snippet'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto bg-canvas p-4 font-mono text-[11px] leading-relaxed text-ink">{code}</pre>
    </div>
  );
}

export function WebAiSetupPage() {
  useEffect(() => {
    document.title = `Web AI Setup — ChatGPT, Claude, Gemini & Local Clients | ${BRAND.name}`;
  }, []);

  const [activeTab, setActiveTab] = useState<PlatformTab>('chatgpt');
  const [endpointMode, setEndpointMode] = useState<EndpointMode>('tunnel');
  const [tunnelOriginInput, setTunnelOriginInput] = useState('https://your-hostline-tunnel.trycloudflare.com');
  const [clientTokenInput, setClientTokenInput] = useState('');
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [portInput, setPortInput] = useState(String(BRAND.defaultPort));

  const cleanPort = useMemo(() => {
    const p = Number(portInput);
    return Number.isInteger(p) && p >= 1024 && p <= 65535 ? p : BRAND.defaultPort;
  }, [portInput]);

  const sanitizedTunnelOrigin = useMemo(() => {
    const trimmed = tunnelOriginInput.trim().replace(/\/+$/, '');
    if (!trimmed) return 'https://your-hostline-tunnel.trycloudflare.com';
    return trimmed.replace(/\/mcp$/i, '');
  }, [tunnelOriginInput]);

  const loopbackEndpoint = `http://${BRAND.loopbackHost}:${cleanPort}/mcp`;
  const resolvedEndpoint =
    endpointMode === 'tunnel' ? `${sanitizedTunnelOrigin}/mcp` : loopbackEndpoint;

  const effectiveToken = clientTokenInput.trim() || '<YOUR_HOSTLINE_CLIENT_TOKEN>';
  const authHeaderValue = `Bearer ${effectiveToken}`;
  const isCustomTokenProvided = clientTokenInput.trim().length > 0;

  const testPrompt =
    'Using Hostline MCP, run sys.snapshot and storage.volumes, then list the top-level files inside my primary allowlisted workspace root.';

  const chatgptJsonSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          name: 'Hostline Windows',
          transport: 'streamable-http',
          mcpServerUrl: resolvedEndpoint,
          authentication: {
            type: 'custom-header',
            headerName: 'Authorization',
            headerValue: authHeaderValue,
          },
          recommendedTools: ['sys.snapshot', 'storage.volumes', 'fs.list_directory', 'fs.read_file'],
        },
        null,
        2
      ),
    [resolvedEndpoint, authHeaderValue]
  );

  const claudeWebJsonSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          name: 'Hostline Windows',
          url: resolvedEndpoint,
          transport: 'streamable-http',
          headers: {
            Authorization: authHeaderValue,
          },
        },
        null,
        2
      ),
    [resolvedEndpoint, authHeaderValue]
  );

  const geminiCliConfig = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            hostline: {
              httpUrl: endpointMode === 'loopback' ? loopbackEndpoint : resolvedEndpoint,
              headers: {
                Authorization: authHeaderValue,
              },
            },
          },
        },
        null,
        2
      ),
    [endpointMode, loopbackEndpoint, resolvedEndpoint, authHeaderValue]
  );

  const antigravityConfig = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            hostline: {
              url: endpointMode === 'loopback' ? loopbackEndpoint : resolvedEndpoint,
              transport: 'http',
              headers: {
                Authorization: authHeaderValue,
              },
            },
          },
        },
        null,
        2
      ),
    [endpointMode, loopbackEndpoint, resolvedEndpoint, authHeaderValue]
  );

  const desktopConfigs = useMemo(
    () => [
      {
        id: 'claude-desktop',
        name: 'Claude Desktop',
        icon: 'claude',
        filePath: '%APPDATA%\\Claude\\claude_desktop_config.json',
        docsUrl: 'https://claude.ai/download',
        code: JSON.stringify(
          {
            mcpServers: {
              hostline: {
                type: 'http',
                url: loopbackEndpoint,
                headers: { Authorization: authHeaderValue },
              },
            },
          },
          null,
          2
        ),
      },
      {
        id: 'cursor',
        name: 'Cursor',
        icon: 'cursor',
        filePath: '%USERPROFILE%\\.cursor\\mcp.json',
        docsUrl: 'https://docs.cursor.com/context/model-context-protocol',
        code: JSON.stringify(
          {
            mcpServers: {
              hostline: {
                url: loopbackEndpoint,
                headers: { Authorization: authHeaderValue },
              },
            },
          },
          null,
          2
        ),
      },
      {
        id: 'vscode',
        name: 'VS Code Copilot',
        icon: 'vscode',
        filePath: '%APPDATA%\\Code\\User\\mcp.json',
        docsUrl: 'https://code.visualstudio.com/docs/copilot/chat/mcp-servers',
        code: JSON.stringify(
          {
            servers: {
              hostline: {
                type: 'http',
                url: loopbackEndpoint,
                headers: { Authorization: authHeaderValue },
              },
            },
          },
          null,
          2
        ),
      },
      {
        id: 'codex',
        name: 'Codex CLI',
        icon: 'codex',
        filePath: '%USERPROFILE%\\.codex\\config.toml',
        docsUrl: 'https://github.com/openai/codex',
        code: `[mcp_servers.hostline]\nurl = "${loopbackEndpoint}"\nbearer_token_env_var = "HOSTLINE_CODEX_TOKEN"\n# Set HOSTLINE_CODEX_TOKEN=${effectiveToken}`,
      },
    ],
    [loopbackEndpoint, authHeaderValue, effectiveToken]
  );

  return (
    <div className="bg-canvas py-10 sm:py-14 lg:py-16">
      <div className="hl-shell space-y-8 sm:space-y-10">
        {/* Header */}
        <section className="max-w-3xl">
          <p className="text-xs font-medium text-[#2563eb] dark:text-[#60a5fa]">
            Web AI &amp; Connector Setup
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl">
            Connect supported desktop, CLI, and Web AI clients safely.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
            Local tools (Claude Desktop, Codex CLI, Gemini CLI, Antigravity CLI) connect directly over{' '}
            <code className="font-mono text-ink">127.0.0.1:48721</code>. Cloud Web AI connectors (eligible ChatGPT and Claude Web plans) require an opt-in HTTPS tunnel; consumer Gemini Web does not currently support custom MCP URLs.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link to="/download" className="hl-btn-download">
              <span>Get Windows Installer</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link to="/live" className="hl-btn-secondary">
              <span>Open Live Console &amp; Tunnel</span>
            </Link>
            <Link to="/html-dev" className="hl-btn-secondary">
              <span>Explore Sample Preview</span>
            </Link>
          </div>
        </section>

        {/* Step 1: Live Value Customizer & Tunnel Mode */}
        <section className="rounded-xl border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-ink sm:text-lg">
                1. Prepare your connection values
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                Anything typed here stays in browser memory only and updates all Copy buttons below automatically.
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-line bg-canvas p-1 self-start">
              <button
                type="button"
                onClick={() => setEndpointMode('tunnel')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  endpointMode === 'tunnel'
                    ? 'bg-surface-subtle text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Web AI (HTTPS Tunnel)</span>
              </button>
              <button
                type="button"
                onClick={() => setEndpointMode('loopback')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  endpointMode === 'loopback'
                    ? 'bg-surface-subtle text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Laptop className="h-3.5 w-3.5" />
                <span>Local Loopback</span>
              </button>
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {endpointMode === 'tunnel' ? (
              <div className="md:col-span-2 lg:col-span-1">
                <label className="block text-xs font-semibold text-ink">
                  HTTPS Tunnel URL
                </label>
                <input
                  type="url"
                  value={tunnelOriginInput}
                  onChange={(e) => setTunnelOriginInput(e.target.value)}
                  placeholder="https://xxxx.trycloudflare.com"
                  className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink focus:border-[#2563eb] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-ink-subtle">
                  Generated by Hostline Controller option <span className="font-mono font-semibold text-ink">T</span> or{' '}
                  <Link to="/live" className="underline hover:text-ink">/live Security &amp; Tunnel</Link>.
                </p>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-ink">
                  Local Loopback Port
                </label>
                <input
                  type="number"
                  min={1024}
                  max={65535}
                  value={portInput}
                  onChange={(e) => setPortInput(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs tabular-nums text-ink focus:border-[#2563eb] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-ink-subtle">
                  Strictly bound to <span className="font-mono">127.0.0.1:{cleanPort}</span> on your PC.
                </p>
              </div>
            )}

            <div className="md:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-ink">
                  Client Bearer Token <span className="font-normal text-ink-subtle">(optional — volatile in-memory only)</span>
                </label>
                {isCustomTokenProvided && (
                  <button
                    type="button"
                    onClick={() => setClientTokenInput('')}
                    className="text-[11px] font-medium text-ink-muted hover:text-ink"
                  >
                    Clear token
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type={showTokenInput ? 'text' : 'password'}
                  value={clientTokenInput}
                  onChange={(e) => setClientTokenInput(e.target.value)}
                  placeholder="Paste client token from Controller [8] -> Reveal Vault, or leave blank for template placeholder"
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink focus:border-[#2563eb] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowTokenInput((v) => !v)}
                  className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink-muted hover:text-ink"
                >
                  {showTokenInput ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>{showTokenInput ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-subtle">
                <Lock className="h-3 w-3 shrink-0" />
                <span>
                  Never saved to localStorage. Rotate tokens anytime in Live Console or via Controller [8].
                </span>
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
            <CopyField
              label="Quick Windows Command: Start HTTPS Tunnel (Cloudflare)"
              hint="Or press T in Hostline Controller"
              value={`cloudflared tunnel --url http://127.0.0.1:${cleanPort}`}
            />
            <CopyField
              label="Quick Windows Command: Reveal Sealed Vault Tokens"
              hint="Run inside your Hostline install folder"
              value={`node "%LOCALAPPDATA%\\Hostline\\source\\agent\\hostline-agent.mjs" --reveal-vault`}
            />
          </div>
        </section>

        {/* Step 2: Choose AI Platform */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-center gap-2 border-b border-line pb-3">
            {[
              { id: 'chatgpt', label: 'ChatGPT Web', icon: 'chatgpt' },
              { id: 'claude', label: 'Claude Web', icon: 'claude' },
              { id: 'gemini', label: 'Gemini Web & CLI', icon: 'gemini' },
              { id: 'desktop', label: 'Desktop & IDE Apps', icon: 'cursor' },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as PlatformTab)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
                    active
                      ? 'border-ink bg-ink text-canvas'
                      : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
                  }`}
                >
                  <ServiceIcon name={tab.icon} size={16} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ChatGPT Web Guide */}
          {activeTab === 'chatgpt' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-5">
                <div className="rounded-xl border border-line bg-surface p-5">
                  <div className="flex items-center gap-3">
                    <ServiceIcon name="chatgpt" size={26} />
                    <div>
                      <h3 className="font-display text-lg font-semibold text-ink">ChatGPT Web Connectors</h3>
                      <p className="text-xs text-ink-muted">Developer Mode · Custom MCP Streamable HTTP</p>
                    </div>
                  </div>

                  <ol className="mt-5 space-y-3.5 text-xs leading-relaxed text-ink-muted sm:text-[13px]">
                    <li className="flex gap-3">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle font-mono text-[11px] font-semibold text-ink tabular-nums">
                        1
                      </span>
                      <span>
                        Start Hostline on Windows, then start an HTTPS tunnel via Hostline Controller (<strong className="text-ink">T</strong>) or <Link to="/live" className="underline text-ink">/live</Link>. ChatGPT servers need an <code className="font-mono text-ink">https://</code> URL because cloud servers cannot reach <code className="font-mono text-ink">127.0.0.1</code> directly.
                      </span>
                    </li>
                    <li className="flex gap-3">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle font-mono text-[11px] font-semibold text-ink tabular-nums">
                        2
                      </span>
                      <span>
                        Click <strong className="text-ink">Open ChatGPT Connectors</strong> below, enable <strong className="text-ink">Developer Mode</strong> inside Connectors → Advanced if prompted, and choose <strong className="text-ink">Create</strong>.
                      </span>
                    </li>
                    <li className="flex gap-3">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle font-mono text-[11px] font-semibold text-ink tabular-nums">
                        3
                      </span>
                      <span>
                        Copy the exact <strong className="text-ink">Name</strong>, <strong className="text-ink">MCP Server URL</strong>, and <strong className="text-ink">Bearer Authentication</strong> header values on the right.
                      </span>
                    </li>
                    <li className="flex gap-3">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle font-mono text-[11px] font-semibold text-ink tabular-nums">
                        4
                      </span>
                      <span>
                        Create the connector, enable it in a new ChatGPT chat (+ → Developer Mode / Sources), and paste the test prompt below. Every file write or command pauses in your Hostline Approval Queue until you allow it.
                      </span>
                    </li>
                  </ol>

                  <div className="mt-5 flex flex-wrap gap-2.5 border-t border-line pt-4">
                    <a
                      href="https://chatgpt.com/#settings/Connectors"
                      target="_blank"
                      rel="noreferrer"
                      className="hl-btn-download flex-1 min-w-[190px] justify-center"
                    >
                      <span>Open ChatGPT Connectors</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <a
                      href="https://chatgpt.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="hl-btn-secondary justify-center"
                    >
                      <span>ChatGPT Home</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </div>

              <div className="space-y-3 lg:col-span-7">
                <CopyField label="1. Connector Name" value="Hostline Windows" mono={false} />
                <CopyField
                  label="2. Description"
                  value="Local Windows file & terminal bridge with operator approval gates"
                  mono={false}
                />
                <CopyField
                  label="3. MCP Server URL"
                  hint={endpointMode === 'loopback' ? 'Switch to HTTPS Tunnel above for ChatGPT cloud' : 'HTTPS Streamable HTTP'}
                  value={resolvedEndpoint}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <CopyField label="4. Auth Header Name" value="Authorization" />
                  <CopyField
                    label="5. Auth Header Value (Bearer)"
                    value={authHeaderValue}
                    masked={isCustomTokenProvided}
                  />
                </div>
                <CopyField
                  label="6. Raw Bearer Token Only (if form asks for token without 'Bearer ')"
                  value={effectiveToken}
                  masked={isCustomTokenProvided}
                />
                <CopyField
                  label="7. Quick ChatGPT Verification Prompt"
                  value={testPrompt}
                  mono={false}
                />
                <CopyCodeBlock
                  title="Reference ChatGPT Connector Payload (JSON)"
                  code={chatgptJsonSnippet}
                />
              </div>
            </div>
          )}

          {/* Claude Web Guide */}
          {activeTab === 'claude' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-5">
                <div className="rounded-xl border border-line bg-surface p-5">
                  <div className="flex items-center gap-3">
                    <ServiceIcon name="claude" size={26} />
                    <div>
                      <h3 className="font-display text-lg font-semibold text-ink">Claude Web Connectors</h3>
                      <p className="text-xs text-ink-muted">claude.ai → Settings → Connectors → Custom Connector</p>
                    </div>
                  </div>

                  <ol className="mt-5 space-y-3.5 text-xs leading-relaxed text-ink-muted sm:text-[13px]">
                    <li className="flex gap-3">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle font-mono text-[11px] font-semibold text-ink tabular-nums">
                        1
                      </span>
                      <span>
                        Open <strong className="text-ink">Claude Connectors</strong> directly with the button below and click <strong className="text-ink">Add custom connector</strong>.
                      </span>
                    </li>
                    <li className="flex gap-3">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle font-mono text-[11px] font-semibold text-ink tabular-nums">
                        2
                      </span>
                      <span>
                        Paste the <strong className="text-ink">Integration Name</strong> and your <strong className="text-ink">Remote MCP Server URL</strong> (HTTPS tunnel URL ending in <code className="font-mono text-ink">/mcp</code>).
                      </span>
                    </li>
                    <li className="flex gap-3">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle font-mono text-[11px] font-semibold text-ink tabular-nums">
                        3
                      </span>
                      <span>
                        Supply your <strong className="text-ink">Authorization: Bearer</strong> credential (if your Claude plan only uses OAuth connectors or local Claude Desktop, use the Desktop tab for zero-tunnel <code className="font-mono text-ink">claude_desktop_config.json</code>).
                      </span>
                    </li>
                    <li className="flex gap-3">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle font-mono text-[11px] font-semibold text-ink tabular-nums">
                        4
                      </span>
                      <span>
                        Toggle Hostline on inside a Claude chat under Search &amp; Tools, then run the test prompt on the right.
                      </span>
                    </li>
                  </ol>

                  <div className="mt-5 flex flex-wrap gap-2.5 border-t border-line pt-4">
                    <a
                      href="https://claude.ai/settings/connectors"
                      target="_blank"
                      rel="noreferrer"
                      className="hl-btn-download flex-1 min-w-[190px] justify-center"
                    >
                      <span>Open Claude Connectors</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <a
                      href="https://claude.ai/"
                      target="_blank"
                      rel="noreferrer"
                      className="hl-btn-secondary justify-center"
                    >
                      <span>Claude Web</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </div>

              <div className="space-y-3 lg:col-span-7">
                <CopyField label="1. Connector / Integration Name" value="Hostline Windows" mono={false} />
                <CopyField label="2. Remote MCP Server URL" value={resolvedEndpoint} />
                <CopyField
                  label="3. Authorization Header"
                  value={`Authorization: ${authHeaderValue}`}
                  masked={isCustomTokenProvided}
                />
                <CopyField
                  label="4. Bearer Token Value"
                  value={effectiveToken}
                  masked={isCustomTokenProvided}
                />
                <CopyField
                  label="5. Verification Test Prompt"
                  value={testPrompt}
                  mono={false}
                />
                <CopyCodeBlock title="Claude Connector Reference JSON" code={claudeWebJsonSnippet} />
              </div>
            </div>
          )}

          {/* Gemini Web & CLI Guide */}
          {activeTab === 'gemini' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-5">
                <div className="rounded-xl border border-line bg-surface p-5">
                  <div className="flex items-center gap-3">
                    <ServiceIcon name="gemini" size={26} />
                    <div>
                      <h3 className="font-display text-lg font-semibold text-ink">Gemini Web, AI Studio &amp; Gemini CLI</h3>
                      <p className="text-xs text-ink-muted">Direct MCP via Gemini CLI / Antigravity + Web workflow</p>
                    </div>
                  </div>

                  <div className="mt-4 rounded-lg border border-line bg-surface-subtle p-3.5 text-xs leading-relaxed text-ink-muted">
                    <strong className="text-ink">Important platform note:</strong> Consumer <code className="font-mono text-ink">gemini.google.com</code> does not currently expose a custom external HTTP MCP settings dialog like ChatGPT Developer Mode or Claude Connectors. Google&apos;s official MCP path is <strong className="text-ink">Gemini CLI</strong> and <strong className="text-ink">Antigravity CLI</strong> — both connect natively to Hostline over loopback with zero tunnels!
                  </div>

                  <ol className="mt-4 space-y-3 text-xs leading-relaxed text-ink-muted sm:text-[13px]">
                    <li className="flex gap-3">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle font-mono text-[11px] font-semibold text-ink tabular-nums">
                        1
                      </span>
                      <span>
                        Install or launch <strong className="text-ink">Gemini CLI</strong> (<code className="font-mono text-ink">npm i -g @google/gemini-cli</code>) or <strong className="text-ink">Antigravity CLI</strong>.
                      </span>
                    </li>
                    <li className="flex gap-3">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle font-mono text-[11px] font-semibold text-ink tabular-nums">
                        2
                      </span>
                      <span>
                        Copy the exact <code className="font-mono text-ink">settings.json</code> or <code className="font-mono text-ink">mcp.json</code> config on the right using the config path Copy button.
                      </span>
                    </li>
                    <li className="flex gap-3">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface-subtle font-mono text-[11px] font-semibold text-ink tabular-nums">
                        3
                      </span>
                      <span>
                        Run <code className="font-mono text-ink">/mcp</code> inside Gemini CLI or run the verification prompt to confirm tools load cleanly.
                      </span>
                    </li>
                  </ol>

                  <div className="mt-5 flex flex-wrap gap-2.5 border-t border-line pt-4">
                    <a
                      href="https://gemini.google.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="hl-btn-secondary flex-1 justify-center"
                    >
                      <span>Open Gemini Web</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <a
                      href="https://aistudio.google.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="hl-btn-download flex-1 justify-center"
                    >
                      <span>Google AI Studio</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </div>

              <div className="space-y-4 lg:col-span-7">
                <CopyField
                  label="Gemini CLI Config Path (Windows)"
                  value="%USERPROFILE%\.gemini\settings.json"
                />
                <CopyCodeBlock
                  title="Gemini CLI — ~/.gemini/settings.json"
                  subtitle="Connects directly to Hostline Streamable HTTP"
                  code={geminiCliConfig}
                />
                <CopyField
                  label="Antigravity CLI Config Path (Windows)"
                  value="%USERPROFILE%\.antigravity\mcp.json"
                />
                <CopyCodeBlock
                  title="Antigravity CLI — ~/.antigravity/mcp.json"
                  code={antigravityConfig}
                />
                <CopyField label="Gemini CLI / Antigravity Verification Prompt" value={testPrompt} mono={false} />
              </div>
            </div>
          )}

          {/* Desktop & IDE Clients */}
          {activeTab === 'desktop' && (
            <div className="grid gap-5 md:grid-cols-2">
              {desktopConfigs.map((item) => (
                <div key={item.id} className="space-y-3 rounded-xl border border-line bg-surface p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <ServiceIcon name={item.icon} size={22} />
                      <h3 className="font-display text-base font-semibold text-ink">{item.name}</h3>
                    </div>
                    <a
                      href={item.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
                    >
                      <span>Official docs</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <CopyField label="Windows Config File Path" value={item.filePath} />
                  <CopyCodeBlock title="Ready-to-paste configuration" code={item.code} />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Quick beginner helper strip */}
        <section className="rounded-xl border border-line bg-surface-subtle p-5 sm:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <Terminal className="mt-0.5 h-5 w-5 shrink-0 text-ink" />
              <div>
                <h3 className="font-display text-sm font-semibold text-ink sm:text-base">
                  Always check write authorization before connecting cloud AI tools
                </h3>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-muted">
                  Keep sensitive folders as <strong className="text-ink">Read-Only</strong> in Hostline, only grant <strong className="text-ink">Read &amp; Write</strong> on dedicated project folders, and leave write/delete/command confirmations enabled so every action pauses for your click.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <Link to="/live" className="hl-btn-primary">
                Manage Live Folders &amp; Approvals
              </Link>
              <Link to="/docs/integrations" className="hl-btn-secondary">
                Full Integration Docs
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
