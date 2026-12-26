import type { OpenLocationRequest } from '../../packages/protocol';
import { BRAND } from '../config/brand';

export interface McpClientGuide {
  id: string;
  label: string;
  iconSlug: string;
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
    id: 'claude',
    label: 'Claude Desktop',
    iconSlug: 'claude',
    transportLabel: 'Streamable HTTP',
    configLocationWindows: '%APPDATA%\\Claude\\claude_desktop_config.json',
    configLocationMacLinux: '~/Library/Application Support/Claude/claude_desktop_config.json',
    openTargetId: 'claude-desktop-config',
    supportsCustomIcons: false,
    supportsMcpResources: true,
    supportsInteractiveApps: true,
    platformLimitation:
      'Claude Desktop controls its own sidebar icons and chrome. It reads Hostline MCP resources and prompts, including hostline://apps/setup-card when MCP Apps rendering is enabled.',
    steps: [
      'Start the local Hostline agent (Desktop Controller option 1: Start Hostline) and confirm it listens on loopback.',
      'Retrieve your scoped `claude-desktop` Bearer token from Hostline Controller (Maintenance → Logs → Reveal DPAPI Vault).',
      'Add the Hostline entry below to `claude_desktop_config.json` and substitute your scoped token.',
      'Restart Claude Desktop and call `sys.snapshot` or read `hostline://setup/walkthrough` to verify.',
    ],
    troubleshooting: [
      'Verify JSON syntax has no trailing commas after editing `claude_desktop_config.json`.',
      'If Claude Desktop shows connection refused, confirm the Hostline agent port matches `127.0.0.1:48721`.',
      'If a write tool returns `APPROVAL_DENIED`, check the live Approval Queue in the Hostline dashboard.',
    ],
    snippetLabel: 'claude_desktop_config.json',
    snippetLanguage: 'json',
    buildSnippet: (endpoint) =>
      JSON.stringify(
        {
          mcpServers: {
            hostline: {
              type: 'http',
              url: endpoint,
              headers: {
                Authorization: 'Bearer <CLAUDE_DESKTOP_TOKEN_FROM_VAULT>',
              },
            },
          },
        },
        null,
        2
      ),
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    iconSlug: 'chatgpt',
    transportLabel: 'Streamable HTTP connector',
    configLocationWindows: 'ChatGPT Settings → Connectors / Developer Mode (cloud UI)',
    configLocationMacLinux: 'ChatGPT Settings → Connectors / Developer Mode (cloud UI)',
    supportsCustomIcons: false,
    supportsMcpResources: true,
    supportsInteractiveApps: false,
    platformLimitation:
      'ChatGPT cloud sessions cannot reach `127.0.0.1` directly without an explicit tunnel you control, and Hostline cannot customize ChatGPT interface icons or theme chrome.',
    steps: [
      'Keep remote tunneling disabled unless you explicitly require remote access from ChatGPT cloud.',
      'When using a local bridge or private tunnel pointing to Hostline, supply the `chatgpt-desktop` Bearer token.',
      'Confirm allowed tool categories for ChatGPT stay read-only (`system`, `filesystem`) until write access is needed.',
      'Run the connection test in Hostline to confirm auth validity and discovered tools.',
    ],
    troubleshooting: [
      'A `403 ORIGIN_REJECTED` response means the caller sent an unallowlisted browser `Origin` header.',
      'A `401 AUTH_REQUIRED` response indicates a missing, mistyped, or rotated client token.',
      'Do not expose `127.0.0.1:48721` directly on a public router port.',
    ],
    snippetLabel: 'connector-config.json',
    snippetLanguage: 'json',
    buildSnippet: (endpoint) =>
      JSON.stringify(
        {
          name: 'Hostline',
          transport: 'streamable-http',
          endpoint,
          headers: {
            Authorization: 'Bearer <CHATGPT_TOKEN_FROM_VAULT>',
          },
          recommendedScopes: ['system', 'filesystem'],
        },
        null,
        2
      ),
  },
  {
    id: 'antigravity',
    label: 'Antigravity CLI',
    iconSlug: 'antigravity',
    transportLabel: 'Streamable HTTP (CLI)',
    configLocationWindows: '%USERPROFILE%\\.antigravity\\mcp.json',
    configLocationMacLinux: '~/.antigravity/mcp.json',
    openTargetId: 'antigravity-config',
    supportsCustomIcons: false,
    supportsMcpResources: true,
    supportsInteractiveApps: false,
    platformLimitation:
      'Antigravity CLI runs in a terminal and displays Hostline metadata, tool annotations, and `hostline://setup/walkthrough` as text. It does not render HTML MCP App cards.',
    steps: [
      'Start the local Hostline agent (`npm run agent`) and confirm `/api/v1/health` returns `healthy`.',
      'Copy the `antigravity-cli` token from Hostline Controller (Maintenance → Logs → Reveal DPAPI Vault).',
      'Save the configuration snippet below to `~/.antigravity/mcp.json`.',
      'Ask Antigravity CLI to list Hostline tools and invoke `sys.snapshot` as a read-only check.',
    ],
    troubleshooting: [
      'If Antigravity CLI times out on `fs.write_file` or `term.exec`, approve the waiting prompt in Hostline.',
      'Shell interpreters like `bash`, `cmd.exe`, and `powershell.exe` are blocked by default policy in `term.exec`.',
      'Ensure the target path sits strictly inside one of the agent allowlisted roots.',
    ],
    snippetLabel: '~/.antigravity/mcp.json',
    snippetLanguage: 'json',
    buildSnippet: (endpoint) =>
      JSON.stringify(
        {
          mcpServers: {
            hostline: {
              url: endpoint,
              transport: 'http',
              headers: {
                Authorization: 'Bearer <ANTIGRAVITY_CLI_TOKEN_FROM_VAULT>',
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
    label: 'Codex CLI',
    iconSlug: 'codex',
    transportLabel: 'Streamable HTTP (TOML config)',
    configLocationWindows: '%USERPROFILE%\\.codex\\config.toml',
    configLocationMacLinux: '~/.codex/config.toml',
    openTargetId: 'codex-config',
    supportsCustomIcons: false,
    supportsMcpResources: false,
    supportsInteractiveApps: false,
    platformLimitation:
      'Codex CLI consumes MCP tools and structured JSON results in terminal sessions. Custom icons and HTML MCP App cards are not rendered by Codex CLI.',
    steps: [
      'Start the Hostline agent and retrieve the `codex-cli` Bearer token from Hostline Controller (Maintenance → Logs → Reveal DPAPI Vault).',
      'Add the `[mcp_servers.hostline]` section below to `~/.codex/config.toml`.',
      'By default, `codex-cli` is scoped to `system` and `filesystem` only (`terminal` excluded).',
      'Verify tool discovery from the Hostline dashboard using Test connection.',
    ],
    troubleshooting: [
      'Calling `term.exec` with the default `codex-cli` scope returns `PERMISSION_DENIED` as intended.',
      'Keep `http_headers` environment-backed or user-readable only (`0600` on Unix/macOS).',
      'Run `npm run test:mcp` to verify the agent itself responds cleanly to MCP JSON-RPC calls.',
    ],
    snippetLabel: '~/.codex/config.toml',
    snippetLanguage: 'toml',
    buildSnippet: (endpoint) => `[mcp_servers.hostline]
url = "${endpoint}"
bearer_token_env_var = "HOSTLINE_CODEX_TOKEN"
# Store the codex-cli token from your DPAPI vault in HOSTLINE_CODEX_TOKEN.`,
  },
  {
    id: 'gemini',
    label: 'Gemini CLI',
    iconSlug: 'gemini',
    transportLabel: 'Streamable HTTP (Supported — Local Loopback)',
    configLocationWindows: '%USERPROFILE%\\.gemini\\settings.json',
    configLocationMacLinux: '~/.gemini/settings.json',
    openTargetId: 'hostline-data',
    supportsCustomIcons: false,
    supportsMcpResources: true,
    supportsInteractiveApps: false,
    platformLimitation:
      'Supported in Gemini CLI (~/.gemini/settings.json) over local loopback with zero cloud tunnel required. Note: consumer Gemini Web (gemini.google.com) does NOT currently support custom HTTP MCP server URLs.',
    steps: [
      'Start Hostline locally (Desktop Controller option 1: Start Hostline).',
      'Copy a client Bearer token from Desktop Controller (Maintenance → Logs → Reveal DPAPI Vault).',
      'Add the `hostline` entry below to `%USERPROFILE%\\.gemini\\settings.json`.',
      'Run `/mcp` inside Gemini CLI and test `sys.snapshot` or `fs.list_directory`.',
    ],
    troubleshooting: [
      'Verify `httpUrl` points to `http://127.0.0.1:48721/mcp` for local Gemini CLI sessions.',
      'Gemini Web (gemini.google.com) cannot currently connect to custom MCP HTTP servers — use Gemini CLI or Antigravity CLI instead.',
    ],
    snippetLabel: '~/.gemini/settings.json',
    snippetLanguage: 'json',
    buildSnippet: (endpoint) =>
      JSON.stringify(
        {
          mcpServers: {
            hostline: {
              httpUrl: endpoint,
              headers: {
                Authorization: 'Bearer <GEMINI_CLI_TOKEN_FROM_VAULT>',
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
    label: 'Generic MCP Client',
    iconSlug: 'cursor',
    transportLabel: 'JSON-RPC 2.0 over Streamable HTTP',
    configLocationWindows: '%LOCALAPPDATA%\\Hostline\\config\\agent.json',
    configLocationMacLinux: '~/.local/share/hostline/config/agent.json',
    openTargetId: 'hostline-data',
    supportsCustomIcons: false,
    supportsMcpResources: true,
    supportsInteractiveApps: false,
    platformLimitation:
      'Compatibility depends on the client implementing MCP protocol revision 2025-11-05. Hostline never claims identical icon or interactive card support across all clients.',
    steps: [
      'Point your MCP client to `POST ' + `http://${BRAND.loopbackHost}:${BRAND.defaultPort}/mcp` + '`.',
      'Include `Authorization: Bearer <CLIENT_TOKEN>` and `Content-Type: application/json` headers.',
      'Send JSON-RPC `initialize` to receive Hostline identity, icon assets, and active capabilities.',
      'Use `tools/list`, `resources/list`, and `resources/read` (`hostline://setup/walkthrough`) to inspect.',
    ],
    troubleshooting: [
      'Test handshakes directly using `curl -sS -X POST http://127.0.0.1:48721/mcp ...` without an `Origin` header.',
      'Check `%LOCALAPPDATA%\\Hostline\\audit.jsonl` for exact rejection codes (`AUTH_REQUIRED`, `ORIGIN_REJECTED`, etc.).',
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
      "protocolVersion": "2025-11-05",
      "clientInfo": { "name": "generic-mcp-client", "version": "1.0.0" },
      "capabilities": {}
    }
  }'`,
  },
];
