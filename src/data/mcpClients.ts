import type { OpenLocationRequest } from '../../packages/protocol';
import { BRAND } from '../config/brand';

export type McpSupportStatus = 'supported-tested' | 'supported-unverified' | 'not-supported';

export interface McpClientGuide {
  id: string;
  label: string;
  iconSlug: string;
  supportStatus: McpSupportStatus;
  supportLabel: string;
  requiresTunnel: boolean;
  accountRequirement?: string;
  authNote: string;
  transportLabel: string;
  configLocationWindows: string;
  configLocationMacLinux: string;
  openTargetId?: OpenLocationRequest['targetId'];
  supportsCustomIcons: boolean;
  supportsMcpResources: boolean;
  supportsInteractiveApps: boolean;
  platformLimitation: string;
  steps: string[];
  troubleshooting: string[];
  buildSnippet: (endpoint: string) => string;
  snippetLabel: string;
  snippetLanguage: string;
}

export const MCP_CLIENT_GUIDES: McpClientGuide[] = [
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    iconSlug: 'chatgpt',
    supportStatus: 'supported-unverified',
    supportLabel: 'Supported · tunnel',
    requiresTunnel: true,
    accountRequirement: 'Use your ChatGPT connector / Developer Mode settings with a verified HTTPS tunnel URL.',
    authNote: 'Uses a scoped Bearer token generated via Add client or Rotate key above (separate from your dashboard pairing code).',
    transportLabel: 'Streamable HTTP connector',
    configLocationWindows: 'ChatGPT Settings → Connectors / Developer Mode',
    configLocationMacLinux: 'ChatGPT Settings → Connectors / Developer Mode',
    supportsCustomIcons: false,
    supportsMcpResources: true,
    supportsInteractiveApps: false,
    platformLimitation:
      'ChatGPT connects to Hostline through your active HTTPS tunnel using Streamable HTTP and Bearer auth. Hostline never claims it can alter ChatGPT interface chrome.',
    steps: [
      'Enable an HTTPS tunnel under Security (or Monitor → Start tunnel) and wait until reachability is verified.',
      'Click "Rotate key" on ChatGPT (or "Add client") above to copy a scoped Bearer token.',
      'Keep ChatGPT scoped to system and filesystem read-only until write access is needed.',
      'Add the HTTPS /mcp URL and Bearer token inside ChatGPT Connectors, then run sys.snapshot to confirm.',
    ],
    troubleshooting: [
      'A 403 ORIGIN_REJECTED error means an unallowlisted Origin header was sent.',
      'A 401 AUTH_REQUIRED error indicates a missing, mistyped, paused, or rotated client token.',
      'Never forward port 48721 directly on your home router; always use an HTTPS tunnel.',
    ],
    snippetLabel: 'chatgpt-connector.json',
    snippetLanguage: 'json',
    buildSnippet: (endpoint) =>
      JSON.stringify(
        {
          name: 'Hostline',
          transport: 'streamable-http',
          endpoint,
          headers: {
            Authorization: 'Bearer <CHATGPT_TOKEN>',
          },
          recommendedScopes: ['system', 'filesystem'],
        },
        null,
        2
      ),
  },
  {
    id: 'claude',
    label: 'Claude',
    iconSlug: 'claude',
    supportStatus: 'supported-tested',
    supportLabel: 'Supported',
    requiresTunnel: false,
    authNote: 'Uses a scoped Bearer token generated via Add client or Rotate key above (distinct from your dashboard pairing code).',
    transportLabel: 'Streamable HTTP',
    configLocationWindows: 'Claude Connectors settings or claude_desktop_config.json',
    configLocationMacLinux: 'Claude Connectors settings or claude_desktop_config.json',
    openTargetId: 'claude-desktop-config',
    supportsCustomIcons: false,
    supportsMcpResources: true,
    supportsInteractiveApps: true,
    platformLimitation:
      'Claude connects over Streamable HTTP with Bearer authentication. Use your local loopback URL on the same PC or your verified HTTPS tunnel URL when connecting remotely.',
    steps: [
      'Start the local Hostline agent from your Desktop shortcut (option 1: Start Hostline).',
      'Click "Rotate key" on Claude (or "Add client") above to copy a scoped Bearer token.',
      'Paste the /mcp URL and snippet below into Claude settings or config.',
      'Run sys.snapshot in Claude to verify real tool execution.',
    ],
    troubleshooting: [
      'Confirm your config JSON has no trailing commas.',
      'If connecting remotely, verify your HTTPS tunnel status shows Connected in Monitor.',
      'If a write tool waits or returns APPROVAL_DENIED, approve it from Home → Approvals & File Access.',
    ],
    snippetLabel: 'claude-mcp.json',
    snippetLanguage: 'json',
    buildSnippet: (endpoint) =>
      JSON.stringify(
        {
          mcpServers: {
            hostline: {
              type: 'http',
              url: endpoint,
              headers: {
                Authorization: 'Bearer <CLAUDE_TOKEN>',
              },
            },
          },
        },
        null,
        2
      ),
  },
  {
    id: 'gemini',
    label: 'Gemini',
    iconSlug: 'gemini',
    supportStatus: 'supported-tested',
    supportLabel: 'Supported',
    requiresTunnel: false,
    authNote: 'Uses a scoped Bearer token created automatically via Add client above.',
    transportLabel: 'Streamable HTTP',
    configLocationWindows: '%USERPROFILE%\\.gemini\\settings.json',
    configLocationMacLinux: '~/.gemini/settings.json',
    openTargetId: 'hostline-data',
    supportsCustomIcons: false,
    supportsMcpResources: true,
    supportsInteractiveApps: false,
    platformLimitation:
      'Connects over Streamable HTTP with Bearer auth. Note that consumer gemini.google.com chat currently restricts custom third-party HTTP MCP URLs; use a compatible Gemini MCP environment.',
    steps: [
      'Start Hostline locally (Desktop Controller option 1: Start Hostline).',
      'Click "Add client" above to create a scoped Gemini Bearer token.',
      'Add the hostline entry below to your Gemini MCP settings.',
      'Run /mcp and test sys.snapshot or fs.list_directory.',
    ],
    troubleshooting: [
      'Verify httpUrl points to your active /mcp endpoint (local loopback or HTTPS tunnel).',
      'Check Monitor → External AI Clients to confirm Gemini moves from Configured to Connected after its first handshake.',
    ],
    snippetLabel: 'gemini-settings.json',
    snippetLanguage: 'json',
    buildSnippet: (endpoint) =>
      JSON.stringify(
        {
          mcpServers: {
            hostline: {
              httpUrl: endpoint,
              headers: {
                Authorization: 'Bearer <GEMINI_TOKEN>',
              },
            },
          },
        },
        null,
        2
      ),
  },
  {
    id: 'codex',
    label: 'Codex',
    iconSlug: 'codex',
    supportStatus: 'supported-tested',
    supportLabel: 'Supported',
    requiresTunnel: false,
    authNote: 'Reads the scoped Codex Bearer token from the HOSTLINE_CODEX_TOKEN environment variable.',
    transportLabel: 'Streamable HTTP',
    configLocationWindows: '%USERPROFILE%\\.codex\\config.toml',
    configLocationMacLinux: '~/.codex/config.toml',
    openTargetId: 'codex-config',
    supportsCustomIcons: false,
    supportsMcpResources: false,
    supportsInteractiveApps: false,
    platformLimitation:
      'Codex consumes MCP tools and structured JSON results over Streamable HTTP. Default scope excludes terminal execution until enabled.',
    steps: [
      'Click "Rotate key" on Codex above to generate a fresh scoped Bearer token.',
      'Store that token in the HOSTLINE_CODEX_TOKEN environment variable.',
      'Add the [mcp_servers.hostline] block below to config.toml.',
      'Click "Test connection" above to verify auth and tool discovery.',
    ],
    troubleshooting: [
      'Calling term.exec with default Codex scopes returns PERMISSION_DENIED until terminal scope is granted.',
      'Never commit HOSTLINE_CODEX_TOKEN into source control.',
    ],
    snippetLabel: 'config.toml',
    snippetLanguage: 'toml',
    buildSnippet: (endpoint) => `[mcp_servers.hostline]
url = "${endpoint}"
bearer_token_env_var = "HOSTLINE_CODEX_TOKEN"
# Paste your rotated Codex Bearer token into HOSTLINE_CODEX_TOKEN.`,
  },
  {
    id: 'antigravity',
    label: 'Antigravity',
    iconSlug: 'antigravity',
    supportStatus: 'supported-tested',
    supportLabel: 'Supported',
    requiresTunnel: false,
    authNote: 'Uses a scoped Bearer token generated via Rotate key or Add client above.',
    transportLabel: 'Streamable HTTP',
    configLocationWindows: '%USERPROFILE%\\.antigravity\\mcp.json',
    configLocationMacLinux: '~/.antigravity/mcp.json',
    openTargetId: 'antigravity-config',
    supportsCustomIcons: false,
    supportsMcpResources: true,
    supportsInteractiveApps: false,
    platformLimitation:
      'Antigravity consumes Hostline tools, metadata, and walkthrough resources over Streamable HTTP.',
    steps: [
      'Start the local Hostline agent and confirm Local MCP Service reports Running in /live.',
      'Click "Rotate key" on Antigravity above to copy its scoped Bearer token.',
      'Save the configuration snippet below to ~/.antigravity/mcp.json.',
      'Ask Antigravity to list Hostline tools and run sys.snapshot.',
    ],
    troubleshooting: [
      'If fs.write_file or term.exec waits for permission, approve it under Home → Approvals & File Access.',
      'Shell interpreters like bash, cmd.exe, and powershell.exe are blocked by default unless explicitly opted in.',
    ],
    snippetLabel: 'mcp.json',
    snippetLanguage: 'json',
    buildSnippet: (endpoint) =>
      JSON.stringify(
        {
          mcpServers: {
            hostline: {
              url: endpoint,
              transport: 'http',
              headers: {
                Authorization: 'Bearer <ANTIGRAVITY_TOKEN>',
              },
            },
          },
        },
        null,
        2
      ),
  },
  {
    id: 'generic',
    label: 'Other AI tools',
    iconSlug: 'cursor',
    supportStatus: 'supported-unverified',
    supportLabel: 'Supported · generic',
    requiresTunnel: false,
    authNote: 'Uses any scoped Bearer token created via Add client above. Advanced operators can also inspect vault.dpapi.json from Maintenance.',
    transportLabel: 'JSON-RPC 2.0 over Streamable HTTP',
    configLocationWindows: '%LOCALAPPDATA%\\Hostline\\config\\agent.json',
    configLocationMacLinux: '~/.local/share/hostline/config/agent.json',
    openTargetId: 'hostline-data',
    supportsCustomIcons: false,
    supportsMcpResources: true,
    supportsInteractiveApps: false,
    platformLimitation:
      `Works with Cursor and any AI tool supporting MCP Streamable HTTP (protocol revision ${BRAND.protocolVersion}).`,
    steps: [
      `Point your AI tool to POST http://${BRAND.loopbackHost}:${BRAND.defaultPort}/mcp (or your active HTTPS tunnel /mcp URL).`,
      'Click "Add client" above to generate a scoped Bearer token automatically.',
      'Send JSON-RPC initialize with Authorization: Bearer <CLIENT_TOKEN> and Content-Type: application/json.',
      'Verify tool discovery and invocation appear under External AI Clients in /live.',
    ],
    troubleshooting: [
      'Test handshakes directly with curl without an Origin header to isolate CORS/Origin rejections.',
      'Inspect %LOCALAPPDATA%\\Hostline\\audit.jsonl for exact rejection codes (AUTH_REQUIRED, ORIGIN_REJECTED).',
    ],
    snippetLabel: 'curl-initialize.sh',
    snippetLanguage: 'bash',
    buildSnippet: (endpoint) => `curl -sS -X POST "${endpoint}" \\
  -H "Authorization: Bearer <CLIENT_TOKEN>" \\
  -H "Content-Type: application/json" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
      "protocolVersion": "${BRAND.protocolVersion}",
      "clientInfo": { "name": "hostline-client", "version": "1.0.0" },
      "capabilities": {}
    }
  }'`,
  },
];
