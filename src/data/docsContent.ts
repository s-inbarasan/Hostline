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
      'Step-by-step guide to downloading, running the one-time Windows setup, and opening your Desktop Controller.',
    updatedAt: 'December 2026',
    readingTime: '4 min read',
    sections: [
      {
        heading: 'How the one-time setup works',
        paragraphs: [
          `Hostline uses a single plain-text Windows setup script (${BRAND.installerFilename}) built for Windows 10 (22H2+) and Windows 11. It checks your system first, shows every planned folder and port clearly, and waits for you to type yes before changing anything.`,
          'No administrator rights are needed. It keeps your existing files untouched, creates a single Desktop shortcut named Hostline, and cleans up automatically if an update ever fails.',
        ],
        bullets: [
          'Checks Windows version, PowerShell, and Node.js 20+ (offers guided winget setup if missing).',
          'Finds a safe writable folder automatically across LocalAppData, AppData, UserProfile, or Documents.',
          'Verifies port 48721 is free without closing any of your running programs.',
          'Locks generated tokens inside Windows DPAPI encryption (vault.dpapi.json).',
          'Creates a single Hostline icon on your Desktop to start, stop, update, or scan tools anytime.',
        ],
      },
      {
        heading: 'Optional: verify the setup file locally',
        paragraphs: [
          `You can inspect ${BRAND.installerFilename} in Notepad before running it or check its local SHA-256 fingerprint in PowerShell:`,
        ],
        code: {
          label: 'PowerShell — Check file fingerprint',
          language: 'powershell',
          content: `Get-FileHash .\\${BRAND.installerFilename} -Algorithm SHA256`,
        },
      },
      {
        heading: 'Easy uninstall',
        paragraphs: [
          `Run ${BRAND.uninstallerFilename} anytime to remove the Hostline folder and Desktop shortcut after confirmation. Your personal project folders and Windows settings are never deleted.`,
        ],
      },
    ],
  },
  {
    slug: 'security',
    title: 'Privacy & Safety',
    summary:
      'How Hostline keeps AI access private on your computer with approved folders, separate app keys, and confirmation prompts.',
    updatedAt: 'December 2026',
    readingTime: '5 min read',
    sections: [
      {
        heading: 'Private to your computer by default',
        paragraphs: [
          `Hostline runs only on ${BRAND.loopbackHost}:${BRAND.defaultPort}. No internet relay, remote tunnel, or cloud account is turned on.`,
        ],
        table: {
          headers: ['Safety rule', 'Default setting', 'What it does'],
          rows: [
            ['Local address', `${BRAND.loopbackHost}:${BRAND.defaultPort}`, 'Only apps on this PC can talk to Hostline'],
            ['Remote sharing', 'Off', 'Blocks incoming internet traffic unless you enable a tunnel'],
            ['Shared folders', 'None (empty list)', 'AI apps cannot read files until you add a folder'],
            ['Write & delete guard', 'Ask first', 'Shows an approval card before modifying or deleting files'],
            ['Key storage', 'Windows DPAPI', 'Encrypts saved access keys under your Windows user profile'],
          ],
        },
      },
      {
        heading: 'Folder boundary checks',
        paragraphs: [
          'Every time an AI app asks to read or save a file, Hostline resolves shortcuts, junctions, and relative paths right before running the action. Anything pointing outside your approved folders is blocked automatically.',
        ],
      },
      {
        heading: 'Command and app controls',
        paragraphs: [
          'Only programs you specifically allow can be started, and each AI app (ChatGPT, Claude, Gemini, Codex, Antigravity) uses its own separate token so pausing one never disrupts the others.',
        ],
      },
    ],
  },
  {
    slug: 'architecture',
    title: 'How It Works',
    summary:
      'Simple overview of how the browser dashboard, local safety agent, and Windows tools work together.',
    updatedAt: 'December 2026',
    readingTime: '4 min read',
    sections: [
      {
        heading: 'Three clean parts',
        paragraphs: [
          'Hostline separates the browser control panel from your Windows machine so web pages never get direct system access without your local agent checking every step first.',
        ],
        table: {
          headers: ['Part', 'Folder', 'Role'],
          rows: [
            ['Web console & docs', 'src/', 'Clean dashboard UI, guides, installer page, and safe offline preview.'],
            ['Local Windows agent', 'agent/', 'Runs on 127.0.0.1:48721, checks folder & command rules, and encrypts keys.'],
            ['Windows setup scripts', 'public/installers/', 'Readable one-time installer, Desktop controller, and uninstaller.'],
          ],
        },
      },
      {
        heading: 'Closing Chrome does not stop the agent',
        paragraphs: [
          'You can close the Hostline Chrome tab anytime while your AI apps continue working safely. Opening your Desktop shortcut brings the dashboard right back.',
        ],
      },
    ],
  },
  {
    slug: 'integrations',
    title: 'AI Tool Setup',
    summary:
      'Connect ChatGPT, Claude, Gemini, Codex, Antigravity, and other AI tools with separate permission scopes.',
    updatedAt: 'December 2026',
    readingTime: '4 min read',
    sections: [
      {
        heading: 'Streamable HTTP setup inside the dashboard',
        paragraphs: [
          `Inside the dashboard (/live or /html-dev), open Connections to generate a scoped Bearer token and copy or download a Streamable HTTP config snippet using protocol revision ${BRAND.protocolVersion}.`,
          'Browser pairing codes unlock only the local dashboard. AI tools always use their own separate Bearer token created via Add client or Rotate key.',
        ],
        code: {
          label: 'Example config for Claude (Streamable HTTP)',
          language: 'json',
          content: `{
  "mcpServers": {
    "hostline": {
      "type": "http",
      "url": "http://${BRAND.loopbackHost}:${BRAND.defaultPort}/mcp",
      "headers": {
        "Authorization": "Bearer <CLAUDE_TOKEN>"
      }
    }
  }
}`,
        },
      },
      {
        heading: 'Supported AI tools',
        paragraphs: [
          'Use your local loopback URL on the same PC, or enable the verified HTTPS tunnel when connecting remote AI apps.',
        ],
        table: {
          headers: ['AI Tool', 'Connection', 'Recommended access'],
          rows: [
            ['ChatGPT', 'Streamable HTTP · HTTPS tunnel', 'Read-only folders + connector Bearer token'],
            ['Claude', 'Streamable HTTP', 'Approved folders + ask before writes/commands'],
            ['Gemini', 'Streamable HTTP', 'Approved folders + tool discovery'],
            ['Codex', 'Streamable HTTP', 'Approved folders + optional terminal scope'],
            ['Antigravity', 'Streamable HTTP', 'Approved folders + search + tool discovery'],
            ['Other AI tools', 'Streamable HTTP (JSON-RPC 2.0)', 'Custom per-tool scopes and Bearer token'],
          ],
        },
      },
    ],
  },
  {
    slug: 'configuration',
    title: 'Settings & Files',
    summary:
      'Where Hostline stores settings safely inside %LOCALAPPDATA%\\Hostline\\config\\agent.json.',
    updatedAt: 'December 2026',
    readingTime: '3 min read',
    sections: [
      {
        heading: 'Default settings file',
        paragraphs: [
          'Passwords and tokens are never saved in plain text inside agent.json. Only safe preferences like your port number, approved folder paths, and confirmation prompts live here.',
        ],
        code: {
          label: '%LOCALAPPDATA%\\Hostline\\config\\agent.json',
          language: 'json',
          content: `{
  "version": "${BRAND.version}",
  "host": "${BRAND.loopbackHost}",
  "port": ${BRAND.defaultPort},
  "allowedOrigins": [],
  "allowedRoots": [],
  "allowedExecutables": [],
  "allowScriptHosts": false,
  "confirmOnWrite": true,
  "confirmOnDelete": true,
  "confirmOnExec": true,
  "confirmOnProcessTerminate": true,
  "confirmOnOutsideCwd": true,
  "tunnel": {
    "enabled": false,
    "provider": "none",
    "customUrl": null,
    "webAiOrigins": []
  }
}`,
        },
      },
    ],
  },
  {
    slug: 'troubleshooting',
    title: 'Troubleshooting',
    summary:
      'Quick answers if port 48721 is busy, a folder gets blocked, or the console appears offline.',
    updatedAt: 'December 2026',
    readingTime: '3 min read',
    sections: [
      {
        heading: 'Port 48721 is already in use',
        paragraphs: [
          'The setup script never force-closes your existing apps. You can check which program uses port 48721 in PowerShell or choose another port in settings.',
        ],
        code: {
          label: 'PowerShell — Check port 48721',
          language: 'powershell',
          content: `Get-NetTCPConnection -LocalPort ${BRAND.defaultPort} -State Listen |
  Select-Object LocalAddress, LocalPort, OwningProcess`,
        },
      },
      {
        heading: 'Folder access denied',
        paragraphs: [
          'Make sure the folder is added under Home → Approvals & File Access in your dashboard. Shortcuts or symlinks pointing outside your allowed folders are blocked for safety.',
        ],
      },
      {
        heading: 'Dashboard shows Offline',
        paragraphs: [
          'Double-click your Hostline Desktop shortcut to start the local agent, then refresh the Live Console tab. Remember that /html-dev is an offline sample mode that never contacts your PC.',
        ],
      },
    ],
  },
  {
    slug: 'api',
    title: 'API Reference',
    summary:
      'Local HTTP endpoints, live event updates, and standard JSON responses on 127.0.0.1:48721.',
    updatedAt: 'December 2026',
    readingTime: '4 min read',
    sections: [
      {
        heading: 'Response format',
        paragraphs: [
          'Every API call returns a clean JSON response with a request ID, timestamp, and either data or a clear error code.',
        ],
        code: {
          label: 'TypeScript — API response shape',
          language: 'typescript',
          content: `export interface ApiResponse<T> {
  ok: true;
  requestId: string;
  timestamp: string;
  data: T;
}`,
        },
      },
      {
        heading: 'Available endpoints',
        paragraphs: [
          'State-changing POST/DELETE requests require both your operator Bearer token and matching X-Hostline-CSRF header.',
        ],
        table: {
          headers: ['Method', 'Endpoint', 'Purpose'],
          rows: [
            ['GET', '/api/v1/health', 'Check agent status and version.'],
            ['GET', '/api/v1/system', 'Read Windows info and detected developer tools.'],
            ['GET', '/api/v1/storage/volumes', 'List drives and available disk space.'],
            ['GET', '/api/v1/fs/list', 'Browse files inside approved folders.'],
            ['GET', '/api/v1/mcp/clients', 'View connected AI apps and access scopes.'],
            ['GET', '/api/v1/mcp/activity', 'Read activity history.'],
            ['GET', '/api/v1/security/policy', 'Inspect active safety rules.'],
            ['GET', '/api/v1/events', 'Live event updates for the dashboard.'],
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
