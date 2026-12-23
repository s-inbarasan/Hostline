# Hostline Local MCP Agent (`v0.5.0`)

Zero-dependency Node.js loopback agent implementing MCP Streamable HTTP (`2025-11-05`) with strict server-side security invariants.

## Usage

```bash
# Default strict mode (empty executable allowlist)
node agent/hostline-agent.mjs --allow-root /path/to/workspace

# Explicitly allowlist a specific binary for approval-gated term.exec
node agent/hostline-agent.mjs \
  --allow-root /path/to/workspace \
  --allow-exec /usr/bin/git \
  --command-timeout-ms 15000 \
  --max-output-bytes 65536
```

### Flags

- `--host <127.0.0.1|::1>` — Loopback bind address (default `127.0.0.1`; non-loopback rejected)
- `--port <number>` — TCP port (default `48721`; `0` for ephemeral)
- `--data-dir <path>` — Directory for `config/agent.json`, `state.json`, `vault.dpapi.json`, `logs/agent.log`, and `audit.jsonl`
- `--allow-root <path>` — Allowlisted filesystem root (repeatable)
- `--allow-exec <name-or-path>` — Explicitly allowlisted binary for `term.exec` (repeatable; empty by default)
- `--allow-script-hosts` — Opt-in flag required in addition to `--allow-exec` to permit shell/script hosts
- `--allowed-origin <origin>` — Additional exact browser `Origin` allowed for dashboard requests
- `--approval-timeout-ms <ms>` — Pending approval expiration window (default `60000`)
- `--command-timeout-ms <ms>` — Command execution timeout before process-tree termination (default `15000`)
- `--max-output-bytes <bytes>` — Maximum combined stdout/stderr captured per command (default `65536`)
- `--token-ttl-days <days>` — Issued client token expiry lifetime (default `90`)
- `--token-file <path>` — Explicit opt-in plaintext credentials export path (`0600` / owner-only ACL)
- `--export-plaintext-credentials` — Explicit opt-in plaintext `runtime-credentials.json` duplicate in `--data-dir` (disabled by default; `vault.dpapi.json` is the primary store)
- `--reveal-vault` — Unseal `vault.dpapi.json` via Windows DPAPI and print credentials to stdout without writing a plaintext file
- `--quiet` — Suppress informational stdout startup output

## MCP Endpoints (`/mcp`)

- `POST /mcp` — JSON-RPC 2.0 (`initialize`, `ping`, `tools/list`, `tools/call`, `resources/list`, `resources/read`, `prompts/list`, `prompts/get`), protocol negotiation (`2025-11-05`, `2025-06-18`, `2025-03-26`), generic notifications (`202`), malformed JSON (`400 -32700`), strict `Mcp-Session-Id` validation (`404 SESSION_NOT_FOUND`).
- `GET /mcp` — Optional SSE stream (`Accept: text/event-stream` required; returns `406` otherwise).
- `DELETE /mcp` — Clean session termination.

## Windows Lifecycle Helper

See `agent/hostline-lifecycle.ps1` for safe `start`, `stop`, `restart`, `status`, `install-startup`, and `remove-startup` management. Arguments are explicitly quoted via CommandLineToArgvW-compliant `Format-Win32Arg` for paths containing spaces, quotes, or trailing backslashes. Pass `-ExportPlaintextCredentials` only if you deliberately want a plaintext duplicate written alongside `vault.dpapi.json`.
