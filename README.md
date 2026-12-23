# Hostline

Local-first Windows desktop orchestration connecting ChatGPT, Claude, Codex, Gemini, and compatible MCP clients to a workstation through a scoped, loopback-only local agent.

> **Implementation status:** This repository currently delivers the commercial web frontend, technical documentation, downloadable Windows `.bat` discovery bootstrapper template, typed backend protocol contracts (`/packages/protocol`), localhost adapter boundary (`/packages/agent-stub`), and an isolated `/html-dev` dashboard preview backed strictly by sample data. The native signed Windows agent binary, DPAPI secret vault, filesystem engine, PTY manager, and MCP transport runtime are specified by contract and are **not** bundled or claimed live in this web build.

## Architecture

- **`src/`** — React 19 + TypeScript + Tailwind CSS v4 frontend:
  - `/` Landing page
  - `/download` Windows bootstrapper download and installation lifecycle
  - `/docs` and `/docs/*` (`installation`, `security`, `architecture`, `integrations`, `configuration`, `troubleshooting`, `api`)
  - `/html-dev` Full 15-section interactive dashboard preview using isolated sample data
- **`packages/protocol/`** — Framework-agnostic TypeScript interfaces for the future native Windows agent (request envelopes, system discovery, drives, filesystem, terminals, processes, MCP transport, multi-client sessions, permissions, audit log, network, tunnel, and installer lifecycle).
- **`packages/agent-stub/`** — Authenticated localhost HTTP/SSE client contract designed for connecting the production dashboard to `http://127.0.0.1:48721`. Never imports mock data.
- **`public/installers/`** — Downloadable `hostline-setup.bat` (discovery-first preview bootstrapper) and `hostline-uninstall.bat`.

## Central Branding

All product identity values (product name, domain, tagline, port, release version, asset paths, and colors) live in `src/config/brand.ts`.

## Local Development

```bash
npm install
npm run dev
```

Build and type-check:

```bash
npm run typecheck
npm run build
```

## Browser Lifecycle

When served from localhost by the native Windows agent, closing the browser tab does **not** stop the background agent process. Stopping the agent is an explicit action inside the dashboard or Windows service controls. The `/html-dev` preview mirrors this model with `beforeunload` protection when simulated terminals or active runs are open.
