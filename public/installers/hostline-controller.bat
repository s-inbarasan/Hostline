@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul 2>&1
title Hostline Desktop Controller (v0.5.0)

:: ============================================================================
:: Hostline Permanent Desktop Controller
:: Installed inside <HL_INSTALL_DIR>\hostline-controller.bat and launched from
:: the Desktop shortcut "Hostline".
:: Safe against spaces, parentheses, exclamation marks (!), and Unicode paths
:: by keeping delayed expansion disabled and delegating path operations cleanly.
:: ============================================================================

set "HL_DASHBOARD_URL="
set "HL_RELEASES_API=https://api.github.com/repos/s-inbarasan/Hostline/releases/latest"
set "HL_INSTALL_DIR="
set "HL_PORT=48721"
set "HL_CLI_PORT="

:: Parse --data-dir and --port arguments
:parse_args
if "%~1"=="" goto :args_done
if /i "%~1"=="--data-dir" (
    if "%~2"=="" (
        echo [ERROR] Missing directory path after --data-dir.
        pause
        exit /b 1
    )
    set "HL_INSTALL_DIR=%~2"
    shift
    shift
    goto :parse_args
)
if /i "%~1"=="--port" (
    if "%~2"=="" (
        echo [ERROR] Missing port number after --port.
        pause
        exit /b 1
    )
    set "HL_CLI_PORT=%~2"
    shift
    shift
    goto :parse_args
)
shift
goto :parse_args

:args_done
where powershell.exe >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Windows PowerShell (powershell.exe^) is required to run Hostline Controller.
    pause
    exit /b 1
)

:: Resolve active Hostline root if --data-dir was not passed explicitly
if not defined HL_INSTALL_DIR call :resolve_install_dir
if errorlevel 1 (
    echo [ERROR] Could not locate a valid Hostline installation directory.
    echo         Run hostline-setup.bat first or pass --data-dir "<path>".
    pause
    exit /b 1
)

:: Normalize paths and read configured port if not overridden
call :refresh_runtime_vars
if errorlevel 1 (
    echo [ERROR] Hostline installation directory failed safety validation: "%HL_INSTALL_DIR%"
    pause
    exit /b 1
)

:menu_loop
call :refresh_status
cls >nul 2>&1
echo.
echo   +--------------------------------------------------------------------+
echo   ^|  Hostline Desktop Controller                              v%HL_CTRL_VER%  ^|
echo   +--------------------------------------------------------------------+
echo.
echo   Installation : %HL_INSTALL_DIR%
echo   Source       : %HL_SOURCE_DIR%
echo   Agent Status : %HL_STATUS_TEXT%
echo   Loopback API : http://127.0.0.1:%HL_PORT%
if defined HL_NODE_VER (
    echo   Node.js      : v%HL_NODE_VER%
) else (
    echo   Node.js      : MISSING (install Node.js 20+ LTS to run Hostline^)
)
echo.
echo   ----------------------------------------------------------------------
echo     1. Start Hostline
echo     2. Open Dashboard
echo     3. Scan ^& Sync
echo     4. AI Connections
echo     5. Maintenance
echo     6. Exit
echo   ----------------------------------------------------------------------
echo.

set "HL_CHOICE="
set /p "HL_CHOICE=  Select an option [1-6]: "

if "%HL_CHOICE%"=="1" goto :opt_start
if "%HL_CHOICE%"=="2" goto :opt_dashboard
if "%HL_CHOICE%"=="3" goto :opt_scan_sync
if "%HL_CHOICE%"=="4" goto :opt_connections
if "%HL_CHOICE%"=="5" goto :opt_maintenance
if "%HL_CHOICE%"=="6" goto :exit_ctrl

echo.
echo   [WARN] Invalid choice "%HL_CHOICE%". Enter 1-6.
pause
goto :menu_loop

:: ============================================================================
:: Menu Handlers
:: ============================================================================
:opt_start
echo.
call :verify_prereqs
if errorlevel 1 (
    pause
    goto :menu_loop
)
echo   Starting Hostline agent...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HL_LIFECYCLE_PS1%" -Action start -DataDir "%HL_INSTALL_DIR%" -Port %HL_PORT%
if errorlevel 1 echo   [ERROR] Start command reported an error. Inspect option 8 logs.
echo.
pause
goto :menu_loop

:opt_stop
echo.
if not exist "%HL_LIFECYCLE_PS1%" (
    echo   [ERROR] Missing lifecycle script: "%HL_LIFECYCLE_PS1%"
    pause
    goto :menu_loop
)
echo   Stopping Hostline agent (verified Hostline PID only^)...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HL_LIFECYCLE_PS1%" -Action stop -DataDir "%HL_INSTALL_DIR%" -Port %HL_PORT%
echo.
pause
goto :menu_loop

:opt_restart
echo.
call :verify_prereqs
if errorlevel 1 (
    pause
    goto :menu_loop
)
echo   Restarting Hostline agent...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HL_LIFECYCLE_PS1%" -Action restart -DataDir "%HL_INSTALL_DIR%" -Port %HL_PORT%
echo.
pause
goto :menu_loop

