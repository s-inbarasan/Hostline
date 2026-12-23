# Windows Installation Guide — Hostline (v0.5.0)

## Download & Safe Setup

Download `hostline-setup.bat` from [https://hostline.vercel.app/download](https://hostline.vercel.app/download).

`hostline-setup.bat` (`v0.5.0`) performs safe, discovery-first installation:
1. Detects Windows version (`10 22H2+` / `11`), architecture (`x64` or `arm64`), and storage volume metadata (never crawls personal folders).
2. Inspects installed dependencies (`Node.js >= 20`, `winget`, `Git`, `PowerShell 7`, `VS Code`, `Docker`, `Chrome`). Working dependencies are **never** reinstalled, downgraded, or silently upgraded.
3. Checks whether TCP port `48721` is already occupied and never terminates unrelated processes.
4. Refuses to write through pre-existing junctions/reparse points under `%LOCALAPPDATA%\Hostline`.
5. Asks for explicit `yes` confirmation before creating directories, writing a starter `agent.json` (with `allowedExecutables: []`, `allowScriptHosts: false`, `maxOutputBytes: 65536`), or installing missing required `OpenJS.NodeJS.LTS` via `winget`.
6. Verifies Node.js post-install, applies owner-only `icacls` ACLs to `%LOCALAPPDATA%\Hostline`, and writes persistent logs to `%LOCALAPPDATA%\Hostline\logs\install-*.log`.

Run read-only discovery with zero disk writes:

```bat
hostline-setup.bat --discover-only
```

## Windows Agent Lifecycle (`agent/hostline-lifecycle.ps1`)

The PowerShell lifecycle helper tracks only a verified PID file (`%LOCALAPPDATA%\Hostline\agent.pid`) and checks that the running command line matches `hostline-agent.mjs` before stopping anything:

```powershell
powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action status
powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action start -Port 48721
powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action stop
powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action restart
```

Optional per-user Windows logon startup task (explicit `yes/no` prompt required):

```powershell
powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action install-startup
powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action remove-startup
```

## Rollback & Uninstall

Run `hostline-uninstall.bat` (`v0.5.0`). It validates that the target resolves strictly to `%LOCALAPPDATA%\Hostline`, refuses to recurse through reparse points, optionally removes only the `HostlineAgent` scheduled task if registered, and removes the legacy shortcut only if it targets `http://127.0.0.1:48721`. It **never** deletes user projects, Node.js, or unrelated developer environments.
