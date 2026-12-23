import { BRAND } from '../config/brand';

export interface DocSectionBlock {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  code?: {
    label: string;
    language: string;
    content: string;
  };
  table?: {
    headers: string[];
    rows: string[][];
  };
}

export interface DocPageData {
  slug: string;
  title: string;
  summary: string;
  updatedAt: string;
  readingTime: string;
  sections: DocSectionBlock[];
}

export const DOC_PAGES: DocPageData[] = [
  {
    slug: 'installation',
    title: 'Installation',
    summary:
      'Complete walkthrough of the discovery-first Windows bootstrapper, verification checks, and post-install setup.',
    updatedAt: 'December 2026',
    readingTime: '4 min read',
    sections: [
      {
        heading: 'How the Windows bootstrapper works',
        paragraphs: [
          `Hostline ships a single readable batch script (${BRAND.installerFilename}) designed for Windows 10 (22H2+) and Windows 11 (x64 and arm64). It inspects your environment first, explains every directory and port it plans to use, and stops for explicit confirmation before writing anything to disk.`,
          'The script never silently crawls personal directories, never modifies Windows Defender rules, and never terminates unrelated processes occupying port 48721.',
        ],
        bullets: [
          'Verifies Windows version and CPU architecture (AMD64 or ARM64).',
          'Reads volume metadata only (drive letter, label, filesystem, total and free bytes).',
          'Checks availability of Node.js, Git, PowerShell 7, winget, and Google Chrome.',
          'Probes loopback port 127.0.0.1:48721 for conflicts without killing existing PIDs.',
          'Creates %LOCALAPPDATA%\\Hostline only after explicit "yes" confirmation.',
          'Offers an optional Desktop shortcut using hostline.ico.',
        ],
      },
      {
        heading: 'Current preview release boundary',
        paragraphs: [
          `The downloadable ${BRAND.installerFilename} in version ${BRAND.version} is a preview discovery bootstrapper. Signed native binaries are not automatically fetched from a remote server until release signing infrastructure is published.`,
        ],
        code: {
          label: 'PowerShell — Verify checksum before installing native release',
          language: 'powershell',
          content: `Get-FileHash .\\${BRAND.installerFilename} -Algorithm SHA256
Get-Content .\\checksums.txt`,
        },
      },
      {
        heading: 'Clean uninstall',
        paragraphs: [
          `Running ${BRAND.uninstallerFilename} removes %LOCALAPPDATA%\\Hostline and the optional Desktop shortcut after asking for confirmation. User repositories, documents, and unrelated Windows services are left intact.`,
        ],
      },
    ],
  },
  {
    slug: 'security',
    title: 'Security Model',
    summary:
      'Architectural security controls: loopback binding, DPAPI secrets, origin validation, CSRF tokens, allowlists, and policy enforcement.',
    updatedAt: 'December 2026',
    readingTime: '6 min read',
    sections: [
      {
        heading: 'Loopback-only by default',
        paragraphs: [
          `The native Hostline agent binds strictly to ${BRAND.loopbackHost}:${BRAND.defaultPort}. No LAN socket, UPnP mapping, or remote relay tunnel is opened at install time. Exposure beyond loopback requires manual opt-in and TLS configuration.`,
        ],
        table: {
          headers: ['Control', 'Default state', 'Enforcement layer'],
          rows: [
            ['Bind address', `${BRAND.loopbackHost}:${BRAND.defaultPort}`, 'Agent HTTP listener'],
            ['Remote tunnel', 'Disabled', 'Tunnel manager'],
            ['Allowed directories', 'Empty list (0 roots)', 'Canonical path resolver'],
            ['CSRF protection', 'Required on mutations', 'HTTP middleware'],
            ['Origin validation', 'Exact dashboard origin', 'HTTP middleware'],
            ['Secret storage', 'Windows DPAPI (CurrentUser)', 'Vault service'],
          ],
        },
      },
      {
        heading: 'Directory allowlists and canonical checks',
        paragraphs: [
          'Every filesystem tool resolves symlinks, Windows directory junctions, and relative traversal segments (..) before evaluating access against your allowlist. Requests targeting paths outside approved roots return PATH_OUTSIDE_ALLOWLIST immediately.',
        ],
      },
      {
        heading: 'Command execution policies',
        paragraphs: [
          'Commands pass through a policy filter before spawning a child shell. Elevated runs, destructive recursive deletes, registry mutations, and remote download-and-execute patterns are either blocked or routed to an interactive confirmation prompt.',
          'Each AI client holds its own revocable token, session ID, timeout budget, and tool category permissions. Revoking one client immediately stops its queued calls without disrupting other clients.',
        ],
      },
    ],
  },
  {
    slug: 'architecture',
    title: 'Architecture',
    summary:
      'Separation between the public site, local Chrome dashboard, shared protocol contracts, and the native Windows agent.',
    updatedAt: 'December 2026',
    readingTime: '5 min read',
    sections: [
      {
        heading: 'Four-layer workspace structure',
        paragraphs: [
          'Hostline separates presentation, transport contracts, and host execution so that the browser interface never assumes direct operating-system privileges.',
        ],
        table: {
          headers: ['Layer', 'Location', 'Responsibility'],
          rows: [
            ['Web frontend & docs', 'src/', 'Public marketing site, docs, installer page, and sample dashboard preview.'],
            ['Protocol contracts', 'packages/protocol/', 'Strict TypeScript envelopes, events, MCP schemas, and error codes.'],
            ['Agent adapter', 'packages/agent-stub/', 'Authenticated loopback HTTP + SSE client (zero mock fallbacks).'],
            ['Windows installer', 'public/installers/', 'Discovery-first batch bootstrapper and uninstaller scripts.'],
          ],
        },
      },
      {
        heading: 'Multi-client execution isolation',
        paragraphs: [
          'ChatGPT, Claude, Codex, Gemini, and custom MCP clients connect via independent authenticated sessions. Each client maintains its own request queue, execution context, working directory defaults, timeout limit, cancellation handle, and audit trail.',
          'Write operations targeting overlapping file paths are serialized by a path-scoped advisory lock inside the native agent to prevent corrupted partial writes.',
        ],
      },
      {
        heading: 'Browser tab vs. background agent lifecycle',
        paragraphs: [
          'Closing the Chrome tab displaying the Hostline dashboard never stops the Windows background agent. The dashboard registers a beforeunload guard whenever active terminals or tool calls are running, and cleanly reconnects via SSE after a refresh.',
        ],
      },
    ],
  },
  {
    slug: 'integrations',
    title: 'AI Client Integrations',
    summary:
      'Configure ChatGPT, Claude, Codex, Gemini, and compatible MCP clients using independent scoped tokens.',
    updatedAt: 'December 2026',
    readingTime: '5 min read',
    sections: [
      {
        heading: 'Transport options',
        paragraphs: [
          `Hostline supports MCP protocol revision ${BRAND.protocolVersion} over Streamable HTTP (recommended for concurrent desktop clients) and a lightweight stdio bridge wrapper for local CLI tools.`,
        ],
        code: {
          label: 'Example MCP client entry (Claude Desktop / compatible stdio host)',
          language: 'json',
          content: `{
  "mcpServers": {
    "hostline-local": {
      "command": "C:\\\\Users\\\\<user>\\\\AppData\\\\Local\\\\Hostline\\\\bin\\\\hostline-stdio.exe",
      "args": ["--endpoint", "http://${BRAND.loopbackHost}:${BRAND.defaultPort}/mcp"],
      "env": {
        "HOSTLINE_CLIENT_ID": "claude-desktop"
      }
    }
  }
}`,
        },
      },
      {
        heading: 'Recommended per-client permissions',
        paragraphs: [
          'Issue one token per client instead of sharing a single credential. Read-heavy workflows such as code review can omit terminal execution entirely.',
        ],
        table: {
          headers: ['Client', 'Transport', 'Suggested scope'],
          rows: [
            ['Claude Desktop', 'stdio bridge', 'Filesystem (read/write on workspace) + Search + Terminal (confirm)'],
            ['ChatGPT', 'Streamable HTTP / named tunnel', 'Filesystem (read-only) + System discovery'],
            ['Codex CLI', 'stdio bridge', 'Filesystem + Terminal (allowlist cwd) + Process list'],
            ['Antigravity CLI', 'Streamable HTTP', 'Filesystem (read/write on workspace) + Search + System'],
          ],
        },
      },
    ],
  },
  {
    slug: 'configuration',
    title: 'Configuration',
    summary:
      'Reference configuration schema stored under %LOCALAPPDATA%\\Hostline\\config\\agent.json.',
    updatedAt: 'December 2026',
    readingTime: '4 min read',
    sections: [
      {
        heading: 'Default agent configuration',
        paragraphs: [
          'Secrets are never stored in plaintext inside agent.json. Only non-sensitive operational defaults, directory root references, and policy thresholds reside in the JSON config file.',
        ],
        code: {
          label: '%LOCALAPPDATA%\\Hostline\\config\\agent.json',
          language: 'json',
          content: `{
  "bindHost": "${BRAND.loopbackHost}",
  "port": ${BRAND.defaultPort},
  "tlsMode": "loopback-http",
  "requireOriginMatch": true,
  "requireCsrfHeader": true,
  "remoteTunnel": {
    "enabled": false,
    "provider": "none"
  },
  "execution": {
    "defaultTimeoutMs": 30000,
    "maxRequestBodyBytes": 2097152,
    "confirmOnDelete": true,
    "confirmOnProcessTerminate": true
  },
  "allowedRoots": []
}`,
        },
      },
      {
        heading: 'Environment overrides',
        paragraphs: [
          'For scripted developer setups, HOSTLINE_PORT and HOSTLINE_LOG_LEVEL override the file defaults at startup. Host binding overrides reject non-loopback addresses unless explicit TLS configuration is present.',
        ],
      },
    ],
  },
  {
    slug: 'troubleshooting',
    title: 'Troubleshooting',
    summary:
      'Resolve port conflicts, browser reconnection failures, denied file paths, and token mismatches.',
    updatedAt: 'December 2026',
    readingTime: '3 min read',
    sections: [
      {
        heading: 'Port 48721 is already in use',
        paragraphs: [
          'The bootstrapper warns instead of killing an existing listener. Inspect which PID owns the port before choosing an alternate loopback port.',
        ],
        code: {
          label: 'PowerShell — Inspect owning PID',
          language: 'powershell',
          content: `Get-NetTCPConnection -LocalPort ${BRAND.defaultPort} -State Listen |
  Select-Object LocalAddress, LocalPort, OwningProcess |
  Format-Table -AutoSize`,
        },
      },
      {
        heading: 'PATH_OUTSIDE_ALLOWLIST errors',
        paragraphs: [
          'Verify that the requested path resides inside an approved directory root under Security & Permissions. Symlinks pointing outside an allowed root are intentionally rejected.',
        ],
      },
      {
        heading: 'Dashboard shows Offline or Reconnecting',
        paragraphs: [
          'Browser tabs retain cached read views when the agent stops or restarts. Confirm the local service process is running, then use Reconnect or reload the page. Note that /html-dev is a standalone simulation with its own manual connection toggle.',
        ],
      },
    ],
  },
  {
    slug: 'api',
    title: 'Local API Contracts',
    summary:
      'Authenticated localhost HTTP endpoints, SSE event stream, structured response envelopes, and error codes.',
    updatedAt: 'December 2026',
    readingTime: '5 min read',
    sections: [
      {
        heading: 'Response envelope',
        paragraphs: [
          'Every endpoint returns a deterministic envelope containing a correlation requestId and ISO 8601 timestamp. Errors always map to explicit codes from packages/protocol/envelope.ts.',
        ],
        code: {
          label: 'TypeScript — Envelope contract',
          language: 'typescript',
          content: `export interface ApiResponse<T> {
  ok: true;
  requestId: string;
  timestamp: string;
  data: T;
}

export interface ApiErrorResponse {
  ok: false;
  requestId: string;
  timestamp: string;
  error: {
    code: 'AUTH_REQUIRED' | 'PATH_OUTSIDE_ALLOWLIST' | 'COMMAND_POLICY_BLOCKED' | 'AGENT_OFFLINE';
    message: string;
    requestId: string;
    retryable: boolean;
  };
}`,
        },
      },
      {
        heading: 'Core endpoint map',
        paragraphs: [
          'All non-GET endpoints require both Authorization: Bearer <token> and X-Hostline-CSRF headers matching the active dashboard session.',
        ],
        table: {
          headers: ['Method', 'Path', 'Description'],
          rows: [
            ['GET', '/api/v1/health', 'Liveness check, agent version, and uptime.'],
            ['GET', '/api/v1/system', 'OS specs, CPU, RAM, and detected runtimes.'],
            ['GET', '/api/v1/storage/volumes', 'Enumerated volume metadata and health.'],
            ['GET', '/api/v1/fs/list', 'Paginated listing strictly inside allowlisted roots.'],
            ['GET', '/api/v1/terminals', 'Active independent terminal sessions.'],
            ['GET', '/api/v1/processes', 'Snapshot of running Windows processes and PIDs.'],
            ['GET', '/api/v1/mcp/clients', 'Registered AI clients, scopes, and queue state.'],
            ['GET', '/api/v1/mcp/activity', 'Auditable tool-call history records.'],
            ['GET', '/api/v1/security/policy', 'Active loopback, CSRF, and policy settings.'],
            ['GET', '/api/v1/events', 'Server-Sent Events stream for live updates.'],
          ],
        },
      },
    ],
  },
];

export function getDocPage(slug?: string): DocPageData | undefined {
  if (!slug) return undefined;
  return DOC_PAGES.find((page) => page.slug === slug);
}