:opt_dashboard
echo.
call :refresh_status
set "HL_LOCAL_DASH=http://127.0.0.1:%HL_PORT%/live"
if /i "%HL_IS_RUNNING%"=="1" (
    echo   Local Hostline agent is running on http://127.0.0.1:%HL_PORT%.
    echo   Opening local dashboard %HL_LOCAL_DASH% ...
    powershell.exe -NoProfile -Command "$u=$env:HL_LOCAL_DASH; try { Start-Process -FilePath $u; exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }"
    if errorlevel 1 (
        echo   [WARN] Could not launch default browser automatically.
        echo          Open this URL manually: %HL_LOCAL_DASH%
    ) else (
        echo   [OK] Opened local Hostline dashboard in your browser.
        echo        Use option 4 ^(AI Connections^) to generate a one-time pairing code.
    )
) else (
    echo   [INFO] Local Hostline agent is currently stopped.
    echo          Choose option 1 ^(Start Hostline^) first to run the local dashboard.
)
echo.
pause
goto :menu_loop

:opt_connections
echo.
echo   +--------------------------------------------------------------------+
echo   ^|  Hostline AI Connections                                           ^|
echo   +--------------------------------------------------------------------+
echo.
echo     [1] Generate one-time dashboard pairing code (5 min, single use^)
echo     [2] Open AI Client Setup Guides (ChatGPT / Claude / Gemini / Codex / Antigravity^)
echo     [3] Manage optional HTTPS Tunnel (cloudflared^)
echo     [0] Back to main menu
echo.
set "HL_CONN_OPT="
set /p "HL_CONN_OPT=  Choose [0-3]: "
if "%HL_CONN_OPT%"=="1" (
    echo.
    call :verify_prereqs
    if errorlevel 1 (
        pause
        goto :opt_connections
    )
    set "HL_PAIR_CODE="
    for /f "usebackq tokens=*" %%c in (`node "%HL_SOURCE_DIR%\agent\hostline-agent.mjs" --data-dir "%HL_INSTALL_DIR%" --create-pairing-code 2^>nul`) do set "HL_PAIR_CODE=%%c"
    if defined HL_PAIR_CODE (
        echo   +----------------------------------------------------------------+
        echo   ^|  One-Time Pairing Code : %HL_PAIR_CODE%                              ^|
        echo   +----------------------------------------------------------------+
        echo   Enter this code in http://127.0.0.1:%HL_PORT%/live
        echo   Expires in 5 minutes and stops working immediately after one use.
    ) else (
        echo   [ERROR] Could not generate a pairing code. Check Node.js and install path.
    )
    echo.
    pause
    goto :opt_connections
)
if "%HL_CONN_OPT%"=="2" goto :opt_web_ai
if "%HL_CONN_OPT%"=="3" goto :opt_tunnel
goto :menu_loop

:opt_maintenance
echo.
echo   +--------------------------------------------------------------------+
echo   ^|  Hostline Maintenance                                              ^|
echo   +--------------------------------------------------------------------+
echo.
echo     [1] Stop Hostline
echo     [2] Restart Hostline
echo     [3] View Installation Status
echo     [4] Logs, Diagnostics ^& Advanced Vault
echo     [5] Update Hostline (requires verified release + SHA-256^)
echo     [6] Manage optional HTTPS Tunnel
echo     [7] Uninstall Hostline
echo     [0] Back to main menu
echo.
set "HL_MAINT_OPT="
set /p "HL_MAINT_OPT=  Choose [0-7]: "
if "%HL_MAINT_OPT%"=="1" goto :opt_stop
if "%HL_MAINT_OPT%"=="2" goto :opt_restart
if "%HL_MAINT_OPT%"=="3" goto :opt_status
if "%HL_MAINT_OPT%"=="4" goto :opt_logs
if "%HL_MAINT_OPT%"=="5" goto :opt_update
if "%HL_MAINT_OPT%"=="6" goto :opt_tunnel
if "%HL_MAINT_OPT%"=="7" goto :opt_uninstall
goto :menu_loop

:opt_scan_sync
echo.
echo   Scan ^& Sync (read-only system tool inventory^)
echo   Personal files and developer tools are never modified.
echo.
call :refresh_status
if /i "%HL_IS_RUNNING%"=="1" (
    echo   Triggering single shared async scan on running Hostline agent...
    powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; $vRaw = & node (Join-Path $env:HL_SOURCE_DIR 'agent\hostline-agent.mjs') --data-dir $env:HL_INSTALL_DIR --reveal-vault 2>$null | Out-String; if (-not $vRaw) { Write-Output '  [INFO] Vault unavailable; open Dashboard (option 2) and click Scan & Sync.'; exit 0 }; $creds = $vRaw | ConvertFrom-Json; $hdrs = @{ Authorization = ('Bearer ' + $creds.operatorToken); 'X-Hostline-CSRF' = $creds.csrfToken; 'Content-Type' = 'application/json' }; $url = 'http://127.0.0.1:' + $env:HL_PORT + '/api/v1/inventory/scan'; $resp = Invoke-RestMethod -Uri $url -Method Post -Headers $hdrs -Body '{}' -TimeoutSec 15; if ($resp.ok) { Write-Output '  [OK] Async Scan & Sync started. Follow live progress in Dashboard (option 2).' } } catch { Write-Output ('  [WARN] Could not start live scan: ' + $_.Exception.Message) }"
    echo.
    pause
    goto :menu_loop
)
if not exist "%HL_SOURCE_DIR%\agent\hostline-inventory.ps1" (
    echo   [ERROR] Inventory helper not found at "%HL_SOURCE_DIR%\agent\hostline-inventory.ps1".
    pause
    goto :menu_loop
)
echo   Agent is stopped — running one read-only scan locally...
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $ErrorActionPreference='Stop'; $invRaw = & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $env:HL_INVENTORY_PS1 | Out-String; $inv = $invRaw | ConvertFrom-Json; $drives = @($inv.drives); $cands = @($inv.candidates); $skipped = @($inv.skippedLocations); $reg = @($inv.registryApps); Write-Output ('  Drives inspected   : ' + $drives.Count + ' (' + (($drives | ForEach-Object { $_.name + $(if($_.accessible){''}else{' [skipped]'}) }) -join ', ') + ')'); Write-Output ('  Locations scanned  : ' + $inv.locationsScanned); Write-Output ('  Candidate binaries : ' + $cands.Count); Write-Output ('  Registry entries   : ' + $reg.Count); if ($skipped.Count -gt 0) { Write-Output ('  [WARN] Skipped due to permissions/flags (' + $skipped.Count + '):'); $skipped | Select-Object -First 8 | ForEach-Object { Write-Output ('    - ' + $_.path + ' (' + $_.code + ')') } } else { Write-Output '  [OK] All scanned roots accessible without permission skips.' }"
if errorlevel 1 echo   [ERROR] System inventory helper failed.
echo   Start Hostline (option 1) to sync tool inventory into the live dashboard cache.
echo.
pause
goto :menu_loop

