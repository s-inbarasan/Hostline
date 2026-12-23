# Windows Installation Guide — Hostline (v0.5.0)

## Self-Contained One-File Setup

Download **`hostline-setup.bat`** from [https://hostline.vercel.app/download](https://hostline.vercel.app/download) and run it directly — **no manual ZIP download, Git clone, or extraction is required**.

### Automated workflow (`hostline-setup.bat`)

1. **System & tool discovery:** Detects Windows version (`10 22H2+` build `19045+` or `11`), architecture (`x64`/`arm64`), PowerShell version, `curl.exe` / `Invoke-WebRequest`, `winget`, `Node.js` (minimum `20.0.0`), `npm`, and TCP port `48721` ownership. Checks `%LOCALAPPDATA%\Hostline` for unsafe reparse points before making changes.
2. **Node.js prerequisite:** If Node.js `>= 20` is missing or incompatible, explains why it is required, offers installation of `OpenJS.NodeJS.LTS` via `winget` after explicit `yes/no` approval, refreshes `PATH`, and verifies both `node -v` and `npm -v` afterward.
3. **Explicit consent:** Displays the download URL, destination (`%LOCALAPPDATA%\Hostline\source`), existing installation/backup plan, config preservation notice, and log location — waits for `yes` before writing anything.
4. **Workspace prep, ACL hardening & validated download:** Creates per-user folders with owner-only `icacls` ACLs, starts a redacted installation log under `%LOCALAPPDATA%\Hostline\logs\install-YYYYMMDD-HHMMSS.log`, and downloads:
   ```
   https://github.com/s-inbarasan/Hostline/archive/refs/heads/main.zip
   ```
   Prefers `curl.exe` (HTTPS, TLS 1.2) with automatic fallback to PowerShell `Invoke-WebRequest`. Validates HTTP success, minimum file size, `PK` ZIP header bytes, central directory integrity, non-empty contents, Zip-Slip path traversal protection, and presence of `package.json`.
5. **Extraction, validation & safe upgrade:** Extracts via built-in PowerShell `Expand-Archive` into a staging folder, rejects reparse points, validates required files/directories and `package.json` syntax **before** touching any existing install or executing code. If `%LOCALAPPDATA%\Hostline\source` already exists, moves it safely to `%LOCALAPPDATA%\Hostline\backups\source-YYYYMMDD-HHMMSS` (with automatic rollback on move failure) and **preserves** existing `config\agent.json`, credentials, tokens, `state.json`, `vault.dpapi.json`, `audit.jsonl`, and `logs\`. Cleans up temp ZIP and staging files only after extraction, validation, and promotion succeed.
6. **Dependency install:** Runs `npm install` from `%LOCALAPPDATA%\Hostline\source` with path-safe quoting (supports spaces in user paths) and secret redaction on logged output.
7. **Dynamic verification checks:** Reads the real scripts from `package.json` (never invents names) and runs MCP integration tests (`test:mcp`), TypeScript checks (`typecheck`), and production build (`build`), reporting individual `PASS` / `FAIL` / `MISSING` results and the actual failure reason.
8. **Completion & optional launch:** Writes `STATUS: SUCCESS` (or `STATUS: FAILED`) to the install log so Ctrl+C or failures never leave a misleading success state. Only when required checks pass, offers to launch Hostline using the discovered `npm run <agent>` command and checks `/api/v1/health`.

### Useful options

```bat
hostline-setup.bat                  :: Full interactive self-contained setup
hostline-setup.bat --discover-only  :: Read-only system check (zero disk writes)
hostline-setup.bat --port 48722     :: Choose an alternate loopback port (1024-65535)
hostline-setup.bat --skip-launch    :: Skip launch prompt and final pause
hostline-setup.bat --help           :: Show usage instructions
```

## Windows Agent Lifecycle (`agent/hostline-lifecycle.ps1`)

After setup completes, manage the running agent safely from `%LOCALAPPDATA%\Hostline\source`:

```powershell
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Hostline\source\agent\hostline-lifecycle.ps1" -Action status
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Hostline\source\agent\hostline-lifecycle.ps1" -Action start -Port 48721
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Hostline\source\agent\hostline-lifecycle.ps1" -Action stop
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Hostline\source\agent\hostline-lifecycle.ps1" -Action restart
```

Optional per-user Windows logon startup task (prompts `yes/no`):

```powershell
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Hostline\source\agent\hostline-lifecycle.ps1" -Action install-startup
powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Hostline\source\agent\hostline-lifecycle.ps1" -Action remove-startup
```

## Uninstall

Run **`hostline-uninstall.bat`** (`v0.5.0`). It validates that the target resolves strictly to `%LOCALAPPDATA%\Hostline` (containing `source\`, `config\`, `logs\`, `backups\`, and `tmp\`), refuses to recurse through reparse points, optionally removes only the `HostlineAgent` scheduled task if registered, and removes the legacy shortcut only if it targets `http://127.0.0.1:48721`. It **never** removes Node.js, user projects, or unrelated processes/services.

## Troubleshooting

- **Download fails:** Check HTTPS access (TLS 1.2) to `github.com` and proxy/firewall settings. The installer automatically tries `Invoke-WebRequest` if `curl.exe` fails.
- **Node.js verification fails after `winget`:** Close and reopen your terminal so the updated `PATH` takes effect, confirm `node -v`, and re-run `hostline-setup.bat`.
- **Verification check failed:** Open the latest redacted log in `%LOCALAPPDATA%\Hostline\logs\install-*.log` for full details. Your previous source backup (if upgrading) remains in `%LOCALAPPDATA%\Hostline\backups\`.
- **Port conflict:** Re-run with `--port <free-port>` (Hostline never terminates existing listeners).
- **PowerShell issues:** Confirm built-in Windows PowerShell 5.1+ (`powershell.exe`) is available on `PATH`.
