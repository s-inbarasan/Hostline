# Windows Installation Guide — Hostline

## Preview Status

The downloadable `hostline-setup.bat` file provided at [https://hostline.vercel.app/download](https://hostline.vercel.app/download) is a **discovery-first preview bootstrapper**. It inspects OS metadata, volume capacities, installed runtimes, and TCP port ownership, asks for explicit confirmation, and prepares `%LOCALAPPDATA%\Hostline`. It does not download or execute any native agent binaries, does not crawl personal files, and does not stop unrelated Windows services.

## Intended Native Lifecycle

1. Download `hostline-setup.bat` from `https://hostline.vercel.app/download`.
2. Verify Windows version and CPU architecture (`x64` or `arm64`).
3. Enumerate volume metadata (drive letter, label, filesystem, total/free size).
4. Detect Node.js, Git, PowerShell 7, `winget`, and Chrome.
5. Conservatively check whether TCP port `48721` is occupied by any listening process; do not terminate existing PIDs.
6. Present discovered facts and planned filesystem changes.
7. Require explicit `yes` confirmation before creating directories.
8. Download and SHA-256 verify signed release archive (native release step).
9. Install agent under `%LOCALAPPDATA%\Hostline`.
10. Generate unique DPAPI-protected credentials and empty directory allowlist.
11. Start agent on `127.0.0.1:48721` and verify `/api/v1/health`.
12. Open dashboard in Chrome.
13. Optionally create Desktop shortcut using `hostline.ico`.

## Uninstall

Run `hostline-uninstall.bat` to remove the preview workspace. It validates the target path, refuses reparse-point directories, and removes a legacy shortcut only when its target matches Hostline's former default dashboard URL. It does not stop running processes or services.