:opt_update
echo.
echo   +--------------------------------------------------------------------+
echo   ^|  Hostline Safe Release Update                                      ^|
echo   +--------------------------------------------------------------------+
echo.
call :verify_prereqs
if errorlevel 1 (
    pause
    goto :menu_loop
)

set "HL_UPD_TAG="
set "HL_UPD_ZIP_URL="
set "HL_UPD_SHA_URL="
set "HL_UPD_EXPECTED_SHA="

for /f "usebackq tokens=1,2,3,4 delims=|" %%a in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $hdrs = @{ 'User-Agent' = ('Hostline-Controller/' + $env:HL_CTRL_VER); 'Accept' = 'application/vnd.github+json' }; $rel = Invoke-RestMethod -Uri $env:HL_RELEASES_API -Headers $hdrs -TimeoutSec 20 -ErrorAction Stop; $tag = [string]$rel.tag_name; if (-not $tag -or $tag -notmatch '^[A-Za-z0-9._\-]{1,64}$') { throw 'Invalid release tag returned by GitHub API.' }; $zipUrl = 'https://github.com/s-inbarasan/Hostline/archive/refs/tags/' + $tag + '.zip'; $shaAsset = $rel.assets | Where-Object { $_.name -match '\.sha256$' } | Select-Object -First 1; $shaUrl = if ($shaAsset) { [string]$shaAsset.browser_download_url } else { 'https://github.com/s-inbarasan/Hostline/releases/download/' + $tag + '/Hostline-' + $tag + '.zip.sha256' }; Write-Output ('OK|' + $tag + '|' + $zipUrl + '|' + $shaUrl) } catch { Write-Output ('ERR|' + ($_.Exception.Message -replace '[\r\n\|]+',' ') + '|-|-') }" 2^>nul`) do (
    if "%%a"=="OK" (
        set "HL_UPD_TAG=%%b"
        set "HL_UPD_ZIP_URL=%%c"
        set "HL_UPD_SHA_URL=%%d"
    ) else (
        set "HL_UPD_ERR=%%b"
    )
)

if not defined HL_UPD_TAG (
    echo   [ERROR] Could not query a published Hostline release: %HL_UPD_ERR%
    echo           Hostline updates require a verified release tag + SHA-256 sidecar and never
    echo           silently fall back to an unverified branch archive.
    echo.
    pause
    goto :menu_loop
)

echo   Current version : v%HL_CTRL_VER%
echo   Latest release  : %HL_UPD_TAG%
echo   Release archive : %HL_UPD_ZIP_URL%
echo   Checksum file   : %HL_UPD_SHA_URL%
echo   Preserved data  : config\, vault.dpapi.json, logs\, audit.jsonl, backups\, state.json
echo.

call :ask_yes_no "  Download, verify SHA-256, test, and apply update %HL_UPD_TAG%?" HL_UPD_GO
if not "%HL_UPD_GO%"=="1" (
    echo   Update cancelled. Current installation left untouched.
    pause
    goto :menu_loop
)

:: Remember running state and stop verified Hostline agent cleanly before replacing source
call :refresh_status
set "HL_UPD_WAS_RUNNING=%HL_IS_RUNNING%"
if "%HL_UPD_WAS_RUNNING%"=="1" (
    echo   Stopping running Hostline agent before swapping source...
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HL_LIFECYCLE_PS1%" -Action stop -DataDir "%HL_INSTALL_DIR%" -Port %HL_PORT%
)

:: Fetch required SHA-256 checksum before extraction
set "HL_UPD_TMP=%HL_INSTALL_DIR%\tmp"
if not exist "%HL_UPD_TMP%" powershell.exe -NoProfile -Command "$null=[IO.Directory]::CreateDirectory($env:HL_UPD_TMP)" >nul 2>&1
set "HL_UPD_STAMP="
for /f "usebackq tokens=*" %%t in (`powershell.exe -NoProfile -Command "Get-Date -Format 'yyyyMMdd-HHmmss'" 2^>nul`) do set "HL_UPD_STAMP=%%t"
if not defined HL_UPD_STAMP set "HL_UPD_STAMP=update"
set "HL_UPD_ZIP=%HL_UPD_TMP%\update-%HL_UPD_STAMP%.zip"
set "HL_UPD_SHA_FILE=%HL_UPD_TMP%\update-%HL_UPD_STAMP%.sha256"
set "HL_UPD_STAGE=%HL_UPD_TMP%\stage-%HL_UPD_STAMP%"
set "HL_UPD_BACKUP=%HL_INSTALL_DIR%\backups\source-%HL_UPD_STAMP%"
set "HL_UPD_FAILED=%HL_INSTALL_DIR%\backups\failed-source-%HL_UPD_STAMP%"

