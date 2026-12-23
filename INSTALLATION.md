# Windows Installation Guide — Hostline

## Preview Status

The downloadable `hostline-setup.bat` file provided by `/download` is a **discovery-first preview bootstrapper**. It inspects OS metadata, volume capacities, installed runtimes, and port availability on `127.0.0.1:48721`, asks for explicit confirmation, and prepares `%LOCALAPPDATA%\Hostline`. It does not download or execute unsigned binaries, does not crawl personal files, and does not stop unrelated Windows services.

## Intended Native Lifecycle

1. Download `hostline-setup.bat` from `/download`.
2. Verify Windows version and CPU architecture (`x64` or `arm64`).
3. Enumerate volume metadata (drive letter, label, filesystem, total/free size).
4. Detect Node.js, Git, PowerShell 7, `winget`, and Chrome.
5. Check port `48721` on `127.0.0.1` for conflicts without killing existing PIDs.
6. Present discovered facts and planned filesystem changes.
7. Require explicit `yes` confirmation before creating directories.
8. Download and SHA-256 verify signed release archive (native release step).
9. Install agent under `%LOCALAPPDATA%\Hostline`.
10. Generate unique DPAPI-protected credentials and empty directory allowlist.
11. Start agent on `127.0.0.1:48721` and verify `/api/v1/health`.
12. Open dashboard in Chrome.
13. Optionally create Desktop shortcut using `hostline.ico`.

## Uninstall

Run `hostline-uninstall.bat` (or remove `%LOCALAPPDATA%\Hostline` and the optional Desktop shortcut). User project directories and unrelated services are never touched.
