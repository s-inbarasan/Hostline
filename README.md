# Hostline

Local-first Windows desktop orchestration connecting ChatGPT, Claude, Codex, Gemini, and compatible MCP clients to a workstation through a scoped, loopback-only local agent.

- **Official Website:** https://hostline.vercel.app/
- **Repository:** https://github.com/s-inbarasan/Hostline

> **Implementation status:** This repository delivers the Hostline web frontend, technical documentation, intelligent Windows `.bat` dependency checker & bootstrapper, runnable zero-dependency local Node.js MCP agent (`agent/hostline-agent.mjs`), live authenticated loopback console (`/live`), automated MCP integration tests (`npm run test:mcp`), typed protocol contracts (`/packages/protocol`), localhost HTTP/SSE adapter (`/packages/agent-stub`), and an isolated `/html-dev` sample dashboard preview. A signed standalone native Windows installer binary and OS DPAPI vault sealing are not yet published in this preview release.

## Architecture

- **`src/`** — React 19 + TypeScript + Tailwind CSS v4 frontend:
  - `/` Landing page
  - `/download` Windows bootstrapper download and installation lifecycle
  - `/docs` and `/docs/*` (`installation`, `security`, `architecture`, `integrations`, `configuration`, `troubleshooting`, `api`)
  - `/live` Real loopback-only console connecting to a running local Hostline agent over authenticated HTTP & SSE (in-memory tokens, zero mock fallback)
  - `/html-dev` Isolated interactive dashboard preview (including `/html-dev/mcp-connections`) using strictly sample data
- **`agent/`** — Zero-dependency Node.js local MCP agent (`hostline-agent.mjs`) implementing loopback HTTP/SSE, `POST /mcp` JSON-RPC 2.0 (`2025-11-05`), Hostline identity & icons, MCP resources/prompts/setup walkthrough card, allowlisted path confinement, approval-gated writes/deletes/command exec, and append-only `audit.jsonl`.
- **`tests/`** — Real end-to-end integration test suite (`mcp-integration.test.mjs`) verifying auth, Origin/CSRF enforcement, MCP handshakes, tools, resources, path confinement, scope denial, SSE events, approval approve/deny/cancel flows, reconnect replay, and audit logging.
- **`packages/protocol/`** — Framework-agnostic TypeScript interfaces shared by dashboard and agent.
- **`packages/agent-stub/`** — Authenticated loopback HTTP/SSE client with strict origin checks and `Last-Event-ID` reconnection.
- **`public/installers/`** — Downloadable `hostline-setup.bat` (intelligent dependency & version checker with permission-gated `winget` install of missing required dependencies, persistent install logs, reparse-point safety, and atomic `agent.json` creation) and `hostline-uninstall.bat`.

## Central Branding

All product identity values (product name, domain, tagline, port, release version, asset paths, and colors) live in `src/config/brand.ts`.

## Local Development

```bash
npm install
npm run dev
```

Run the local MCP agent and integration tests:

```bash
npm run agent
npm run test:mcp
```

Build and type-check:

```bash
npm run typecheck
npm run build
```

## Browser Lifecycle

When connected to the local Hostline agent, closing the browser tab does **not** stop the background agent process. Stopping the agent is an explicit terminal or service control action. The `/html-dev` preview remains strictly isolated from your machine and never accesses host files, commands, or external AI services.
