# Privacy Policy — Hostline

Hostline operates local-first by design.

## Data Processed Locally

When the native Windows agent is installed on a workstation, the following data remains on that machine unless the user explicitly connects an external AI client or enables a remote tunnel:

- Operating system and hardware specifications.
- Volume labels, capacity, and free space metadata (no background crawling of personal files).
- Directory listings strictly inside directories added by the user to the allowlist.
- Terminal session buffers and process metadata.
- Structured tool-call audit logs stored under `%LOCALAPPDATA%\Hostline\logs`.

## No Silent Crawling or Telemetry

- The bootstrapper does not scan `Documents`, `Desktop`, `Downloads`, browser profiles, or cloud drives during installation.
- No behavioral analytics, advertising identifiers, or keystroke telemetry are collected.
- Closing the dashboard browser tab leaves data strictly local on disk.

## External AI Clients

When you authorize an external client (such as ChatGPT, Claude, Codex, or Gemini) to invoke a tool, the output returned by that specific tool call is sent to the client you configured, governed by that provider's own privacy terms and your per-client Hostline permissions.
