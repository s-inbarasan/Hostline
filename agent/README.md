# Hostline Local MCP Agent

A zero-dependency Node.js local agent that implements:

- **Loopback-only HTTP & SSE API** (`http://127.0.0.1:48721`) with unique operator Bearer auth, CSRF token checks on mutations, and strict Origin allowlisting.
- **MCP Streamable HTTP endpoint** (`POST /mcp`, JSON-RPC 2.0, protocol revision `2025-11-05`) with:
  - `initialize` returning Hostline metadata, official icon URLs (`https://hostline.vercel.app/favicon.svg`, `https://hostline.vercel.app/hostline.ico`), and capabilities.
  - `tools/list` and `tools/call` (`sys.snapshot`, `storage.volumes`, `fs.list_directory`, `fs.read_file`, `fs.write_file`, `fs.delete_entry`, `term.exec`).
  - `resources/list` and `resources/read` (`hostline://identity`, `hostline://setup/walkthrough`, `hostline://apps/setup-card`, `hostline://policy/summary`).
  - `prompts/list` and `prompts/get` (`hostline_setup_walkthrough`).
- **Explicit operator approval queue**: writes, deletes, and command executions always block pending an explicit `approve` or `deny` decision from the dashboard or operator REST API.
- **Path confinement & safe execution**: realpath checks with trailing separator boundaries against allowlisted roots; `term.exec` runs `spawn(executable, args, { shell: false })` and blocks direct shell interpreters.
- **Append-only audit log**: every auth rejection, tool execution, scope denial, approval decision, and cancellation is written to `<data-dir>/audit.jsonl`.

## Run locally

```bash
npm run agent
```

Pass custom options if needed:

```bash
node agent/hostline-agent.mjs --port 48721 --allow-root "C:\Users\You\Projects"
```

On startup the agent writes freshly generated credentials (mode `0600`) to:
- Windows: `%LOCALAPPDATA%\Hostline\runtime-credentials.json`
- macOS / Linux: `~/.local/share/hostline/runtime-credentials.json`

Use the `operatorToken` and `csrfToken` from that file to connect the live Hostline dashboard at `/live`, and use the individual `clientTokens` entries for each MCP client.

## Run integration tests

```bash
npm run test:mcp
```

The test suite spawns a temporary isolated instance on an ephemeral loopback port and validates MCP handshakes, authentication, Origin/CSRF enforcement, tool discovery, resources, path traversal rejection, scope denial, live SSE events, approval-gated writes (approved and denied), cancellation, `Last-Event-ID` reconnect replay, and audit logging.