echo   Downloading archive and SHA-256 checksum sidecar...
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; if (-not $env:HL_UPD_ZIP_URL.StartsWith('https://') -or -not $env:HL_UPD_SHA_URL.StartsWith('https://')) { throw 'Non-HTTPS release URL rejected.' }; $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -Uri $env:HL_UPD_SHA_URL -OutFile $env:HL_UPD_SHA_FILE -UseBasicParsing -MaximumRedirection 5 -TimeoutSec 30 -ErrorAction Stop; $raw=(Get-Content -LiteralPath $env:HL_UPD_SHA_FILE -Raw -ErrorAction Stop).Trim(); $m=[regex]::Match($raw,'^(?:SHA256\s*\([^)]+\)\s*=\s*)?([0-9a-fA-F]{64})(?:\s|$)',[Text.RegularExpressions.RegexOptions]::IgnoreCase); if(-not $m.Success){ throw 'Published SHA-256 sidecar format invalid.' }; $expected=$m.Groups[1].Value.ToLowerInvariant(); Invoke-WebRequest -Uri $env:HL_UPD_ZIP_URL -OutFile $env:HL_UPD_ZIP -UseBasicParsing -MaximumRedirection 5 -TimeoutSec 300 -ErrorAction Stop; $actual=(Get-FileHash -LiteralPath $env:HL_UPD_ZIP -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant(); if($actual -ne $expected){ throw ('SHA-256 mismatch! expected=' + $expected + ' actual=' + $actual) }; Add-Type -AssemblyName System.IO.Compression.FileSystem; $zip=[IO.Compression.ZipFile]::OpenRead($env:HL_UPD_ZIP); try { foreach($e in $zip.Entries){ $n=$e.FullName; if($n.Contains([char]0) -or $n.StartsWith('/') -or $n.StartsWith('\') -or $n -match '^[A-Za-z]:' -or ($n -split '[\\/]' -contains '..') -or $n.Contains(':')){ throw ('Unsafe path in ZIP: ' + $n) } } } finally { $zip.Dispose() }; $null=[IO.Directory]::CreateDirectory($env:HL_UPD_STAGE); Expand-Archive -LiteralPath $env:HL_UPD_ZIP -DestinationPath $env:HL_UPD_STAGE -Force -ErrorAction Stop; $root=$env:HL_UPD_STAGE; if(-not (Test-Path -LiteralPath (Join-Path $root 'package.json'))){ $dirs=@(Get-ChildItem -LiteralPath $root -Directory -Force); if($dirs.Count -eq 1 -and (Test-Path -LiteralPath (Join-Path $dirs[0].FullName 'package.json'))){ $root=$dirs[0].FullName } else { throw 'Missing package.json in extracted archive.' } }; foreach($rf in @('package.json','agent\hostline-agent.mjs','agent\inventory-engine.mjs','agent\hostline-lifecycle.ps1','public\installers\hostline-controller.bat')){ if(-not (Test-Path -LiteralPath (Join-Path $root $rf) -PathType Leaf)){ throw ('Missing required file in update: ' + $rf) } }; Write-Output $root; exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }" > "%HL_UPD_TMP%\upd-stage-path.txt" 2>"%HL_UPD_TMP%\upd-err.txt"
if errorlevel 1 (
    echo   [ERROR] Update download or SHA-256/ZIP verification failed:
    type "%HL_UPD_TMP%\upd-err.txt"
    call :cleanup_update_tmp
    if "%HL_UPD_WAS_RUNNING%"=="1" powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HL_LIFECYCLE_PS1%" -Action start -DataDir "%HL_INSTALL_DIR%" -Port %HL_PORT% >nul 2>&1
    pause
    goto :menu_loop
)

set "HL_UPD_EXTRACTED="
for /f "usebackq tokens=*" %%r in ("%HL_UPD_TMP%\upd-stage-path.txt") do if not defined HL_UPD_EXTRACTED set "HL_UPD_EXTRACTED=%%r"

echo   Backing up existing source and promoting %HL_UPD_TAG%...
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; if (Test-Path -LiteralPath $env:HL_SOURCE_DIR) { Move-Item -LiteralPath $env:HL_SOURCE_DIR -Destination $env:HL_UPD_BACKUP -ErrorAction Stop }; Move-Item -LiteralPath $env:HL_UPD_EXTRACTED -Destination $env:HL_SOURCE_DIR -ErrorAction Stop; exit 0 } catch { if ((Test-Path -LiteralPath $env:HL_UPD_BACKUP) -and -not (Test-Path -LiteralPath $env:HL_SOURCE_DIR)) { Move-Item -LiteralPath $env:HL_UPD_BACKUP -Destination $env:HL_SOURCE_DIR -ErrorAction SilentlyContinue }; Write-Error $_.Exception.Message; exit 1 }"
if errorlevel 1 (
    echo   [ERROR] Failed to promote staged update. Previous source preserved.
    call :cleanup_update_tmp
    pause
    goto :menu_loop
)

call :cleanup_update_tmp
echo   Installing locked dependencies and running verification checks...
set "HL_UPD_FAIL_REASON="
pushd "%HL_SOURCE_DIR%"
if exist "bun.lock" (
    where bun >nul 2>&1
    if errorlevel 1 (
        set "HL_UPD_FAIL_REASON=Bun is required for frozen-lockfile install (bun.lock present)."
    ) else (
        call bun install --frozen-lockfile
        if errorlevel 1 set "HL_UPD_FAIL_REASON=bun install --frozen-lockfile failed."
    )
) else if exist "package-lock.json" (
    call npm ci
    if errorlevel 1 set "HL_UPD_FAIL_REASON=npm ci failed."
) else (
    set "HL_UPD_FAIL_REASON=No bun.lock or package-lock.json found in update."
)

if not defined HL_UPD_FAIL_REASON (
    call npm run test:mcp
    if errorlevel 1 set "HL_UPD_FAIL_REASON=npm run test:mcp failed."
)
if not defined HL_UPD_FAIL_REASON (
    call npm run typecheck
    if errorlevel 1 set "HL_UPD_FAIL_REASON=npm run typecheck failed."
)
if not defined HL_UPD_FAIL_REASON (
    call npm run build
    if errorlevel 1 set "HL_UPD_FAIL_REASON=npm run build failed."
)
popd

if defined HL_UPD_FAIL_REASON (
    echo.
    echo   [ROLLBACK] Post-promotion check failed: %HL_UPD_FAIL_REASON%
    echo              Restoring previous source automatically...
    powershell.exe -NoProfile -Command "try { $ErrorActionPreference='Stop'; if (Test-Path -LiteralPath $env:HL_SOURCE_DIR) { Move-Item -LiteralPath $env:HL_SOURCE_DIR -Destination $env:HL_UPD_FAILED -ErrorAction Stop }; Move-Item -LiteralPath $env:HL_UPD_BACKUP -Destination $env:HL_SOURCE_DIR -ErrorAction Stop; Write-Output 'OK' } catch { Write-Error $_.Exception.Message; exit 1 }"
    if "%HL_UPD_WAS_RUNNING%"=="1" powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HL_LIFECYCLE_PS1%" -Action start -DataDir "%HL_INSTALL_DIR%" -Port %HL_PORT% >nul 2>&1
    echo   Previous version restored; failed candidate preserved at:
    echo     %HL_UPD_FAILED%
    pause
    goto :menu_loop
)

:: Refresh controller scripts, icon, and installation state metadata (preserving user config & vault)
if exist "%HL_SOURCE_DIR%\public\installers\hostline-uninstall.bat" copy /y "%HL_SOURCE_DIR%\public\installers\hostline-uninstall.bat" "%HL_INSTALL_DIR%\hostline-uninstall.bat" >nul 2>&1
if exist "%HL_SOURCE_DIR%\public\hostline.ico" copy /y "%HL_SOURCE_DIR%\public\hostline.ico" "%HL_INSTALL_DIR%\hostline.ico" >nul 2>&1
call :write_install_state
echo   [OK] Update to %HL_UPD_TAG% succeeded and passed all local checks.
if "%HL_UPD_WAS_RUNNING%"=="1" (
    echo   Restarting Hostline agent...
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HL_LIFECYCLE_PS1%" -Action start -DataDir "%HL_INSTALL_DIR%" -Port %HL_PORT%
)
if exist "%HL_SOURCE_DIR%\public\installers\hostline-controller.bat" (
    copy /y "%HL_SOURCE_DIR%\public\installers\hostline-controller.bat" "%HL_INSTALL_DIR%\hostline-controller.bat" >nul 2>&1
)
echo.
pause
goto :menu_loop

:opt_status
echo.
echo   +--------------------------------------------------------------------+
echo   ^|  Hostline Installation Status                                      ^|
echo   +--------------------------------------------------------------------+
echo   Install Root  : %HL_INSTALL_DIR%
echo   Source Dir    : %HL_SOURCE_DIR%
echo   Config File   : %HL_CONFIG_FILE%
echo   Secret Vault  : %HL_INSTALL_DIR%\vault.dpapi.json
echo   Logs Folder   : %HL_INSTALL_DIR%\logs
echo   Port          : %HL_PORT%
echo.
if exist "%HL_LIFECYCLE_PS1%" (
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HL_LIFECYCLE_PS1%" -Action status -DataDir "%HL_INSTALL_DIR%" -Port %HL_PORT%
) else (
    echo   Lifecycle script not found at %HL_LIFECYCLE_PS1%
)
echo.
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $desktop=[Environment]::GetFolderPath('Desktop'); $lnk=Join-Path $desktop 'Hostline.lnk'; Write-Output ('  Desktop Icon  : ' + $(if(Test-Path -LiteralPath $lnk){ $lnk + ' (present)' }else{ 'Not found on Desktop' })); $t=Get-ScheduledTask -TaskName 'HostlineAgent' -ErrorAction SilentlyContinue; Write-Output ('  Logon Task    : ' + $(if($t){ 'Registered' }else{ 'Not registered' }))"
echo.
pause
goto :menu_loop

:opt_logs
echo.
echo   Logs folder: %HL_INSTALL_DIR%\logs
echo.
echo     [1] Open logs folder in File Explorer
echo     [2] Show recent redacted agent & lifecycle log lines
echo     [3] Reveal DPAPI-sealed operator & client tokens (sensitive!)
echo     [0] Back to main menu
echo.
set "HL_LOG_OPT="
set /p "HL_LOG_OPT=  Choose [0-3]: "
if "%HL_LOG_OPT%"=="1" (
    if exist "%HL_INSTALL_DIR%\logs" (
        powershell.exe -NoProfile -Command "Start-Process explorer.exe -ArgumentList $env:HL_LOG_DIR"
    ) else (
        echo   Logs folder does not exist yet.
    )
    pause
    goto :menu_loop
)
if "%HL_LOG_OPT%"=="2" (
    powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); foreach($f in @('agent.log','lifecycle-stderr.log')){ $p=Join-Path $env:HL_LOG_DIR $f; if(Test-Path -LiteralPath $p){ Write-Output ('--- ' + $f + ' (last 20 lines) ---'); Get-Content -LiteralPath $p -Tail 20 | ForEach-Object { $_ -replace '(?i)(Bearer\s+)[A-Za-z0-9._\-+/=]+', '$1[REDACTED]' } } }"
    echo.
    pause
    goto :menu_loop
)
if "%HL_LOG_OPT%"=="3" (
    echo.
    echo   [SECURITY WARNING] Only reveal tokens if you are about to paste them into /live or an AI client config.
    call :ask_yes_no "  Unseal and print credentials from vault.dpapi.json?" HL_REVEAL_OK
    if "%HL_REVEAL_OK%"=="1" (
        node "%HL_SOURCE_DIR%\agent\hostline-agent.mjs" --data-dir "%HL_INSTALL_DIR%" --reveal-vault
    )
    echo.
    pause
    goto :menu_loop
)
goto :menu_loop

:opt_uninstall
echo.
if exist "%HL_INSTALL_DIR%\hostline-uninstall.bat" (
    call "%HL_INSTALL_DIR%\hostline-uninstall.bat" --data-dir "%HL_INSTALL_DIR%"
    if not exist "%HL_INSTALL_DIR%\source" (
        echo   Uninstall completed. Exiting controller.
        endlocal
        exit /b 0
    )
) else if exist "%HL_SOURCE_DIR%\public\installers\hostline-uninstall.bat" (
    call "%HL_SOURCE_DIR%\public\installers\hostline-uninstall.bat" --data-dir "%HL_INSTALL_DIR%"
) else (
    echo   [ERROR] Uninstaller not found inside "%HL_INSTALL_DIR%".
    pause
)
goto :menu_loop

:opt_tunnel
echo.
echo   +--------------------------------------------------------------------+
echo   ^|  Web AI HTTPS Tunnel Bridge (cloudflared - Opt-In)                 ^|
echo   +--------------------------------------------------------------------+
echo.
echo   Loopback Hostline stays bound strictly to 127.0.0.1:%HL_PORT%.
echo   Enabling a Cloudflare Quick Tunnel creates a temporary HTTPS URL
echo   strictly for /mcp with Bearer token auth required (operator routes
echo   remain blocked remotely^).
echo.
call :refresh_status
if not "%HL_IS_RUNNING%"=="1" (
    echo   [INFO] Start Hostline (option 1^) first so the local MCP bridge is listening.
    pause
    goto :menu_loop
)
echo     [1] Start Cloudflare Quick Tunnel (cloudflared^)
echo     [2] Stop active HTTPS Tunnel
echo     [3] Open AI Client Setup Guides (ChatGPT / Claude / Gemini / Codex / Antigravity^)
echo     [0] Back to main menu
echo.
set "HL_TUN_OPT="
set /p "HL_TUN_OPT=  Choose [0-3]: "
if "%HL_TUN_OPT%"=="1" (
    where cloudflared >nul 2>&1
    if errorlevel 1 (
        echo   [INFO] cloudflared was not found on PATH.
        where winget >nul 2>&1
        if not errorlevel 1 (
            call :ask_yes_no "  Install Cloudflare.cloudflared via winget?" HL_CF_OK
            if "%HL_CF_OK%"=="1" winget install --id Cloudflare.cloudflared -e --accept-source-agreements --accept-package-agreements
        )
    )
    powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; $vRaw = & node (Join-Path $env:HL_SOURCE_DIR 'agent\hostline-agent.mjs') --data-dir $env:HL_INSTALL_DIR --reveal-vault 2>$null | Out-String; if (-not $vRaw) { throw 'Could not unseal DPAPI vault for operator auth.' }; $creds = $vRaw | ConvertFrom-Json; $hdrs = @{ Authorization = ('Bearer ' + $creds.operatorToken); 'X-Hostline-CSRF' = $creds.csrfToken; 'Content-Type' = 'application/json' }; $url = 'http://127.0.0.1:' + $env:HL_PORT + '/api/v1/network/tunnel/start'; $body = @{ provider = 'cloudflared-quick' } | ConvertTo-Json -Compress; $resp = Invoke-RestMethod -Uri $url -Method Post -Headers $hdrs -Body $body -TimeoutSec 20; if ($resp.ok -and $resp.data.tunnelEndpoint) { Write-Output ('  [OK] HTTPS Tunnel ready: ' + $resp.data.tunnelEndpoint + '/mcp'); Write-Output '  Paste that URL + a Client Bearer Token into your AI client (see Connections in http://127.0.0.1:' + $env:HL_PORT + '/live)' } else { Write-Output '  [WARN] Tunnel started; check Live Dashboard Network panel for endpoint.' } } catch { Write-Output ('  [ERROR] ' + $_.Exception.Message) }"
    echo.
    pause
    goto :menu_loop
)
if "%HL_TUN_OPT%"=="2" (
    powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; $vRaw = & node (Join-Path $env:HL_SOURCE_DIR 'agent\hostline-agent.mjs') --data-dir $env:HL_INSTALL_DIR --reveal-vault 2>$null | Out-String; if (-not $vRaw) { throw 'Could not unseal DPAPI vault for operator auth.' }; $creds = $vRaw | ConvertFrom-Json; $hdrs = @{ Authorization = ('Bearer ' + $creds.operatorToken); 'X-Hostline-CSRF' = $creds.csrfToken }; $url = 'http://127.0.0.1:' + $env:HL_PORT + '/api/v1/network/tunnel/stop'; $resp = Invoke-RestMethod -Uri $url -Method Post -Headers $hdrs -TimeoutSec 15; Write-Output '  [OK] HTTPS tunnel stopped. Loopback-only mode active.' } catch { Write-Output ('  [ERROR] ' + $_.Exception.Message) }"
    echo.
    pause
    goto :menu_loop
)
if "%HL_TUN_OPT%"=="3" goto :opt_web_ai
goto :menu_loop

:opt_web_ai
echo.
set "HL_WEB_AI_URL=https://hostline.vercel.app/html-dev/connections"
echo   Opening %HL_WEB_AI_URL% ...
powershell.exe -NoProfile -Command "$u=$env:HL_WEB_AI_URL; try { Start-Process -FilePath $u; exit 0 } catch { exit 1 }"
if errorlevel 1 echo   Open manually: %HL_WEB_AI_URL%
echo.
pause
goto :menu_loop

:exit_ctrl
echo.
endlocal
exit /b 0

:: ============================================================================
:: Subroutines
:: ============================================================================
:resolve_install_dir
set "HL_SELF_DIR=%~dp0"
if "%HL_SELF_DIR:~-1%"=="\" set "HL_SELF_DIR=%HL_SELF_DIR:~0,-1%"
if exist "%HL_SELF_DIR%\source\package.json" (
    set "HL_INSTALL_DIR=%HL_SELF_DIR%"
    exit /b 0
)
for /f "usebackq tokens=*" %%d in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $docsRaw=if($env:HL_DOCUMENTS_DIR){$env:HL_DOCUMENTS_DIR}else{[Environment]::GetFolderPath('MyDocuments')}; $cands=@($env:LOCALAPPDATA,$env:APPDATA,$env:USERPROFILE,$docsRaw) | Where-Object { $_ } | ForEach-Object { [IO.Path]::GetFullPath($_).TrimEnd('\') + '\Hostline' }; $found=@(); foreach($c in $cands){ if((Test-Path -LiteralPath (Join-Path $c 'install-state.json')) -or (Test-Path -LiteralPath (Join-Path $c 'source\package.json'))){ $found+=$c } }; if($found.Count -eq 1){ Write-Output $found[0]; exit 0 }; exit 1" 2^>nul`) do set "HL_INSTALL_DIR=%%d"
if not defined HL_INSTALL_DIR exit /b 1
exit /b 0

:refresh_runtime_vars
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $d=[IO.Path]::GetFullPath($env:HL_INSTALL_DIR).TrimEnd('\'); if(-not (Test-Path -LiteralPath $d -PathType Container)){ exit 1 }; $it=Get-Item -LiteralPath $d -Force; if(($it.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){ exit 2 }; exit 0 } catch { exit 3 }" >nul 2>&1
if errorlevel 1 exit /b 1
set "HL_SOURCE_DIR=%HL_INSTALL_DIR%\source"
set "HL_CONFIG_FILE=%HL_INSTALL_DIR%\config\agent.json"
set "HL_LOG_DIR=%HL_INSTALL_DIR%\logs"
set "HL_LIFECYCLE_PS1=%HL_SOURCE_DIR%\agent\hostline-lifecycle.ps1"
set "HL_INVENTORY_PS1=%HL_SOURCE_DIR%\agent\hostline-inventory.ps1"
set "HL_CTRL_VER=0.5.0"
if exist "%HL_SOURCE_DIR%\package.json" (
    for /f "usebackq tokens=*" %%v in (`powershell.exe -NoProfile -Command "try { (Get-Content -LiteralPath (Join-Path $env:HL_SOURCE_DIR 'package.json') -Raw | ConvertFrom-Json).version } catch {}" 2^>nul`) do if not "%%v"=="" set "HL_CTRL_VER=%%v"
)
if not defined HL_CLI_PORT if exist "%HL_CONFIG_FILE%" (
    for /f "usebackq tokens=*" %%p in (`powershell.exe -NoProfile -Command "try { $p=(Get-Content -LiteralPath $env:HL_CONFIG_FILE -Raw | ConvertFrom-Json).port; if($p -ge 1024 -and $p -le 65535){ [string]$p } } catch {}" 2^>nul`) do if not "%%p"=="" set "HL_PORT=%%p"
)
if defined HL_CLI_PORT set "HL_PORT=%HL_CLI_PORT%"
exit /b 0

:refresh_status
set "HL_IS_RUNNING=0"
set "HL_STATUS_TEXT=Stopped"
set "HL_NODE_VER="
call :refresh_node_path
for /f "usebackq tokens=*" %%n in (`node -v 2^>nul`) do set "HL_NODE_VER=%%n"
if defined HL_NODE_VER set "HL_NODE_VER=%HL_NODE_VER:v=%"
if exist "%HL_LIFECYCLE_PS1%" (
    for /f "usebackq tokens=1,2,3 delims=|" %%a in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $j = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $env:HL_LIFECYCLE_PS1 -Action status -DataDir $env:HL_INSTALL_DIR -Port ([int]$env:HL_PORT) -Json | ConvertFrom-Json; if($j.status -eq 'running'){ Write-Output ('1|Running (PID ' + $j.pid + ', v' + $j.version + ')') } elseif($j.status -eq 'unresponsive'){ Write-Output ('1|Running (PID ' + $j.pid + ', health pending)') } elseif($j.portOccupiedByOther){ Write-Output ('0|Stopped (port ' + $env:HL_PORT + ' used by PID ' + $j.portOccupiedByOther + ')') } else { Write-Output '0|Stopped' } } catch { Write-Output '0|Stopped' }" 2^>nul`) do (
        set "HL_IS_RUNNING=%%a"
        set "HL_STATUS_TEXT=%%b"
    )
) else (
    set "HL_STATUS_TEXT=Incomplete install (missing lifecycle script)"
)
exit /b 0

:refresh_node_path
where node >nul 2>&1
if not errorlevel 1 exit /b 0
for /f "usebackq tokens=*" %%p in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $m=[Environment]::GetEnvironmentVariable('Path','Machine'); $u=[Environment]::GetEnvironmentVariable('Path','User'); $extra=@((Join-Path $env:ProgramFiles 'nodejs'),(Join-Path $env:LOCALAPPDATA 'Programs\nodejs'),(Join-Path $env:USERPROFILE 'scoop\apps\nodejs\current')) | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Container) }; Write-Output (($extra + @($m,$u) | Where-Object { $_ }) -join ';')" 2^>nul`) do set "PATH=%%p;%PATH%"
exit /b 0

