# Windows Installation Guide — Hostline (v0.5.0)

## Self-Contained One-File Setup

Download **`hostline-setup.bat`** from [https://hostline.vercel.app/download](https://hostline.vercel.app/download) and run it directly — **no manual ZIP download, Git clone, or extraction is required**.

### Automated workflow (`hostline-setup.bat`)

1. **System & tool discovery:** Detects Windows version (`10 22H2+` build `19045+` or `11`), architecture (`x64`/`arm64`), PowerShell version, `curl.exe` / `Invoke-WebRequest`, `winget`, `Node.js` (minimum `20.0.0`), `npm`, `Bun` (for reproducible `bun.lock` installs), and TCP port `48721` ownership. Checks `%LOCALAPPDATA%\Hostline` for unsafe reparse points before making changes.
2. **Node.js prerequisite:** If Node.js `>= 20` is missing or incompatible, explains why it is required, offers installation of `OpenJS.NodeJS.LTS` via `winget` after explicit `yes/no` approval, refreshes `PATH`, and verifies both `node -v` and `npm -v` afterward.
3. **Explicit consent:** Displays the pinned release ref (default `v0.5.0`), download URL, checksum verification plan, destination (`%LOCALAPPDATA%\Hostline\source`), backup/rollback behavior, config preservation notice, and log location — waits for `yes` before writing anything.
4. **Workspace prep, ACL hardening, pinned download & SHA-256 check:** Creates per-user folders with owner-only `icacls` ACLs, starts a redacted installation log under `%LOCALAPPDATA%\Hostline\logs\install-YYYYMMDD-HHMMSS.log`, and downloads the **pinned release tag** by default:
   ```
   https://github.com/s-inbarasan/Hostline/archive/refs/tags/v0.5.0.zip
   ```
   Prefers `curl.exe` (HTTPS, TLS 1.2) with automatic fallback to PowerShell `Invoke-WebRequest`. Computes the archive SHA-256 and verifies it against `--sha256 <64-hex>`, the pinned hash in the script, or the published release sidecar (`Hostline-<ref>.zip.sha256`) **before** extraction. On checksum mismatch, deletes the archive and exits without extracting. When no checksum is available (or when targeting an unpinned branch via `--ref main`), stops cleanly unless `--allow-unverified-branch` is passed or the user explicitly types `yes`. Validates minimum file size, `PK` ZIP header bytes, central directory integrity, Zip-Slip path traversal protection, and presence of `package.json`.
   > **Release note:** Publish the `v0.5.0` GitHub tag and `Hostline-v0.5.0.zip.sha256` release asset (and populate `HL_PINNED_SHA256` in `hostline-setup.bat`) so the default pinned download verifies automatically without manual flags.
5. **Extraction, validation, safe upgrade & automatic rollback:** Extracts via built-in PowerShell `Expand-Archive` into a staging folder, rejects reparse points, validates required files/directories and `package.json` syntax **before** touching any existing install or executing code. Moves any existing `%LOCALAPPDATA%\Hostline\source` safely to `%LOCALAPPDATA%\Hostline\backups\source-YYYYMMDD-HHMMSS` and **preserves** `config\agent.json`, `state.json`, `vault.dpapi.json`, `audit.jsonl`, and `logs\`. If promotion **or any post-promotion step** (dependency install, MCP tests, typecheck, or build) fails, **automatically rolls back** to the previous source backup and preserves the failed new installation separately at `%LOCALAPPDATA%\Hostline\backups\failed-source-YYYYMMDD-HHMMSS` for diagnosis.
6. **Reproducible frozen-lockfile install (matching CI):**
   - If `bun.lock` exists: runs **`bun install --frozen-lockfile`** (offers `winget install --id Oven-sh.Bun` after explicit `yes/no` if Bun is missing). This repository locks dependencies in `bun.lock` because plain `npm install` hits an `ERESOLVE` peer mismatch between `vite@8.4.5` and `esbuild@0.25.12`.
   - Else if `package-lock.json` exists: runs **`npm ci`**.
   - Else: fails clearly without running an unpinned floating `npm install`.
7. **Dynamic verification checks:** Reads the real scripts from `package.json` (never invents names) and runs MCP integration tests (`test:mcp`), TypeScript checks (`typecheck`), and production build (`build`), reporting individual `PASS` / `FAIL` / `MISSING` results and the actual failure reason.
8. **Completion & optional launch:** Writes `STATUS: SUCCESS` (or `STATUS: FAILED`) to the install log so Ctrl+C or failures never leave a misleading success state. Only when required checks pass, offers to launch Hostline using the discovered `npm run <agent>` command and checks `/api/v1/health`. Credentials stay sealed in `vault.dpapi.json` (inspect with `node agent\hostline-agent.mjs --reveal-vault` — no plaintext duplicate is written by default).

### Useful options

```bat
hostline-setup.bat                          :: Full pinned setup (default ref: v0.5.0)
hostline-setup.bat --ref v0.5.0             :: Select release tag, 40-char SHA, or branch
hostline-setup.bat --sha256 <64-hex>        :: Enforce exact SHA-256 before extraction
hostline-setup.bat --allow-unverified-branch :: Explicit opt-in for unpinned branch / no checksum
hostline-setup.bat --discover-only          :: Read-only system check (zero disk writes)
hostline-setup.bat --port 48722             :: Choose an alternate loopback port (1024-65535)
hostline-setup.bat --skip-launch            :: Skip launch prompt and final pause
hostline-setup.bat --help                   :: Show usage instructions
```

## Windows Agent Lifecycle (`agent/hostline-lifecycle.ps1`)

After setup completes, manage the running agent safely from `%LOCALAPPDATA%\Hostline\source`. All Windows process arguments are explicitly quoted with CommandLineToArgvW-compliant escaping (`Format-Win32Arg`), so paths containing spaces, apostrophes, or trailing backslashes work reliably:

```powershell
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Hostline\source\agent\hostline-lifecycle.ps1" -Action status
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Hostline\source\agent\hostline-lifecycle.ps1" -Action start -Port 48721
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Hostline\source\agent\hostline-lifecycle.ps1" -Action stop
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Hostline\source\agent\hostline-lifecycle.ps1" -Action restart
```

Pass `-ExportPlaintextCredentials` only if you deliberately want a plaintext `runtime-credentials.json` duplicate written alongside `vault.dpapi.json`.

Optional per-user Windows logon startup task (prompts `yes/no`):

```powershell
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Hostline\source\agent\hostline-lifecycle.ps1" -Action install-startup
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Hostline\source\agent\hostline-lifecycle.ps1" -Action remove-startup
```

## Uninstall

Run **`hostline-uninstall.bat`** (`v0.5.0`). It validates that the target resolves strictly to `%LOCALAPPDATA%\Hostline` (containing `source\`, `config\`, `logs\`, `backups\`, and `tmp\`), refuses to recurse through reparse points, optionally removes only the `HostlineAgent` scheduled task if registered, and removes the legacy shortcut only if it targets `http://127.0.0.1:48721`. It **never** removes Node.js, Bun, user projects, or unrelated processes/services.

## Troubleshooting

- **Download or checksum fails:** Confirm the `v0.5.0` release tag and `.sha256` sidecar exist on GitHub, verify HTTPS access (TLS 1.2) to `github.com`, or pass `--sha256 <published-64-hex>`. The installer tries `Invoke-WebRequest` if `curl.exe` fails and deletes any archive that fails SHA-256 verification before extracting.
- **Dependency install fails:** Confirm HTTPS access to `bun.sh` / `registry.npmjs.org` and that Bun is on `PATH` (when `bun.lock` is present). Because `hostline-setup.bat` rolls back automatically on failure, your previous installation remains active while the failed attempt is preserved under `%LOCALAPPDATA%\Hostline\backups\failed-source-*`.
- **Node.js or Bun verification fails after `winget`:** Close and reopen your terminal so the updated `PATH` takes effect, confirm `node -v` / `bun --version`, and re-run `hostline-setup.bat`.
- **Verification check failed:** Open the latest redacted log in `%LOCALAPPDATA%\Hostline\logs\install-*.log` for full details. Your previous source backup (if upgrading) is automatically restored.
- **Port conflict:** Re-run with `--port <free-port>` (Hostline never terminates existing listeners).
- **PowerShell issues:** Confirm built-in Windows PowerShell 5.1+ (`powershell.exe`) is available on `PATH`.
