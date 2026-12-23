# Security Model — Hostline

The planned native Hostline agent is designed around explicit local consent and strict least-privilege defaults. These controls are not yet implemented by the current web preview. Because connecting AI clients to a Windows workstation carries real execution risk, security controls are architectural requirements rather than post-hoc toggles.

## Target Security Invariants (Native Agent Release)

1. **Loopback-only binding by default** — The agent binds exclusively to `127.0.0.1:48721`. LAN exposure requires an explicit opt-in and TLS configuration.
2. **Remote tunnels disabled by default** — No external ingress port or relay tunnel is opened during installation.
3. **Unique per-install credentials & scoped tokens** — Installation generates unique cryptographic secrets; each AI client receives an independent revocable token scoped strictly to its approved tool set and directory roots.
4. **Origin validation & CSRF protection** — State-changing localhost HTTP calls verify `Origin` against the exact dashboard origin and require a rotating CSRF token header alongside the session token.
5. **Directory allowlists** — The filesystem engine starts with zero allowed directories. Path traversal (`..`), symlink escapes, and junction escapes outside approved roots are rejected after canonical path resolution.
6. **Command execution policies** — Destructive verbs, registry edits, elevated `runas` invocations, and network-downloading shell one-liners are denied or routed to interactive confirmation dialogs.
7. **Windows DPAPI secret storage** — Client tokens, tunnel credentials, and signing keys are sealed at rest with Windows Data Protection API (CurrentUser scope).
8. **Auditable tool calls** — Every tool call emits a structured, append-only audit entry containing `requestId`, `clientId`, `sessionId`, `toolName`, normalized arguments hash, exit status, and duration.
9. **Verified updates** — Release artifacts require detached signature and SHA-256 verification before replacement.

## Demonstration Isolation (`/html-dev`)

The `/html-dev` route never contacts host filesystems, executes OS commands, contacts AI APIs, or binds local ports. All terminal output, PID tables, drives, client sessions, and audit logs come from isolated in-memory mock data in `src/data/previewData.ts` and `src/services/PreviewContext.tsx`.

## Reporting Vulnerabilities

Report suspected vulnerabilities through [GitHub Security Advisories](https://github.com/s-inbarasan/Hostline/security/advisories). For project documentation and current release status, visit https://hostline.vercel.app/.
