# Hostline

Local-first Windows desktop orchestration connecting ChatGPT, Claude, Codex, Antigravity CLI, and compatible MCP clients to a workstation through a scoped, loopback-only local agent.

- **Official Website:** https://hostline.vercel.app/
- **Repository:** https://github.com/s-inbarasan/Hostline
- **Support:** https://buymeacoffee.com/inbarasan
- **Version:** `0.5.0` (MCP Streamable HTTP `2025-11-05`)

> **Release status:** This repository delivers the Hostline web frontend, technical documentation, self-contained Windows `hostline-setup.bat` bootstrapper and `hostline-uninstall.bat` (`v0.5.0`), safe Windows PowerShell lifecycle helper (`agent/hostline-lifecycle.ps1`), hardened zero-dependency local Node.js MCP agent (`agent/hostline-agent.mjs`), live authenticated loopback console (`/live`), 21-test automated MCP & adversarial security suite (`npm run test:mcp`), GitHub Actions CI matrix (`.github/workflows/ci.yml`), typed protocol contracts (`/packages/protocol`), localhost HTTP/SSE adapter (`/packages/agent-stub`), and an isolated `/html-dev` sample dashboard preview. A code-signed native Windows installer executable is not yet published.

## Quick Install (Windows)

Download **`hostline-setup.bat`** from [https://hostline.vercel.app/download](https://hostline.vercel.app/download) and run it — no manual repository download or ZIP extraction is required. It inspects prerequisites (`Windows 10/11`, `PowerShell`, `curl.exe`/`Invoke-WebRequest`, `Node.js >= 20`, `Bun`), downloads the pinned `v0.5.0` release archive by default, verifies its SHA-256 checksum before extraction (explicit opt-in required for unpinned/unverified archives), extracts via `Expand-Archive` to `%LOCALAPPDATA%\Hostline\source`, installs dependencies reproducibly with `bun install --frozen-lockfile` (or `npm ci` when `package-lock.json` is present), runs discovered `package.json` verification checks, **automatically rolls back** on any post-promotion failure (preserving the failed build under `backups\failed-source-*`), logs redacted output to `%LOCALAPPDATA%\Hostline\logs`, and offers to launch Hostline only after all checks pass. See [INSTALLATION.md](INSTALLATION.md) for options and troubleshooting.

## Architecture

- **`src/`** — React 19 + TypeScript + Tailwind CSS v4 frontend:
  - `/` Landing page
  - `/download` Windows bootstrapper download and installation lifecycle
  - `/docs` and `/docs/*` (`installation`, `security`, `architecture`, `integrations`, `configuration`, `troubleshooting`, `api`)
  - `/live` Real loopback-only console connecting directly to a running Hostline agent over authenticated HTTP & SSE (in-memory tokens only, zero mock fallback, active security policy summary, exact approval details, self-test vs external client verification status)
  - `/html-dev` Isolated interactive dashboard preview (including `/html-dev/mcp-connections`) using strictly sample data
- **`agent/`**:
  - `hostline-agent.mjs` (`v0.5.0`) — Zero-dependency Node.js local MCP agent implementing loopback-only binding, Streamable HTTP `2025-11-05` (`POST`, `GET` SSE, `DELETE` session termination, protocol negotiation, generic `202` notifications, `-32700` malformed JSON handling), TOCTOU-resistant filesystem access, explicit executable allowlisting (`shell: false`), DPAPI-sealed primary vault (`vault.dpapi.json` with startup unprotect/recovery and `--reveal-vault`, no silent plaintext duplicate), persistent hashed token rotation/revocation/expiry, unforgeable self-test nonce, secret redaction, and append-only `audit.jsonl`.
  - `hostline-lifecycle.ps1` — Safe Windows PowerShell `start` / `stop` / `restart` / `status` / `install-startup` / `remove-startup` helper with CommandLineToArgvW-compliant argument quoting and PID ownership verification.
- **`tests/mcp-integration.test.mjs`** — 21 end-to-end and adversarial integration tests (auth, CSRF, Origin, self-test nonce spoofing, path traversal/ADS/UNC, symlink escape, TOCTOU symlink substitution during pending approval, exclusive atomic writes, rename, empty default exec allowlist, shell interpreter rejection, literal arg execution, output truncation, timeout process-tree kill, Streamable HTTP `406`/`200`/`202`/`-32700`/`404`, persistent rotation/revocation/expiry across restarts, vault-only default startup with no plaintext duplicate, and secret leakage checks).
- **`.github/workflows/ci.yml`** — CI matrix running frozen-lockfile install (`bun install --frozen-lockfile` / `npm ci`), typecheck, build, `npm run test:mcp`, `.bat` CRLF/label checks, PowerShell lifecycle space-path quoting test (Windows), and dependency audit on both `ubuntu-latest` and `windows-latest`.
- **`public/installers/`** — Self-contained `hostline-setup.bat` (`v0.5.0`) and compatible `hostline-uninstall.bat` (`v0.5.0`) with strict CRLF line endings.

## Central Branding

All product identity values (product name, domain, tagline, port, release version, asset paths, and colors) live in `src/config/brand.ts`.

## Local Development & Verification

Use the committed `bun.lock` for reproducible installs (matching CI; plain `npm install` fails with `ERESOLVE` between `vite@8.4.5` and `esbuild@0.25.12`):

```bash
bun install --frozen-lockfile
npm run dev
```

Run the hardened local MCP agent (strict empty executable allowlist by default, sealed vault only):

```bash
npm run agent
# Optional: explicitly allowlist a binary for approval-gated term.exec
node agent/hostline-agent.mjs --allow-exec /path/to/binary
# Windows: unseal and inspect vault credentials without writing a plaintext file
node agent/hostline-agent.mjs --reveal-vault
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
| 21 MCP & adversarial security tests (`npm run test:mcp`) | Passed | Linux sandbox (Node.js) |
| TypeScript typecheck & production build | Passed | Linux sandbox |
| Dependency audit (`bun audit`) | Passed (0 vulnerabilities) | Linux sandbox |
| `.bat` CRLF, `:label`, & static PowerShell/CMD syntax check | Passed | Linux sandbox |
| Windows DPAPI `Protect`/`Unprotect`, `icacls` ACLs, `taskkill /T /F`, junctions, `.bat`/`.ps1` execution with spaces | Configured in CI (`windows-latest`), not executed locally | Requires Windows runner |
| GitHub `main` branch protection & published `v0.5.0` release SHA-256 sidecar | Documented in [SECURITY.md](SECURITY.md) / [INSTALLATION.md](INSTALLATION.md) | Requires GitHub admin access |
| Live external clients (Claude Desktop, Codex CLI, ChatGPT, Antigravity CLI) | Not run in headless sandbox | Requires local desktop clients |
