# Hostline

Local-first Windows desktop orchestration connecting ChatGPT, Claude, Codex, Antigravity CLI, and compatible MCP clients to a workstation through a scoped, loopback-only local agent.

- **Official Website:** https://hostline.vercel.app/
- **Repository:** https://github.com/s-inbarasan/Hostline
- **Version:** `0.5.0` (MCP Streamable HTTP `2025-11-05`)

> **Release status:** This repository delivers the Hostline web frontend, technical documentation, self-contained Windows `hostline-setup.bat` bootstrapper and `hostline-uninstall.bat` (`v0.5.0`), safe Windows PowerShell lifecycle helper (`agent/hostline-lifecycle.ps1`), hardened zero-dependency local Node.js MCP agent (`agent/hostline-agent.mjs`), live authenticated loopback console (`/live`), 20-test automated MCP & adversarial security suite (`npm run test:mcp`), GitHub Actions CI matrix (`.github/workflows/ci.yml`), typed protocol contracts (`/packages/protocol`), localhost HTTP/SSE adapter (`/packages/agent-stub`), and an isolated `/html-dev` sample dashboard preview. A code-signed native Windows installer executable is not yet published.

## Quick Install (Windows)

Download **`hostline-setup.bat`** from [https://hostline.vercel.app/download](https://hostline.vercel.app/download) and run it — no manual repository download or ZIP extraction is required. It inspects prerequisites (`Windows 10/11`, `PowerShell`, `curl.exe`/`Invoke-WebRequest`, `Node.js >= 20`), offers `winget` installation only if Node.js is missing/incompatible, downloads and validates `https://github.com/s-inbarasan/Hostline/archive/refs/heads/main.zip`, extracts via `Expand-Archive` to `%LOCALAPPDATA%\Hostline\source` (backing up any existing installation and preserving configs/credentials/logs), runs `npm install`, discovers and executes actual verification scripts from `package.json`, logs redacted output to `%LOCALAPPDATA%\Hostline\logs`, and offers to launch Hostline only after required checks pass. See [INSTALLATION.md](INSTALLATION.md) for options and troubleshooting.

## Architecture

- **`src/`** — React 19 + TypeScript + Tailwind CSS v4 frontend:
  - `/` Landing page
  - `/download` Windows bootstrapper download and installation lifecycle
  - `/docs` and `/docs/*` (`installation`, `security`, `architecture`, `integrations`, `configuration`, `troubleshooting`, `api`)
  - `/live` Real loopback-only console connecting directly to a running Hostline agent over authenticated HTTP & SSE (in-memory tokens only, zero mock fallback, active security policy summary, exact approval details, self-test vs external client verification status)
  - `/html-dev` Isolated interactive dashboard preview (including `/html-dev/mcp-connections`) using strictly sample data
- **`agent/`**:
  - `hostline-agent.mjs` (`v0.5.0`) — Zero-dependency Node.js local MCP agent implementing loopback-only binding, Streamable HTTP `2025-11-05` (`POST`, `GET` SSE, `DELETE` session termination, protocol negotiation, generic `202` notifications, `-32700` malformed JSON handling), TOCTOU-resistant filesystem access, explicit executable allowlisting (`shell: false`), DPAPI/ACL secret protection, persistent hashed token rotation/revocation/expiry, unforgeable self-test nonce, secret redaction, and append-only `audit.jsonl`.
  - `hostline-lifecycle.ps1` — Safe Windows PowerShell `start` / `stop` / `restart` / `status` / `install-startup` / `remove-startup` helper that verifies PID ownership before terminating anything.
- **`tests/mcp-integration.test.mjs`** — 20 end-to-end and adversarial integration tests (auth, CSRF, Origin, self-test nonce spoofing, path traversal/ADS/UNC, symlink escape, TOCTOU symlink substitution during pending approval, exclusive atomic writes, rename, empty default exec allowlist, shell interpreter rejection, literal arg execution, output truncation, timeout process-tree kill, Streamable HTTP `406`/`200`/`202`/`-32700`/`404`, persistent rotation/revocation/expiry across restarts, and plaintext secret leakage checks).
- **`.github/workflows/ci.yml`** — CI matrix running typecheck, build, `npm run test:mcp`, `.bat` CRLF/label checks, and dependency audit on both `ubuntu-latest` and `windows-latest`.
- **`public/installers/`** — Self-contained `hostline-setup.bat` (`v0.5.0`) and compatible `hostline-uninstall.bat` (`v0.5.0`) with strict CRLF line endings.

## Central Branding

All product identity values (product name, domain, tagline, port, release version, asset paths, and colors) live in `src/config/brand.ts`.

## Local Development & Verification

```bash
npm install
npm run dev
```

Run the hardened local MCP agent (strict empty executable allowlist by default):

```bash
npm run agent
# Optional: explicitly allowlist a binary for approval-gated term.exec
node agent/hostline-agent.mjs --allow-exec /path/to/binary
```

Run verification:

```bash
npm run test:mcp
npm run typecheck
npm run build
```

## Verification Matrix (Honest Status)

| Check | Status | Environment |
| --- | --- | --- |
| 20 MCP & adversarial security tests (`npm run test:mcp`) | Passed | Linux sandbox (Node.js) |
| TypeScript typecheck & production build | Passed | Linux sandbox |
| Dependency audit (`bun audit`) | Passed (0 vulnerabilities) | Linux sandbox |
| `.bat` CRLF & `:label` integrity check | Passed | Linux sandbox |
| Windows DPAPI sealing, `icacls` ACLs, `taskkill /T /F`, junctions, `.bat`/`.ps1` runtime execution | Configured in CI (`windows-latest`), not executed locally | Requires Windows runner |
| Live external clients (Claude Desktop, Codex CLI, ChatGPT, Antigravity CLI) | Not run in headless sandbox | Requires local desktop clients |