:verify_prereqs
call :refresh_node_path
where node >nul 2>&1
if errorlevel 1 (
    echo   [ERROR] Node.js 20+ LTS is not on PATH.
    echo           Install Node.js 20+ LTS from https://nodejs.org/ and reopen Controller.
    exit /b 1
)
if not exist "%HL_SOURCE_DIR%\agent\hostline-agent.mjs" (
    echo   [ERROR] Hostline agent script is missing at "%HL_SOURCE_DIR%\agent\hostline-agent.mjs".
    exit /b 1
)
exit /b 0

:write_install_state
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $dest = Join-Path $env:HL_INSTALL_DIR 'install-state.json'; $st = [ordered]@{ schemaVersion = 1; version = $env:HL_CTRL_VER; installRoot = $env:HL_INSTALL_DIR; sourceDir = $env:HL_SOURCE_DIR; configFile = $env:HL_CONFIG_FILE; vaultFile = (Join-Path $env:HL_INSTALL_DIR 'vault.dpapi.json'); controllerPath = (Join-Path $env:HL_INSTALL_DIR 'hostline-controller.bat'); shortcutPath = (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Hostline.lnk'); port = [int]$env:HL_PORT; updatedAt = (Get-Date -Format 'o') }; $tmp = Join-Path $env:HL_INSTALL_DIR ('install-state.' + [Guid]::NewGuid().ToString('N') + '.tmp'); [IO.File]::WriteAllText($tmp, ($st | ConvertTo-Json -Depth 4), [Text.UTF8Encoding]::new($false)); Move-Item -LiteralPath $tmp -Destination $dest -Force -ErrorAction Stop } catch {}" >nul 2>&1
exit /b 0

:cleanup_update_tmp
if defined HL_UPD_ZIP if exist "%HL_UPD_ZIP%" del /f /q "%HL_UPD_ZIP%" >nul 2>&1
if defined HL_UPD_SHA_FILE if exist "%HL_UPD_SHA_FILE%" del /f /q "%HL_UPD_SHA_FILE%" >nul 2>&1
if exist "%HL_UPD_TMP%\upd-stage-path.txt" del /f /q "%HL_UPD_TMP%\upd-stage-path.txt" >nul 2>&1
if exist "%HL_UPD_TMP%\upd-err.txt" del /f /q "%HL_UPD_TMP%\upd-err.txt" >nul 2>&1
if defined HL_UPD_STAGE if exist "%HL_UPD_STAGE%" powershell.exe -NoProfile -Command "if(Test-Path -LiteralPath $env:HL_UPD_STAGE){ Remove-Item -LiteralPath $env:HL_UPD_STAGE -Recurse -Force -ErrorAction SilentlyContinue }" >nul 2>&1
exit /b 0

:ask_yes_no
set "AYN_PROMPT=%~1"
set "AYN_VAR=%~2"
:ayn_loop
set "AYN_ANS="
set /p "AYN_ANS=%AYN_PROMPT% [yes/no]: "
if /i "%AYN_ANS%"=="yes" ( set "%AYN_VAR%=1" & exit /b 0 )
if /i "%AYN_ANS%"=="y" ( set "%AYN_VAR%=1" & exit /b 0 )
if /i "%AYN_ANS%"=="no" ( set "%AYN_VAR%=0" & exit /b 0 )
if /i "%AYN_ANS%"=="n" ( set "%AYN_VAR%=0" & exit /b 0 )
echo   Please type "yes" or "no".
goto :ayn_loop
