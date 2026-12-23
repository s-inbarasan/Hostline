# Security Model — Hostline (v0.5.0)

Connecting AI clients to a workstation carries real execution risk. Hostline enforces security controls **server-side inside `agent/hostline-agent.mjs`** rather than relying on UI-only toggles.

## Implemented Safeguards (`agent/hostline-agent.mjs` v0.5.0)

1. **Loopback-only binding & Origin/CSRF enforcement** — Binds exclusively to `127.0.0.1` or `::1` (refuses non-loopback hosts at startup). Browser requests require an exact allowlisted `Origin`, and all state-changing operator API calls require both Bearer authentication and `X-Hostline-CSRF`.
2. **TOCTOU-resistant filesystem confinement** — Rejects null bytes, control characters, `..` traversal segments, Windows Alternate Data Streams (`:`), and UNC/device paths (`\\`, `//`, `\\?\`, `\\.\`). Every path segment below the allowlisted root is checked via `lstatSync` to reject symlinks/reparse points. Reads open with `O_RDONLY | O_NOFOLLOW` + `fstatSync(fd)`. Writes, renames, and deletes **revalidate canonical paths immediately after operator approval** and use exclusive creation (`O_CREAT | O_EXCL | O_NOFOLLOW`) or atomic temp-file + `fsync` + `rename`.
3. **Explicit executable allowlist & safe process spawning** — `term.exec` ships with an **empty executable allowlist by default**. Shell interpreters and script hosts are blocked unless explicitly opted in (`--allow-script-hosts` AND listed in `--allow-exec`). Approved executions always invoke `spawn(..., { shell: false })`, display the exact `resolvedExecutable`, `args`, and `cwd` in the approval queue, revalidate immediately before spawning, cap combined output (`maxOutputBytes`, setting `truncated: true`), enforce execution timeouts, and kill full process trees (`taskkill /PID /T /F` on Windows, negative PID process group on POSIX).
4. **Credential & session lifecycle** — Client tokens are stored only as SHA-256 hashes in `state.json` (mode `0600` on POSIX, owner-only `icacls` on Windows). Rotated and revoked hashes are persisted in `previousTokenHashes` so invalidated tokens stay rejected (`401 AUTH_REVOKED`) across restarts. Token expiry returns `401 AUTH_EXPIRED`. On Windows, `vault.dpapi.json` (`schemaVersion: 2`) is the **primary** credential store sealed with Windows DPAPI (`CurrentUser` scope), verified/unprotected on startup via `ProtectedData::Unprotect` (backing up corrupt/unreadable vault files as `vault.dpapi.corrupt-<timestamp>.json` before resealing). Hostline **no longer writes a plaintext `runtime-credentials.json` duplicate by default**; plaintext export occurs only when explicitly opted in via `--export-plaintext-credentials` or `--token-file <path>`, and `/api/v1/security/policy` reports `plaintextCredentialsExported` honestly. Use `--reveal-vault` on Windows to unseal and print credentials to stdout without writing a plaintext file. Operator tokens in `/live` live in React memory only (never `localStorage` or `sessionStorage`).
5. **Secret redaction** — Active tokens and `Bearer ...` headers are automatically scrubbed from `agent.log`, `audit.jsonl`, installer logs, and API error responses.
6. **Unforgeable self-test verification** — `POST /api/v1/mcp/clients/:id/test` runs genuine authenticated HTTP round-trips (`health`, `initialize`, `tools/list`, `resources/list`, `DELETE /mcp`) tagged with a per-process cryptographic `selfTestNonce` (`timingSafeEqual`). Loopback self-tests never falsely set `externalClientVerified: true`, and spoofed `X-Hostline-Self-Test` headers from external clients are ignored.
7. **MCP Streamable HTTP (`2025-11-05`) strictness** — Supports protocol negotiation (`2025-11-05`, `2025-06-18`, `2025-03-26`), `GET /mcp` SSE (`406` without `Accept: text/event-stream`), `DELETE /mcp` session termination, strict `Mcp-Session-Id` validation (`404 SESSION_NOT_FOUND`), generic JSON-RPC notifications (`202` empty body), and malformed JSON (`400 -32700`).
8. **Supply-chain & installer hardening** — `hostline-setup.bat` defaults to the pinned release tag (`v0.5.0`), verifies SHA-256 checksums (`--sha256`, pinned release hash, or release `.sha256` sidecar) **before** extraction, enforces frozen lockfile installs matching CI (`bun install --frozen-lockfile` / `npm ci`, never floating `npm install`), and automatically rolls back to the previous source backup after **any** post-promotion failure (preserving the failed new build in `backups\failed-source-<timestamp>`). `agent/hostline-lifecycle.ps1` quotes every Windows process argument using CommandLineToArgvW-compliant `Format-Win32Arg`.

## Repository Branch Protection (`main`)

CI checks alone do not block direct pushes or failing merges until branch protection is enabled in GitHub (requires repository admin access):

1. Open **Settings → Branches → Add branch protection rule** (or **Rules → Rulesets**) for `main`.
2. Enable **Require a pull request before merging**.
3. Enable **Require status checks to pass before merging** and select:
   - `Verify (ubuntu-latest)`
   - `Verify (windows-latest)`
4. Enable **Require branches to be up to date before merging** and **Do not allow bypassing the above settings**.

Equivalent GitHub CLI command:

```bash
gh api -X PUT repos/s-inbarasan/Hostline/branches/main/protection \
  -H "Accept: application/vnd.github+json" \
  --input - <<'EOF'
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["Verify (ubuntu-latest)", "Verify (windows-latest)"]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": { "required_approving_review_count": 1 },
  "restrictions": null
}
EOF
```

## Platform Verification Boundaries

- **Verified automatically on Linux (`npm run test:mcp`):** all 21 functional and adversarial tests (including TOCTOU symlink substitution during pending approval, ADS/UNC/traversal rejection, empty default exec allowlist, literal args, output truncation, timeout tree kill, unforgeable self-test nonce, Streamable HTTP `406`/`200`/`202`/`-32700`/`404`, restart persistence of rotated/revoked/expired tokens, vault-only default startup with no plaintext duplicate, and secret redaction).
- **Requires Windows CI / local Windows workstation to verify at runtime:** Windows DPAPI (`ProtectedData::Protect` / `Unprotect` and `--reveal-vault`), `icacls` ACL hardening, `taskkill /PID /T /F`, Windows NTFS junctions/reparse points, `Format-Win32Arg` lifecycle execution in paths with spaces, and live `.bat`/`.ps1` execution. Covered by the `windows-latest` job in `.github/workflows/ci.yml`.
- **Demonstration isolation (`/html-dev`):** Never contacts host filesystems, executes OS commands, or binds local ports; uses strictly in-memory sample data.

## Reporting Vulnerabilities

Report suspected vulnerabilities through [GitHub Security Advisories](https://github.com/s-inbarasan/Hostline/security/advisories). For documentation and release information, visit https://hostline.vercel.app/.
