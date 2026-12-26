@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul 2>&1
title Hostline One-Time Windows Setup (v0.5.0)

:: ============================================================================
:: Hostline Self-Contained Windows Setup & Desktop Registration (v0.5.0)
:: Website    : https://hostline.vercel.app/
:: Repository : https://github.com/s-inbarasan/Hostline
:: Default    : http://127.0.0.1:48721 (loopback-only)
::
:: Safe against spaces, parentheses (), exclamation marks (!), and non-ASCII
:: Unicode folder names by keeping delayed expansion disabled and delegating
:: path, JSON, ACL, hash, archive, and shortcut work cleanly to PowerShell/.NET.
:: ============================================================================

set "HL_VERSION=0.5.0"
set "HL_DEFAULT_REF=v0.5.0"
set "HL_RELEASE_REF=%HL_DEFAULT_REF%"
set "HL_PINNED_SHA256="
set "HL_EXPECTED_SHA256="
set "HL_ACTUAL_SHA256=none"
set "HL_SHA256_SOURCE=none"
set "HL_ALLOW_UNVERIFIED=0"
set "HL_REF_KIND=tag"
set "HL_REPO_ZIP_URL="
set "HL_SIDECAR_SHA_URL="

set "HL_HOST=127.0.0.1"
set "HL_PORT=48721"
set "HL_DISCOVER_ONLY=0"
set "HL_SKIP_LAUNCH=0"
set "HL_FORCE_REPAIR=0"
set "HL_NODE_MIN=20.0.0"

set "HL_INSTALL_MODE=fresh"
set "HL_INSTALL_LABEL=none"
set "HL_INSTALL_DIR="
set "HL_SOURCE_DIR="
set "HL_CONFIG_DIR="
set "HL_CONFIG_FILE="
set "HL_LOG_DIR="
set "HL_BACKUP_DIR="
set "HL_TMP_DIR="
set "HL_CAND_DIAG="
set "HL_LAST_CREATE_ERR="
set "HL_SHORTCUT_STATUS=Not created"

set "HL_NODE_STATUS=MISSING"
set "HL_NODE_VER=none"
set "HL_NPM_STATUS=MISSING"
set "HL_NPM_VER=none"
set "HL_BUN_STATUS=MISSING"
set "HL_BUN_VER=none"
set "HL_WINGET_STATUS=MISSING"
set "HL_WINGET_VER=none"
set "HL_GIT_STATUS=MISSING"
set "HL_GIT_VER=none"
set "HL_PS_STATUS=MISSING"
set "HL_PS_VER=none"
set "HL_CURL_STATUS=MISSING"
set "HL_CURL_VER=none"
set "HL_IWR_STATUS=MISSING"
set "HL_DL_METHOD=none"
set "HL_LOGGING=0"
set "HL_LOG_FILE="
set "HL_ZIP_FILE="
set "HL_CHECKSUM_FILE="
set "HL_STAGE_DIR="
set "HL_STEP_OUT="
set "HL_BACKUP_SRC_DIR="
set "HL_FAILED_SRC_DIR="
set "HL_EXISTING_SRC=0"
set "HL_EXISTING_CFG=0"
set "HL_DID_BACKUP=0"
set "HL_PROMOTED=0"
set "HL_ROLLED_BACK=0"
set "HL_LAUNCHED=0"
set "HL_INSTALL_STAGE=init"
set "HL_OVERALL_OK=0"

set "HL_DEPS_CMD=none"
set "HL_SCR_MCP=MISSING"
set "HL_SCR_TSC=MISSING"
set "HL_SCR_BUILD=MISSING"
set "HL_SCR_AGENT=MISSING"
set "HL_RES_DEPS=SKIPPED"
set "HL_RES_MCP=SKIPPED"
set "HL_RES_TSC=SKIPPED"
set "HL_RES_BUILD=SKIPPED"
set "HL_DET_DEPS=not run"
set "HL_DET_MCP=not run"
set "HL_DET_TSC=not run"
set "HL_DET_BUILD=not run"

:: --- Parse CLI arguments ---
:parse_args
if "%~1"=="" goto :args_done
if /i "%~1"=="--help" goto :show_help
if /i "%~1"=="-h" goto :show_help
if /i "%~1"=="/?" goto :show_help
if /i "%~1"=="--discover-only" (
    set "HL_DISCOVER_ONLY=1"
    shift
    goto :parse_args
)
if /i "%~1"=="--skip-launch" (
    set "HL_SKIP_LAUNCH=1"
    shift
    goto :parse_args
)
if /i "%~1"=="--repair" (
    set "HL_FORCE_REPAIR=1"
    shift
    goto :parse_args
)
if /i "%~1"=="--allow-unverified-branch" (
    set "HL_ALLOW_UNVERIFIED=1"
    shift
    goto :parse_args
)
if /i "%~1"=="--port" (
    if "%~2"=="" (
        echo [ERROR] Missing port number after --port.
        exit /b 1
    )
    set "HL_PORT=%~2"
    shift
    shift
    goto :parse_args
)
if /i "%~1"=="--ref" (
    if "%~2"=="" (
        echo [ERROR] Missing tag, commit SHA, or branch name after --ref.
        exit /b 1
    )
    set "HL_RELEASE_REF=%~2"
    shift
    shift
    goto :parse_args
)
if /i "%~1"=="--sha256" (
    if "%~2"=="" (
        echo [ERROR] Missing 64-character hex digest after --sha256.
        exit /b 1
    )
    set "HL_EXPECTED_SHA256=%~2"
    set "HL_SHA256_SOURCE=cli"
    shift
    shift
    goto :parse_args
)
echo [ERROR] Unknown option: %~1
echo Run "%~nx0 --help" to view supported options.
exit /b 1

:show_help
echo.
echo   Hostline Self-Contained Windows Setup (v%HL_VERSION%)
echo   ----------------------------------------------------------------------
echo   Usage:
echo     %~nx0                          One-time setup / maintenance check
echo     %~nx0 --ref ^<tag^|sha^|branch^>   Select release tag, 40-char SHA, or branch
echo     %~nx0 --sha256 ^<64-hex^>        Require exact SHA-256 checksum before extract
echo     %~nx0 --allow-unverified-branch Opt in to unpinned branch or missing checksum
echo     %~nx0 --repair                 Reinstall/verify existing root preserving data
echo     %~nx0 --discover-only          Read-only system inspection (zero disk writes)
echo     %~nx0 --port ^<num^>             Specify loopback port (default: 48721)
echo     %~nx0 --skip-launch            Skip launch prompt and final pause
echo     %~nx0 --help                   Show this help message
echo.
exit /b 0

:args_done
where powershell.exe >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Windows PowerShell (powershell.exe^) was not found on PATH.
    echo         Hostline requires built-in Windows PowerShell 5.1 or newer.
    call :maybe_pause
    exit /b 1
)

call :validate_port "%HL_PORT%"
if errorlevel 1 (
    echo [ERROR] Invalid port "%HL_PORT%". Choose a number between 1024 and 65535.
    call :maybe_pause
    exit /b 1
)

for /f "usebackq tokens=1,2,3 delims=|" %%a in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $r = [string]$env:HL_RELEASE_REF; if ($r -notmatch '^[A-Za-z0-9._\-]{1,64}$') { exit 2 }; if ($r -match '^[0-9a-fA-F]{40}$') { Write-Output ('commit|https://github.com/s-inbarasan/Hostline/archive/' + $r + '.zip|NONE') } elseif ($r -in @('main','master','develop')) { Write-Output ('branch|https://github.com/s-inbarasan/Hostline/archive/refs/heads/' + $r + '.zip|NONE') } else { Write-Output ('tag|https://github.com/s-inbarasan/Hostline/archive/refs/tags/' + $r + '.zip|https://github.com/s-inbarasan/Hostline/releases/download/' + $r + '/Hostline-' + $r + '.zip.sha256') }" 2^>nul`) do (
    set "HL_REF_KIND=%%a"
    set "HL_REPO_ZIP_URL=%%b"
    set "HL_SIDECAR_SHA_URL=%%c"
)
if not defined HL_REPO_ZIP_URL (
    echo [ERROR] Invalid --ref value "%HL_RELEASE_REF%". Use a tag, 40-char SHA, or branch name.
    call :maybe_pause
    exit /b 1
)
if "%HL_SIDECAR_SHA_URL%"=="NONE" set "HL_SIDECAR_SHA_URL="

if defined HL_EXPECTED_SHA256 goto :check_explicit_sha
if /i "%HL_RELEASE_REF%"=="%HL_DEFAULT_REF%" if defined HL_PINNED_SHA256 (
    set "HL_EXPECTED_SHA256=%HL_PINNED_SHA256%"
    set "HL_SHA256_SOURCE=pinned"
)
goto :sha_checked

:check_explicit_sha
powershell.exe -NoProfile -Command "if ([string]$env:HL_EXPECTED_SHA256 -cmatch '^[0-9a-fA-F]{64}$') { exit 0 } else { exit 1 }" >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Invalid --sha256 digest. Provide exactly 64 hexadecimal characters.
    call :maybe_pause
    exit /b 1
)

:sha_checked
cls >nul 2>&1
echo.
echo   +--------------------------------------------------------------------+
echo   ^|  Hostline One-Time Windows Setup                          v%HL_VERSION%  ^|
echo   ^|  Permanent Desktop Controller, SHA-256 verification, rollback      ^|
echo   +--------------------------------------------------------------------+
echo.
echo   No manual ZIP download or extraction is required.
echo   Working tools, existing configs, DPAPI vault, and logs are preserved.
echo.

:: ============================================================================
:: [1/8] System, Install Path Discovery (Read-Only), Tools, and Existing Check
:: ============================================================================
set "HL_INSTALL_STAGE=discovery"
echo   [1/8] Inspecting Windows, install paths, download tools, and dependencies
echo   ----------------------------------------------------------------------

set "HL_OS_CAPTION=unknown"
set "HL_OS_BUILD=unknown"
set "HL_OS_SUPPORTED=0"
for /f "usebackq tokens=1,2,3 delims=|" %%a in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop; $b = [int]$os.BuildNumber; $c = [string]$os.Caption; $ok = (($c -match 'Windows 10' -and $b -ge 19045) -or ($c -match 'Windows 11' -and $b -ge 22000)); Write-Output ($c + '|' + $b + '|' + [int]$ok) } catch { exit 1 }" 2^>nul`) do (
    set "HL_OS_CAPTION=%%a"
    set "HL_OS_BUILD=%%b"
    set "HL_OS_SUPPORTED=%%c"
)
if not "%HL_OS_SUPPORTED%"=="1" (
    echo     [ERROR] Hostline requires Windows 10 22H2 (build 19045+^) or Windows 11.
    echo             Detected: %HL_OS_CAPTION% (Build %HL_OS_BUILD%^).
    echo             Recovery: Upgrade Windows or confirm PowerShell CIM access.
    call :maybe_pause
    exit /b 1
)

if /i "%PROCESSOR_ARCHITECTURE%"=="AMD64" (
    set "HL_ARCH=x64"
) else if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" (
    set "HL_ARCH=arm64"
) else if /i "%PROCESSOR_ARCHITEW6432%"=="AMD64" (
    set "HL_ARCH=x64"
) else if /i "%PROCESSOR_ARCHITEW6432%"=="ARM64" (
    set "HL_ARCH=arm64"
) else (
    echo     [ERROR] Unsupported architecture: %PROCESSOR_ARCHITECTURE%
    echo             Hostline requires 64-bit Windows (x64 or arm64^).
    call :maybe_pause
    exit /b 1
)

set "HL_ELEV=Standard user (recommended)"
net session >nul 2>&1 && set "HL_ELEV=Administrator (elevated; not required)"

for /f "usebackq tokens=*" %%p in (`powershell.exe -NoProfile -Command "$PSVersionTable.PSVersion.ToString()" 2^>nul`) do set "HL_PS_VER=%%p"
if not "%HL_PS_VER%"=="none" set "HL_PS_STATUS=OK"

where curl.exe >nul 2>&1
if errorlevel 1 goto :skip_curl_ver
set "HL_CURL_STATUS=OK"
for /f "usebackq tokens=1,2" %%a in (`curl.exe --version 2^>nul`) do (
    call :set_first_if_none HL_CURL_VER "%%b"
)
:skip_curl_ver

powershell.exe -NoProfile -Command "if (Get-Command Invoke-WebRequest -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }" >nul 2>&1
if not errorlevel 1 set "HL_IWR_STATUS=OK"

if "%HL_CURL_STATUS%"=="OK" (
    set "HL_DL_METHOD=curl.exe"
) else if "%HL_IWR_STATUS%"=="OK" (
    set "HL_DL_METHOD=Invoke-WebRequest"
) else (
    echo     [ERROR] Neither curl.exe nor PowerShell Invoke-WebRequest is available.
    echo             Hostline cannot download the release archive automatically.
    call :maybe_pause
    exit /b 1
)

echo     System         : %HL_OS_CAPTION% (Build %HL_OS_BUILD%, %HL_ARCH%)
echo     Session mode   : %HL_ELEV%
echo     PowerShell     : %HL_PS_STATUS%            %HL_PS_VER%
echo     curl.exe       : %HL_CURL_STATUS%            %HL_CURL_VER%
echo     Invoke-WebReq  : %HL_IWR_STATUS%            (built-in fallback)
echo     Downloader     : %HL_DL_METHOD%
echo.

call :refresh_tool_paths
call :check_dep "Node.js" "node"   "-v"        "required" "%HL_NODE_MIN%" "HL_NODE_STATUS"   "HL_NODE_VER"
call :check_dep "npm"     "npm"    "-v"        "optional" ""              "HL_NPM_STATUS"    "HL_NPM_VER"
call :check_dep "Bun"     "bun"    "--version" "optional" ""              "HL_BUN_STATUS"    "HL_BUN_VER"
call :check_dep "winget"  "winget" "--version" "optional" ""              "HL_WINGET_STATUS" "HL_WINGET_VER"
call :check_dep "Git"     "git"    "--version" "optional" ""              "HL_GIT_STATUS"    "HL_GIT_VER"
echo.

:: Port ownership check (never kills unrelated processes)
set "HL_PORT_PID="
for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr /R /C:":%HL_PORT% " ^| findstr /I "LISTENING"') do (
    if not defined HL_PORT_PID set "HL_PORT_PID=%%p"
)
if defined HL_PORT_PID call :report_port_owner

:: Read-only candidate discovery across per-user locations (zero writes / zero probes)
call :discover_install_candidates
if errorlevel 1 (
    call :maybe_pause
    exit /b 1
)

if "%HL_DISCOVER_ONLY%"=="1" goto :discover_exit

:: If Hostline is already installed cleanly with a controller, offer maintenance menu instead of duplicating
if /i "%HL_INSTALL_MODE%"=="existing" if "%HL_FORCE_REPAIR%"=="0" (
    if exist "%HL_SOURCE_DIR%\package.json" if exist "%HL_INSTALL_DIR%\hostline-controller.bat" (
        call :existing_install_prompt
        if errorlevel 2 exit /b 0
    )
)

:: ============================================================================
:: [2/8] Node.js Prerequisite (>= 20.0.0)
:: ============================================================================
set "HL_INSTALL_STAGE=nodejs"
echo   [2/8] Checking Node.js requirement (^>= %HL_NODE_MIN%)
echo   ----------------------------------------------------------------------
if "%HL_NODE_STATUS%"=="OK" (
    echo     [OK] Node.js v%HL_NODE_VER% already meets requirement. Leaving untouched.
    goto :node_ready
)

echo     [!] Node.js v%HL_NODE_MIN% or newer is required to run Hostline's MCP
echo         agent, verification scripts, and package.json discovery.
echo         Current status: %HL_NODE_STATUS% (detected: %HL_NODE_VER%^)
echo.
if not "%HL_WINGET_STATUS%"=="OK" (
    echo     [ERROR] winget is not available to install Node.js automatically.
    echo             Recovery: Install Node.js 20+ LTS from https://nodejs.org/
    echo             then reopen a terminal and run %~nx0 again.
    call :maybe_pause
    exit /b 1
)
echo     Proposed command (requires your approval^):
echo       winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
echo.
call :ask_yes_no "  Install Node.js LTS now via winget?" HL_NODE_CONFIRM
if "%HL_NODE_CONFIRM%"=="0" (
    echo     Setup stopped cleanly. No files were downloaded or modified.
    echo     Install Node.js 20+ LTS from https://nodejs.org/ and re-run setup.
    call :maybe_pause
    exit /b 1
)
echo     Installing OpenJS.NodeJS.LTS via winget...
winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
if errorlevel 1 (
    echo     [ERROR] winget failed to install Node.js LTS.
    echo             Recovery: Install Node.js 20+ LTS manually from https://nodejs.org/
    call :maybe_pause
    exit /b 1
)
for /f "usebackq tokens=*" %%p in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $m=[Environment]::GetEnvironmentVariable('Path','Machine'); $u=[Environment]::GetEnvironmentVariable('Path','User'); Write-Output ($m + ';' + $u)" 2^>nul`) do set "PATH=%%p"
call :check_dep "Node.js" "node" "-v" "required" "%HL_NODE_MIN%" "HL_NODE_STATUS" "HL_NODE_VER"
if not "%HL_NODE_STATUS%"=="OK" (
    echo     [ERROR] Node.js ^>= %HL_NODE_MIN% could not be verified in this session.
    echo             Recovery: Close and reopen your terminal, confirm "node -v",
    echo             and run %~nx0 again.
    call :maybe_pause
    exit /b 1
)
echo     [OK] Verified Node.js v%HL_NODE_VER%.

:node_ready
call :check_dep "npm" "npm" "-v" "optional" "" "HL_NPM_STATUS" "HL_NPM_VER"
if not "%HL_NPM_STATUS%"=="OK" (
    echo     [ERROR] npm was not found on PATH alongside Node.js.
    echo             Recovery: Reopen your terminal or reinstall Node.js 20+ LTS.
    call :maybe_pause
    exit /b 1
)
echo.

:: ============================================================================
:: [3/8] Plan Review & Explicit User Permission
:: ============================================================================
set "HL_INSTALL_STAGE=consent"
echo   [3/8] Review planned installation actions
echo   ----------------------------------------------------------------------
echo     Release ref     : %HL_RELEASE_REF% (%HL_REF_KIND%)
echo     Download URL    : %HL_REPO_ZIP_URL%
if defined HL_EXPECTED_SHA256 (
    echo     Expected SHA256 : %HL_EXPECTED_SHA256% (%HL_SHA256_SOURCE%)
) else if defined HL_SIDECAR_SHA_URL (
    echo     Checksum check  : Fetch published sidecar %HL_SIDECAR_SHA_URL%
) else (
    echo     Checksum check  : NONE supplied (will prompt before extracting^)
)
echo     Downloader      : %HL_DL_METHOD% (HTTPS + TLS 1.2)
if "%HL_INSTALL_MODE%"=="existing" (
    echo     Install mode    : EXISTING installation detected (preserve ^& repair/upgrade^)
    echo     Install root    : %HL_INSTALL_DIR% (%HL_INSTALL_LABEL%)
) else (
    echo     Install mode    : FRESH installation (adaptive write-verified selection^)
    echo     Preferred root  : %HL_INSTALL_DIR% (%HL_INSTALL_LABEL%)
    echo     Fallback order  : LocalAppData -^> AppData -^> UserProfile -^> Documents
)
echo     Controller      : %HL_INSTALL_DIR%\hostline-controller.bat
echo     Desktop link    : Hostline.lnk (with official Hostline icon^)
echo     Source target   : %HL_SOURCE_DIR%
echo     Logs folder     : %HL_LOG_DIR%
echo     Backups folder  : %HL_BACKUP_DIR%
echo     Loopback URL    : http://%HL_HOST%:%HL_PORT%
echo.
if "%HL_REF_KIND%"=="branch" (
    echo     [WARN] "%HL_RELEASE_REF%" is an unpinned branch, not a versioned release tag.
    echo            Prefer a pinned release tag (default: %HL_DEFAULT_REF%^).
    echo.
)
if "%HL_EXISTING_SRC%"=="1" (
    echo     Existing source : FOUND  (backed up; auto-restored on ANY post-promotion failure^)
    echo                       Failed new source is preserved in backups\failed-source-TIMESTAMP.
) else (
    echo     Existing source : NONE   (fresh install^)
)
if "%HL_EXISTING_CFG%"=="1" (
    echo     Existing config : FOUND  (preserved untouched at %HL_CONFIG_FILE%^)
) else (
    echo     Existing config : NONE   (starter loopback agent.json will be created^)
)
echo     Dependency mode : Frozen lockfile (bun install --frozen-lockfile or npm ci^)
echo     Credentials     : Sealed in vault.dpapi.json (no silent plaintext duplicate^)
echo     Admin rights    : NOT required.
echo     Remote tunnels  : DISABLED by default.
echo.
call :ask_yes_no "  Proceed with directory verification, download, SHA-256 check, and setup?" HL_PROCEED
if "%HL_PROCEED%"=="0" (
    echo.
    echo   Setup cancelled by user. Zero files or settings were modified.
    call :maybe_pause
    exit /b 0
)
echo.

:: ============================================================================
:: [4/8] Adaptive Workspace Prep, Write Probe, ACL Hardening & Download
:: ============================================================================
set "HL_INSTALL_STAGE=prepare-dirs"
echo   [4/8] Creating and verifying Hostline workspace directories
echo   ----------------------------------------------------------------------
call :prepare_install_workspace
if errorlevel 1 (
    call :maybe_pause
    exit /b 1
)

call :revalidate_install_paths
if errorlevel 1 (
    echo     [ERROR] Selected path failed final safety revalidation before writing.
    call :maybe_pause
    exit /b 1
)

powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value; if (-not $sid) { throw 'Could not resolve current user SID.' }; $out = & icacls $env:HL_INSTALL_DIR /inheritance:r /grant:r ('*' + $sid + ':(OI)(CI)(F)') 2>&1; if ($LASTEXITCODE -ne 0) { throw (($out | Out-String).Trim()) }; exit 0 } catch { Write-Output ($_.Exception.Message); exit 1 }" >nul 2>&1
if errorlevel 1 (
    echo     [WARN] Could not apply restrictive owner-only ACLs automatically.
) else (
    echo     [OK] Applied owner-only ACLs to %HL_INSTALL_DIR%
)

for /f "usebackq tokens=1,2 delims=|" %%t in (`powershell.exe -NoProfile -Command "Write-Output ((Get-Date -Format 'yyyyMMdd-HHmmss') + '|' + [Guid]::NewGuid().ToString('N').Substring(0,8))" 2^>nul`) do (
    set "HL_STAMP=%%t"
    set "HL_RUN_ID=%%u"
)
if not defined HL_STAMP set "HL_STAMP=manual"
if not defined HL_RUN_ID set "HL_RUN_ID=00000000"

set "HL_LOG_FILE=%HL_LOG_DIR%\install-%HL_STAMP%.log"
set "HL_ZIP_FILE=%HL_TMP_DIR%\hostline-%HL_STAMP%-%HL_RUN_ID%.zip"
set "HL_CHECKSUM_FILE=%HL_TMP_DIR%\hostline-%HL_STAMP%-%HL_RUN_ID%.sha256"
set "HL_STAGE_DIR=%HL_TMP_DIR%\stage-%HL_STAMP%-%HL_RUN_ID%"
set "HL_STEP_OUT=%HL_TMP_DIR%\step-%HL_STAMP%-%HL_RUN_ID%.out"
set "HL_BACKUP_SRC_DIR=%HL_BACKUP_DIR%\source-%HL_STAMP%"
set "HL_FAILED_SRC_DIR=%HL_BACKUP_DIR%\failed-source-%HL_STAMP%"
set "HL_LOGGING=1"

call :log "=== Hostline One-Time Setup v%HL_VERSION% ==="
call :log "STATUS: IN_PROGRESS"
call :log "OS: %HL_OS_CAPTION% (Build %HL_OS_BUILD%, %HL_ARCH%)"
call :log "Selected install root: %HL_INSTALL_DIR% (mode=%HL_INSTALL_MODE%, candidate=%HL_INSTALL_LABEL%)"
call :log "Release ref: %HL_RELEASE_REF% (%HL_REF_KIND%)"
call :log "Source URL: %HL_REPO_ZIP_URL%"
call :log "Target source directory: %HL_SOURCE_DIR%"

if "%HL_EXISTING_CFG%"=="0" (
    powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; $cfg = [ordered]@{ schemaVersion = 1; bindHost = $env:HL_HOST; port = [int]$env:HL_PORT; tlsMode = 'loopback-http'; requireOriginMatch = $true; requireCsrfHeader = $true; remoteTunnel = @{ enabled = $false; provider = 'none' }; execution = @{ defaultTimeoutMs = 15000; maxRequestBodyBytes = 1048576; confirmOnWrite = $true; confirmOnDelete = $true; confirmOnExec = $true; confirmOnProcessTerminate = $true; maxOutputBytes = 65536; allowScriptHosts = $false; allowedExecutables = @() }; allowedRoots = @() }; $json = $cfg | ConvertTo-Json -Depth 5; $bytes = ([Text.UTF8Encoding]::new($false)).GetBytes($json + [Environment]::NewLine); $tmp = $env:HL_CONFIG_FILE + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'; $s = [IO.File]::Open($tmp,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None); try { $s.Write($bytes,0,$bytes.Length) } finally { $s.Dispose() }; [IO.File]::Move($tmp,$env:HL_CONFIG_FILE); exit 0 } catch { if ($tmp -and (Test-Path -LiteralPath $tmp)) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }; Write-Error ($_.Exception.GetType().Name + ': ' + $_.Exception.Message); exit 1 }" > "%HL_STEP_OUT%" 2>&1
    if errorlevel 1 (
        call :flush_step_log "HL_DET_TMP"
        call :fail_exit "config" "Failed to create starter agent.json safely"
        exit /b 1
    )
    call :flush_step_log "HL_DET_TMP"
    call :log "Created starter config: %HL_CONFIG_FILE%"
    echo     [OK] Created starter config: %HL_CONFIG_FILE%
) else (
    call :log "Preserved existing config: %HL_CONFIG_FILE%"
    echo     [OK] Preserved existing config: %HL_CONFIG_FILE%
)

:: Download ZIP only AFTER selected directories & write probe succeed
set "HL_INSTALL_STAGE=download"
echo.
echo     Selected installation root : %HL_INSTALL_DIR%
set "HL_DL_OK=0"
if "%HL_CURL_STATUS%"=="OK" call :download_via_curl
if "%HL_DL_OK%"=="0" if "%HL_IWR_STATUS%"=="OK" call :download_via_iwr

if "%HL_DL_OK%"=="0" (
    call :fail_exit "download" "Unable to download Hostline archive for ref %HL_RELEASE_REF%."
    exit /b 1
)

:: Compute SHA-256 of downloaded ZIP BEFORE validation or extraction
set "HL_INSTALL_STAGE=sha256-verify"
echo     Computing SHA-256 checksum...
for /f "usebackq tokens=*" %%h in (`powershell.exe -NoProfile -Command "try { (Get-FileHash -LiteralPath $env:HL_ZIP_FILE -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant() } catch { exit 1 }" 2^>nul`) do set "HL_ACTUAL_SHA256=%%h"
if "%HL_ACTUAL_SHA256%"=="none" (
    call :cleanup_tmp
    call :fail_exit "sha256-verify" "Failed to compute SHA-256 checksum of downloaded archive."
    exit /b 1
)
call :log "Computed SHA-256: %HL_ACTUAL_SHA256%"
echo     Archive SHA-256: %HL_ACTUAL_SHA256%

if not defined HL_EXPECTED_SHA256 if defined HL_SIDECAR_SHA_URL call :fetch_sidecar_sha

if defined HL_EXPECTED_SHA256 (
    call :verify_expected_sha
    if errorlevel 1 exit /b 1
) else (
    call :confirm_unverified_sha
    if errorlevel 1 exit /b 1
)

:: Validate ZIP integrity (non-empty, PK header, ZipFile central directory, Zip-Slip protection)
set "HL_INSTALL_STAGE=zip-validation"
echo     Validating ZIP integrity and archive paths...
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; if (-not (Test-Path -LiteralPath $env:HL_ZIP_FILE)) { throw 'Downloaded ZIP file is missing.' }; $fi = Get-Item -LiteralPath $env:HL_ZIP_FILE -Force; if ($fi.Length -lt 1024) { throw ('Downloaded ZIP is too small (' + $fi.Length + ' bytes).') }; $fs = [IO.File]::OpenRead($env:HL_ZIP_FILE); try { $hdr = New-Object byte[] 4; if ($fs.Read($hdr,0,4) -ne 4 -or $hdr[0] -ne 0x50 -or $hdr[1] -ne 0x4B -or $hdr[2] -ne 0x03 -or $hdr[3] -ne 0x04) { throw 'File does not have a valid ZIP header (PK).' } } finally { $fs.Dispose() }; Add-Type -AssemblyName System.IO.Compression.FileSystem; $zip = [IO.Compression.ZipFile]::OpenRead($env:HL_ZIP_FILE); try { if ($zip.Entries.Count -lt 1) { throw 'ZIP archive is empty.' }; $hasPkg = $false; foreach ($e in $zip.Entries) { $n = $e.FullName; if ($n.Contains([char]0) -or $n.StartsWith('/') -or $n.StartsWith('\') -or $n -match '^[A-Za-z]:' -or ($n -split '[\\/]' -contains '..') -or $n.Contains(':')) { throw ('Unsafe entry path rejected in ZIP: ' + $n) }; if ($n -match '(^|/)package\.json$') { $hasPkg = $true } }; if (-not $hasPkg) { throw 'ZIP archive does not contain package.json.' }; Write-Output ('OK|' + $fi.Length + '|' + $zip.Entries.Count) } finally { $zip.Dispose() }; exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }" > "%HL_STEP_OUT%" 2>&1
if errorlevel 1 (
    call :flush_step_log "HL_DET_TMP"
    call :cleanup_tmp
    call :fail_exit "zip-validation" "Invalid or incomplete ZIP rejected."
    exit /b 1
)
call :flush_step_log "HL_ZIP_INFO"
call :log "ZIP validated: %HL_ZIP_INFO%"
echo     [OK] ZIP validated (%HL_ZIP_INFO%^)
echo.

:: ============================================================================
:: [5/8] Extract, Validate Essential Files, Backup Existing & Promote
:: ============================================================================
set "HL_INSTALL_STAGE=extract"
echo   [5/8] Extracting and validating Hostline source files
echo   ----------------------------------------------------------------------
call :revalidate_install_paths
if errorlevel 1 (
    call :cleanup_tmp
    call :fail_exit "extract" "Install path failed safety revalidation before extraction."
    exit /b 1
)

powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; $null = [System.IO.Directory]::CreateDirectory($env:HL_STAGE_DIR); $item = Get-Item -LiteralPath $env:HL_STAGE_DIR -Force; if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Staging directory is a reparse point.' }; Expand-Archive -LiteralPath $env:HL_ZIP_FILE -DestinationPath $env:HL_STAGE_DIR -Force -ErrorAction Stop; exit 0 } catch { Write-Error ($_.Exception.GetType().Name + ': ' + $_.Exception.Message); exit 1 }" > "%HL_STEP_OUT%" 2>&1
if errorlevel 1 (
    call :flush_step_log "HL_DET_TMP"
    call :cleanup_tmp
    call :fail_exit "extract" "Staging/Expand-Archive failed."
    exit /b 1
)
call :flush_step_log "HL_DET_TMP"

set "HL_EXTRACTED_ROOT="
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; $links = Get-ChildItem -LiteralPath $env:HL_STAGE_DIR -Force -Recurse | Where-Object { ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 }; if ($links) { throw 'Extracted archive contains unsafe reparse points.' }; $root = $env:HL_STAGE_DIR; if (-not (Test-Path -LiteralPath (Join-Path $root 'package.json'))) { $dirs = @(Get-ChildItem -LiteralPath $root -Directory -Force); if ($dirs.Count -eq 1 -and (Test-Path -LiteralPath (Join-Path $dirs[0].FullName 'package.json'))) { $root = $dirs[0].FullName } else { throw 'Could not locate single repository root with package.json.' } }; $reqFiles = @('package.json','agent\hostline-agent.mjs','agent\inventory-engine.mjs','agent\hostline-inventory.ps1','agent\hostline-elevated-scan.ps1','agent\hostline-lifecycle.ps1','tests\mcp-integration.test.mjs','tsconfig.json','vite.config.ts','index.html','public\hostline.ico','public\installers\hostline-controller.bat','public\installers\hostline-uninstall.bat'); foreach ($rf in $reqFiles) { if (-not (Test-Path -LiteralPath (Join-Path $root $rf) -PathType Leaf)) { throw ('Missing required file: ' + $rf) } }; $reqDirs = @('agent','packages\protocol','packages\agent-stub','src','tests','public\installers'); foreach ($rd in $reqDirs) { if (-not (Test-Path -LiteralPath (Join-Path $root $rd) -PathType Container)) { throw ('Missing required directory: ' + $rd) } }; $pkg = Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json; if (-not $pkg.scripts) { throw 'package.json is missing scripts section.' }; Write-Output $root; exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }" > "%HL_STEP_OUT%" 2>&1
if errorlevel 1 (
    call :flush_step_log "HL_DET_TMP"
    call :cleanup_tmp
    call :fail_exit "validate-source" "Extracted project validation failed."
    exit /b 1
)
for /f "usebackq tokens=*" %%r in ("%HL_STEP_OUT%") do if not defined HL_EXTRACTED_ROOT set "HL_EXTRACTED_ROOT=%%r"
call :flush_step_log "HL_DET_TMP"
if not defined HL_EXTRACTED_ROOT (
    call :cleanup_tmp
    call :fail_exit "validate-source" "Could not determine validated source root directory."
    exit /b 1
)
call :log "Essential files and package.json verified in staging: %HL_EXTRACTED_ROOT%"
echo     [OK] Essential files, controller, icon, and package.json verified.

call :revalidate_install_paths
if errorlevel 1 (
    call :cleanup_tmp
    call :fail_exit "promote" "Install path failed safety revalidation before backup/promotion."
    exit /b 1
)

set "HL_DID_BACKUP=0"
if exist "%HL_SOURCE_DIR%" (
    powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; $item = Get-Item -LiteralPath $env:HL_SOURCE_DIR -Force; if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Existing source path is a reparse point.' }; $links = Get-ChildItem -LiteralPath $env:HL_SOURCE_DIR -Force -Recurse | Where-Object { ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 }; if ($links) { throw 'Existing source contains reparse points; refusing automatic move.' }; Move-Item -LiteralPath $env:HL_SOURCE_DIR -Destination $env:HL_BACKUP_SRC_DIR -ErrorAction Stop; exit 0 } catch { Write-Error ($_.Exception.GetType().Name + ': ' + $_.Exception.Message); exit 1 }" > "%HL_STEP_OUT%" 2>&1
    if errorlevel 1 (
        call :flush_step_log "HL_DET_TMP"
        call :cleanup_tmp
        call :fail_exit "backup" "Failed to back up existing source installation."
        exit /b 1
    )
    call :flush_step_log "HL_DET_TMP"
    set "HL_DID_BACKUP=1"
    call :log "Backed up existing source installation to: %HL_BACKUP_SRC_DIR%"
    echo     [OK] Existing source backed up to: %HL_BACKUP_SRC_DIR%
)

powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; Move-Item -LiteralPath $env:HL_EXTRACTED_ROOT -Destination $env:HL_SOURCE_DIR -ErrorAction Stop; exit 0 } catch { Write-Error ($_.Exception.GetType().Name + ': ' + $_.Exception.Message); exit 1 }" > "%HL_STEP_OUT%" 2>&1
if errorlevel 1 (
    call :flush_step_log "HL_DET_TMP"
    call :rollback_after_promote_err
    call :cleanup_tmp
    call :fail_exit "promote" "Failed to move validated source into target directory."
    exit /b 1
)
set "HL_PROMOTED=1"
call :flush_step_log "HL_DET_TMP"

call :cleanup_tmp
call :log "Temporary download and staging artifacts cleaned up."
echo     [OK] Installed source to: %HL_SOURCE_DIR%
echo.

:: ============================================================================
:: [6/8] Reproducible Frozen-Lockfile Dependency Install
:: ============================================================================
set "HL_INSTALL_STAGE=deps-install"
echo   [6/8] Installing locked dependencies (matching CI)
echo   ----------------------------------------------------------------------
echo     Working dir: %HL_SOURCE_DIR%

if exist "%HL_SOURCE_DIR%\bun.lock" (
    call :install_locked_bun
) else if exist "%HL_SOURCE_DIR%\package-lock.json" (
    call :install_locked_npm
) else (
    set "HL_DEPS_CMD=missing lockfile"
    set "HL_RES_DEPS=FAIL"
    set "HL_DET_DEPS=No bun.lock or package-lock.json found"
    call :log "FAIL: Refusing floating npm install; neither bun.lock nor package-lock.json exists."
    echo     [FAIL] No bun.lock or package-lock.json found. Refusing unpinned install.
    call :print_summary_and_exit 1
    exit /b 1
)

call :flush_step_log "HL_DET_DEPS"
if not "%HL_RC%"=="0" (
    set "HL_RES_DEPS=FAIL"
    call :log "FAIL: %HL_DEPS_CMD% exited with code %HL_RC%"
    echo     [FAIL] %HL_DEPS_CMD% (exit %HL_RC%^)
    call :print_summary_and_exit 1
    exit /b 1
)
set "HL_RES_DEPS=PASS"
set "HL_DET_DEPS=exit 0"
call :log "PASS: %HL_DEPS_CMD% completed."
echo     [PASS] %HL_DEPS_CMD% completed.
echo.

:: ============================================================================
:: [7/8] Discover & Run Actual Scripts from package.json
:: ============================================================================
set "HL_INSTALL_STAGE=verify-scripts"
echo   [7/8] Discovering and running repository verification scripts
echo   ----------------------------------------------------------------------

set "HL_PKG_FILE=%HL_SOURCE_DIR%\package.json"
for /f "usebackq tokens=1,2 delims==" %%a in (`node -e "const fs=require('fs'); const p=JSON.parse(fs.readFileSync(process.env.HL_PKG_FILE,'utf8')); const s=(p&&p.scripts&&typeof p.scripts==='object')?p.scripts:{}; const ks=Object.keys(s); const safe=k=>/^[a-zA-Z0-9:._-]+$/.test(k); const f=(ex,pr)=>ex.find(k=>safe(k)&&typeof s[k]==='string'&&s[k].trim())||ks.find(k=>safe(k)&&typeof s[k]==='string'&&s[k].trim()&&pr(k.toLowerCase(),s[k].toLowerCase()))||'MISSING'; console.log('HL_SCR_MCP='+f(['test:mcp'],(k,v)=>k.includes('mcp')&&(k.includes('test')||v.includes('test')))); console.log('HL_SCR_TSC='+f(['typecheck','type-check','check:types','tsc'],(k,v)=>k.includes('typecheck')||k.includes('type-check')||v.includes('tsc --noemit'))); console.log('HL_SCR_BUILD='+f(['build'],k=>k==='build')); console.log('HL_SCR_AGENT='+f(['agent'],(k,v)=>v.includes('hostline-agent.mjs')));" 2^>nul`) do (
    if "%%a"=="HL_SCR_MCP" set "HL_SCR_MCP=%%b"
    if "%%a"=="HL_SCR_TSC" set "HL_SCR_TSC=%%b"
    if "%%a"=="HL_SCR_BUILD" set "HL_SCR_BUILD=%%b"
    if "%%a"=="HL_SCR_AGENT" set "HL_SCR_AGENT=%%b"
)

call :log "Discovered scripts: mcp=%HL_SCR_MCP%, typecheck=%HL_SCR_TSC%, build=%HL_SCR_BUILD%, agent=%HL_SCR_AGENT%"
echo     Discovered in package.json:
echo       MCP tests   : %HL_SCR_MCP%
echo       TypeScript  : %HL_SCR_TSC%
echo       Build       : %HL_SCR_BUILD%
echo       Agent start : %HL_SCR_AGENT%
echo.

call :run_pkg_script "MCP integration tests" "%HL_SCR_MCP%"   "HL_RES_MCP"   "HL_DET_MCP"
call :run_pkg_script "TypeScript checks"     "%HL_SCR_TSC%"   "HL_RES_TSC"   "HL_DET_TSC"
call :run_pkg_script "Production build"      "%HL_SCR_BUILD%" "HL_RES_BUILD" "HL_DET_BUILD"
echo.

set "HL_OVERALL_OK=1"
if "%HL_RES_MCP%"=="FAIL" set "HL_OVERALL_OK=0"
if "%HL_RES_TSC%"=="FAIL" set "HL_OVERALL_OK=0"
if "%HL_RES_BUILD%"=="FAIL" set "HL_OVERALL_OK=0"
if "%HL_RES_MCP%"=="MISSING" set "HL_OVERALL_OK=0"
if "%HL_RES_TSC%"=="MISSING" set "HL_OVERALL_OK=0"
if "%HL_RES_BUILD%"=="MISSING" set "HL_OVERALL_OK=0"

if "%HL_OVERALL_OK%"=="0" (
    call :print_summary_and_exit 1
    exit /b 1
)

:: ============================================================================
:: [8/8] Permanent Controller Registration, Desktop Shortcut & Launch
:: ============================================================================
set "HL_INSTALL_STAGE=register-controller"
echo   [8/8] Registering permanent Desktop Controller and Hostline shortcut
echo   ----------------------------------------------------------------------
call :register_controller_and_shortcut
if errorlevel 1 (
    echo     [WARN] Controller/shortcut registration hit an issue; installation remains usable.
    call :log "WARN: Controller/shortcut registration returned non-zero."
) else (
    echo     [OK] Controller ready : %HL_INSTALL_DIR%\hostline-controller.bat
    echo     [OK] Desktop shortcut : %HL_SHORTCUT_STATUS%
)
echo.

set "HL_INSTALL_STAGE=complete"
if "%HL_SKIP_LAUNCH%"=="1" (
    echo     Launch prompt skipped (--skip-launch^).
    call :print_summary_and_exit 0
    exit /b 0
)

if "%HL_SCR_AGENT%"=="MISSING" (
    echo     [WARN] No agent launch script was discovered in package.json.
    call :print_summary_and_exit 0
    exit /b 0
)

call :ask_yes_no "  All required checks passed. Launch Hostline now via desktop lifecycle?" HL_DO_LAUNCH
if "%HL_DO_LAUNCH%"=="0" (
    echo     Skipped launch. Double-click the Desktop "Hostline" icon or run:
    echo       "%HL_INSTALL_DIR%\hostline-controller.bat" --data-dir "%HL_INSTALL_DIR%" --port %HL_PORT%
    call :print_summary_and_exit 0
    exit /b 0
)

set "HL_PORT_BUSY="
for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr /R /C:":%HL_PORT% " ^| findstr /I "LISTENING"') do (
    if not defined HL_PORT_BUSY set "HL_PORT_BUSY=%%p"
)
if defined HL_PORT_BUSY (
    echo     [WARN] Port %HL_PORT% is already in use by PID %HL_PORT_BUSY%. Refusing to collide.
    call :log "WARN: Launch skipped because port %HL_PORT% is occupied by PID %HL_PORT_BUSY%."
    call :print_summary_and_exit 0
    exit /b 0
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HL_SOURCE_DIR%\agent\hostline-lifecycle.ps1" -Action start -DataDir "%HL_INSTALL_DIR%" -Port %HL_PORT% > "%HL_STEP_OUT%" 2>&1
if errorlevel 1 (
    start "Hostline Local MCP Agent" /D "%HL_SOURCE_DIR%" cmd /k npm run %HL_SCR_AGENT% -- --data-dir "%HL_INSTALL_DIR%" --port %HL_PORT%
)
call :flush_step_log "HL_DET_TMP"
set "HL_LAUNCHED=1"
call :log "Started Hostline agent with --data-dir %HL_INSTALL_DIR% --port %HL_PORT%"
echo     Waiting briefly for loopback health endpoint...
powershell.exe -NoProfile -Command "$url='http://'+$env:HL_HOST+':'+$env:HL_PORT+'/api/v1/health'; for($i=0;$i -lt 10;$i++){ Start-Sleep -Milliseconds 500; try { $r=Invoke-RestMethod -Uri $url -TimeoutSec 2 -ErrorAction Stop; if($r.ok){ Write-Output ('HEALTHY|'+$r.data.version); exit 0 } } catch { } }; Write-Output 'PENDING'; exit 0" > "%HL_STEP_OUT%" 2>&1
set "HL_HEALTH=PENDING"
for /f "usebackq tokens=*" %%h in ("%HL_STEP_OUT%") do set "HL_HEALTH=%%h"
call :flush_step_log "HL_DET_TMP"
echo     Agent status   : %HL_HEALTH% (credentials sealed in %HL_INSTALL_DIR%\vault.dpapi.json)
call :print_summary_and_exit 0
exit /b 0

:: ============================================================================
:: Helper Routines (Delayed-Expansion-Free Safe Flow)
:: ============================================================================
:set_first_if_none
set "SFIN_VAR=%~1"
set "SFIN_VAL=%~2"
for /f "tokens=*" %%z in ('call echo %%%SFIN_VAR%%%') do if "%%z"=="none" set "%SFIN_VAR%=%SFIN_VAL%"
exit /b 0

:report_port_owner
set "HL_PORT_PROC=unknown process"
for /f "tokens=1 delims=," %%n in ('tasklist /FI "PID eq %HL_PORT_PID%" /FO CSV /NH 2^>nul') do set "HL_PORT_PROC=%%~n"
echo     [WARN] TCP port %HL_PORT% is currently in use by %HL_PORT_PROC% (PID %HL_PORT_PID%^).
echo            Hostline will NEVER terminate an existing process.
echo.
exit /b 0

:existing_install_prompt
echo   +--------------------------------------------------------------------+
echo   ^|  Existing Hostline Installation Detected                           ^|
echo   +--------------------------------------------------------------------+
echo     Root : %HL_INSTALL_DIR%
echo.
echo     [1] Open Hostline Desktop Controller (start, stop, scan, update, status^)
echo     [2] Repair / refresh Hostline installation (preserves config ^& vault^)
echo     [3] Cancel setup without changes
echo.
:eip_loop
set "HL_EIP="
set /p "HL_EIP=  Choose an option [1-3]: "
if "%HL_EIP%"=="1" (
    call "%HL_INSTALL_DIR%\hostline-controller.bat" --data-dir "%HL_INSTALL_DIR%" --port %HL_PORT%
    exit /b 2
)
if "%HL_EIP%"=="2" exit /b 0
if "%HL_EIP%"=="3" (
    echo   Setup cancelled. Existing installation left untouched.
    call :maybe_pause
    exit /b 2
)
echo   Please enter 1, 2, or 3.
goto :eip_loop

:download_via_curl
echo     Downloading archive (%HL_RELEASE_REF%^) via curl.exe...
call :log "Downloading ZIP via curl.exe"
curl.exe --fail --show-error --silent --location --proto "=https" --tlsv1.2 --connect-timeout 20 --max-time 300 --retry 2 --retry-delay 2 --user-agent "Hostline-Setup/%HL_VERSION%" -o "%HL_ZIP_FILE%" "%HL_REPO_ZIP_URL%" > "%HL_STEP_OUT%" 2>&1
if not errorlevel 1 (
    set "HL_DL_OK=1"
    call :flush_step_log "HL_DET_TMP"
    exit /b 0
)
call :flush_step_log "HL_DET_TMP"
call :log "WARN: curl.exe download failed; trying Invoke-WebRequest fallback."
if exist "%HL_ZIP_FILE%" del /f /q "%HL_ZIP_FILE%" >nul 2>&1
echo     [WARN] curl.exe failed. Trying PowerShell Invoke-WebRequest...
exit /b 0

:download_via_iwr
echo     Downloading archive (%HL_RELEASE_REF%^) via PowerShell Invoke-WebRequest...
call :log "Downloading ZIP via PowerShell Invoke-WebRequest"
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; if (-not $env:HL_REPO_ZIP_URL.StartsWith('https://')) { throw 'Non-HTTPS download URL rejected.' }; $ProgressPreference='SilentlyContinue'; $r = Invoke-WebRequest -Uri $env:HL_REPO_ZIP_URL -OutFile $env:HL_ZIP_FILE -UseBasicParsing -MaximumRedirection 5 -TimeoutSec 300 -PassThru -ErrorAction Stop; if ($r.StatusCode -and $r.StatusCode -ne 200) { throw ('Unexpected HTTP status: ' + $r.StatusCode) }; exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }" > "%HL_STEP_OUT%" 2>&1
if not errorlevel 1 (
    set "HL_DL_OK=1"
    call :flush_step_log "HL_DET_TMP"
    exit /b 0
)
call :flush_step_log "HL_DET_TMP"
if exist "%HL_ZIP_FILE%" del /f /q "%HL_ZIP_FILE%" >nul 2>&1
call :fail_exit "download" "Download failed for ref %HL_RELEASE_REF%."
exit /b 1

:fetch_sidecar_sha
echo     Fetching published release checksum sidecar...
set "HL_SIDE_OK=0"
if "%HL_CURL_STATUS%"=="OK" (
    curl.exe --fail --silent --location --proto "=https" --tlsv1.2 --connect-timeout 15 --max-time 30 --user-agent "Hostline-Setup/%HL_VERSION%" -o "%HL_CHECKSUM_FILE%" "%HL_SIDECAR_SHA_URL%" >nul 2>&1
    if not errorlevel 1 set "HL_SIDE_OK=1"
)
if "%HL_SIDE_OK%"=="0" if "%HL_IWR_STATUS%"=="OK" (
    powershell.exe -NoProfile -Command "try { $ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; if (-not $env:HL_SIDECAR_SHA_URL.StartsWith('https://')) { exit 1 }; $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -Uri $env:HL_SIDECAR_SHA_URL -OutFile $env:HL_CHECKSUM_FILE -UseBasicParsing -MaximumRedirection 5 -TimeoutSec 30 -ErrorAction Stop; exit 0 } catch { exit 1 }" >nul 2>&1
    if not errorlevel 1 set "HL_SIDE_OK=1"
)
if "%HL_SIDE_OK%"=="1" if exist "%HL_CHECKSUM_FILE%" (
    for /f "usebackq tokens=*" %%s in (`powershell.exe -NoProfile -Command "try { $raw = (Get-Content -LiteralPath $env:HL_CHECKSUM_FILE -Raw -ErrorAction Stop).Trim(); $m = [regex]::Match($raw, '^(?:SHA256\s*\([^)]+\)\s*=\s*)?([0-9a-fA-F]{64})(?:\s|$)', [Text.RegularExpressions.RegexOptions]::IgnoreCase); if ($m.Success) { $m.Groups[1].Value.ToLowerInvariant() } else { exit 1 } } catch { exit 1 }" 2^>nul`) do (
        set "HL_EXPECTED_SHA256=%%s"
        set "HL_SHA256_SOURCE=release-sidecar"
    )
    del /f /q "%HL_CHECKSUM_FILE%" >nul 2>&1
)
exit /b 0

:verify_expected_sha
powershell.exe -NoProfile -Command "if ([string]::Equals($env:HL_ACTUAL_SHA256.Trim(), $env:HL_EXPECTED_SHA256.Trim(), [StringComparison]::OrdinalIgnoreCase)) { exit 0 } else { exit 1 }" >nul 2>&1
if errorlevel 1 (
    call :log "FAIL: SHA-256 mismatch!"
    echo     [ERROR] SHA-256 CHECKSUM MISMATCH! Refusing to extract archive.
    echo             Expected (%HL_SHA256_SOURCE%^): %HL_EXPECTED_SHA256%
    echo             Actual                 : %HL_ACTUAL_SHA256%
    call :cleanup_tmp
    call :fail_exit "sha256-mismatch" "SHA-256 verification failed. Downloaded archive deleted."
    exit /b 1
)
call :log "PASS: SHA-256 verified (%HL_SHA256_SOURCE%): %HL_ACTUAL_SHA256%"
echo     [OK] SHA-256 verified (%HL_SHA256_SOURCE%^).
exit /b 0

:confirm_unverified_sha
echo     [WARN] No pinned or published SHA-256 checksum was available for "%HL_RELEASE_REF%".
echo            Computed SHA-256: %HL_ACTUAL_SHA256%
call :log "WARN: No checksum available for ref %HL_RELEASE_REF%"
if "%HL_ALLOW_UNVERIFIED%"=="1" (
    call :log "WARN: Proceeding with unverified archive because --allow-unverified-branch was passed."
    echo     [WARN] Proceeding because --allow-unverified-branch was explicitly specified.
    exit /b 0
)
echo            To verify explicitly, re-run with: --sha256 ^<published-64-hex^>
call :ask_yes_no "  Continue installing WITHOUT checksum verification?" HL_UNVERIFIED_OK
if "%HL_UNVERIFIED_OK%"=="0" (
    call :cleanup_tmp
    call :fail_exit "sha256-unverified" "Stopped before extraction: archive checksum could not be verified."
    exit /b 1
)
call :log "WARN: User explicitly opted to proceed without checksum verification."
exit /b 0

:rollback_after_promote_err
if "%HL_DID_BACKUP%"=="1" if exist "%HL_BACKUP_SRC_DIR%" if not exist "%HL_SOURCE_DIR%" (
    powershell.exe -NoProfile -Command "try { Move-Item -LiteralPath $env:HL_BACKUP_SRC_DIR -Destination $env:HL_SOURCE_DIR -ErrorAction Stop; exit 0 } catch { exit 1 }" >nul 2>&1
    if not errorlevel 1 (
        set "HL_ROLLED_BACK=1"
        call :log "Rolled back previous source installation from backup after promote failure."
    ) else (
        call :log "ROLLBACK FAILED after promote failure; backup preserved at %HL_BACKUP_SRC_DIR%."
    )
)
exit /b 0

:install_locked_bun
set "HL_DEPS_CMD=bun install --frozen-lockfile"
call :check_dep "Bun" "bun" "--version" "optional" "" "HL_BUN_STATUS" "HL_BUN_VER"
if "%HL_BUN_STATUS%"=="OK" goto :run_bun_frozen
echo     [!] This release locks reproducible dependencies with bun.lock.
echo         Matching CI requires: bun install --frozen-lockfile
if not "%HL_WINGET_STATUS%"=="OK" (
    set "HL_RES_DEPS=FAIL"
    set "HL_DET_DEPS=Bun missing and winget unavailable"
    call :log "FAIL: bun.lock present, Bun missing, winget unavailable."
    call :print_summary_and_exit 1
    exit /b 1
)
echo     Proposed command (requires your approval^):
echo       winget install --id Oven-sh.Bun -e --accept-source-agreements --accept-package-agreements
call :ask_yes_no "  Install Bun now via winget for frozen-lockfile install?" HL_BUN_CONFIRM
if "%HL_BUN_CONFIRM%"=="0" (
    set "HL_RES_DEPS=FAIL"
    set "HL_DET_DEPS=User declined Bun install required by bun.lock"
    call :print_summary_and_exit 1
    exit /b 1
)
winget install --id Oven-sh.Bun -e --accept-source-agreements --accept-package-agreements
if errorlevel 1 (
    set "HL_RES_DEPS=FAIL"
    set "HL_DET_DEPS=winget failed to install Oven-sh.Bun"
    call :print_summary_and_exit 1
    exit /b 1
)
for /f "usebackq tokens=*" %%p in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $m=[Environment]::GetEnvironmentVariable('Path','Machine'); $u=[Environment]::GetEnvironmentVariable('Path','User'); Write-Output ($m + ';' + $u + ';' + (Join-Path $env:USERPROFILE '.bun\bin'))" 2^>nul`) do set "PATH=%%p"
call :check_dep "Bun" "bun" "--version" "optional" "" "HL_BUN_STATUS" "HL_BUN_VER"
if not "%HL_BUN_STATUS%"=="OK" (
    set "HL_RES_DEPS=FAIL"
    set "HL_DET_DEPS=Bun could not be verified after winget install"
    call :print_summary_and_exit 1
    exit /b 1
)
:run_bun_frozen
echo     Running: bun install --frozen-lockfile...
call :log "Running bun install --frozen-lockfile in %HL_SOURCE_DIR%"
pushd "%HL_SOURCE_DIR%"
if errorlevel 1 (
    set "HL_RES_DEPS=FAIL"
    set "HL_DET_DEPS=Failed to enter source directory"
    call :print_summary_and_exit 1
    exit /b 1
)
call bun install --frozen-lockfile > "%HL_STEP_OUT%" 2>&1
set "HL_RC=%errorlevel%"
popd
exit /b 0

:install_locked_npm
set "HL_DEPS_CMD=npm ci"
echo     Running: npm ci...
call :log "Running npm ci in %HL_SOURCE_DIR%"
pushd "%HL_SOURCE_DIR%"
if errorlevel 1 (
    set "HL_RES_DEPS=FAIL"
    set "HL_DET_DEPS=Failed to enter source directory"
    call :print_summary_and_exit 1
    exit /b 1
)
call npm ci > "%HL_STEP_OUT%" 2>&1
set "HL_RC=%errorlevel%"
popd
exit /b 0

:register_controller_and_shortcut
set "HL_SHORTCUT_STATUS=Not created"
for /f "usebackq tokens=*" %%s in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; $root=[IO.Path]::GetFullPath($env:HL_INSTALL_DIR).TrimEnd('\'); $src=[IO.Path]::GetFullPath($env:HL_SOURCE_DIR).TrimEnd('\'); foreach($pair in @(@('public\installers\hostline-controller.bat','hostline-controller.bat'),@('public\installers\hostline-uninstall.bat','hostline-uninstall.bat'))){ $sp=Join-Path $src $pair[0]; $dp=Join-Path $root $pair[1]; if(Test-Path -LiteralPath $sp){ Copy-Item -LiteralPath $sp -Destination $dp -Force -ErrorAction Stop } }; $icoSrc=Join-Path $src 'public\hostline.ico'; $icoDst=Join-Path $root 'hostline.ico'; $iconLoc=$env:SystemRoot + '\System32\shell32.dll,21'; if(Test-Path -LiteralPath $icoSrc){ $b=[IO.File]::ReadAllBytes($icoSrc); if($b.Length -ge 22 -and $b[0] -eq 0 -and $b[1] -eq 0 -and $b[2] -eq 1 -and $b[3] -eq 0){ Copy-Item -LiteralPath $icoSrc -Destination $icoDst -Force -ErrorAction Stop; $iconLoc=$icoDst + ',0' } }; $ctrlPath=Join-Path $root 'hostline-controller.bat'; $desktop=[Environment]::GetFolderPath('Desktop'); $lnkPath=Join-Path $desktop 'Hostline.lnk'; $q=[char]34; $ws=New-Object -ComObject WScript.Shell; $sc=$ws.CreateShortcut($lnkPath); $sc.TargetPath=$ctrlPath; $sc.WorkingDirectory=$root; $sc.Arguments='--data-dir ' + $q + $root + $q + ' --port ' + $env:HL_PORT; $sc.IconLocation=$iconLoc; $sc.Description='Hostline Desktop Controller'; $sc.Save(); $ver='0.5.0'; try { $ver=(Get-Content -LiteralPath (Join-Path $src 'package.json') -Raw | ConvertFrom-Json).version } catch {}; $st=[ordered]@{ schemaVersion=1; version=$ver; installRoot=$root; sourceDir=$src; configFile=$env:HL_CONFIG_FILE; vaultFile=(Join-Path $root 'vault.dpapi.json'); controllerPath=$ctrlPath; shortcutPath=$lnkPath; port=[int]$env:HL_PORT; updatedAt=(Get-Date -Format 'o') }; $tmp=Join-Path $root ('install-state.' + [Guid]::NewGuid().ToString('N') + '.tmp'); [IO.File]::WriteAllText($tmp,($st | ConvertTo-Json -Depth 4),[Text.UTF8Encoding]::new($false)); Move-Item -LiteralPath $tmp -Destination (Join-Path $root 'install-state.json') -Force -ErrorAction Stop; Write-Output ($lnkPath + ' (icon: ' + $iconLoc + ')'); exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }" 2^>nul`) do set "HL_SHORTCUT_STATUS=%%s"
if errorlevel 1 exit /b 1
exit /b 0

:: ============================================================================
:: Adaptive Path Discovery (Read-Only) & Workspace Preparation Subroutines
:: ============================================================================
:set_install_paths
set "HL_INSTALL_DIR=%~1"
set "HL_SOURCE_DIR=%~1\source"
set "HL_CONFIG_DIR=%~1\config"
set "HL_CONFIG_FILE=%~1\config\agent.json"
set "HL_LOG_DIR=%~1\logs"
set "HL_BACKUP_DIR=%~1\backups"
set "HL_TMP_DIR=%~1\tmp"
exit /b 0

:discover_install_candidates
set "HL_DISC_STATUS="
set "HL_DISC_PARAM1="
set "HL_DISC_PARAM2="
set "HL_DISC_PARAM3="
set "HL_AMBIG_COUNT=0"
echo   Install location discovery (read-only):
for /f "usebackq tokens=1,2,3,4,5 delims=|" %%a in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $ErrorActionPreference='Stop'; function N([string]$p){ if([string]::IsNullOrWhiteSpace($p)){ return $null }; try { return [IO.Path]::GetFullPath($p).TrimEnd('\') } catch { return $null } }; function Clean([string]$s){ return ((($s -replace '[\r\n]+',' ') -replace '\|','/') -replace '\x22','\x27').Trim() }; function HasRP([string]$p){ if(-not $p -or -not (Test-Path -LiteralPath $p)){ return $false }; $it=Get-Item -LiteralPath $p -Force -ErrorAction Stop; return (($it.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) }; function TreeRP([string]$baseDir,[string]$cand){ $cur=N $baseDir; $root=N ([IO.Path]::GetPathRoot($cur)); while($cur -and -not [string]::Equals($cur,$root,[StringComparison]::OrdinalIgnoreCase)){ if(HasRP $cur){ return $cur }; $cur=N (Split-Path -Parent $cur) }; foreach($sub in @($cand,(Join-Path $cand 'source'),(Join-Path $cand 'config'),(Join-Path $cand 'logs'),(Join-Path $cand 'backups'),(Join-Path $cand 'tmp'),(Join-Path $cand 'config\agent.json'),(Join-Path $cand 'config\vault.dpapi.json'),(Join-Path $cand 'vault.dpapi.json'),(Join-Path $cand 'state.json'),(Join-Path $cand 'audit.jsonl'))){ if(HasRP $sub){ return $sub } }; return $null }; $blocked=@(); foreach($b in @($env:TEMP,$env:TMP,$env:ProgramFiles,${env:ProgramFiles(x86)},$env:ProgramData,$env:SystemRoot)){ $nb=N $b; if($nb){ $blocked+=$nb } }; function IsBlocked([string]$p){ foreach($b in $blocked){ if([string]::Equals($p,$b,[StringComparison]::OrdinalIgnoreCase) -or $p.StartsWith(($b+'\'),[StringComparison]::OrdinalIgnoreCase)){ return $true } }; return $false }; $docsRaw=if($env:HL_DOCUMENTS_DIR){$env:HL_DOCUMENTS_DIR}else{[Environment]::GetFolderPath('MyDocuments')}; $rawCands=@(@('LocalAppData',$env:LOCALAPPDATA),@('AppData',$env:APPDATA),@('UserProfile',$env:USERPROFILE),@('Documents',$docsRaw)); $seen=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase); $existing=@(); $preferred=$null; $markers=@('source','install-state.json','config\agent.json','config\vault.dpapi.json','vault.dpapi.json','state.json','audit.jsonl','logs','backups'); foreach($rc in $rawCands){ $lbl=$rc[0]; $base=N $rc[1]; if(-not $base){ Write-Output ('CAND|'+$lbl+'|UNAVAILABLE|-|Environment path not defined'); continue }; $cand=Join-Path $base 'Hostline'; if(-not $seen.Add($cand)){ Write-Output ('CAND|'+$lbl+'|DUPLICATE|'+$cand+'|Same resolved path as higher-priority candidate'); continue }; if(IsBlocked $cand){ Write-Output ('CAND|'+$lbl+'|REJECTED|'+$cand+'|Protected or temporary system location disallowed'); continue }; $rp=TreeRP $base $cand; if($rp){ Write-Output ('CAND|'+$lbl+'|REPARSE_REJECTED|'+$cand+'|Reparse point or junction detected at '+(Clean $rp)); continue }; $found=@(); foreach($m in $markers){ if(Test-Path -LiteralPath (Join-Path $cand $m)){ $found+=$m } }; if($found.Count -gt 0){ $mCsv=($found -join ', '); $existing+=@([pscustomobject]@{Label=$lbl;Path=$cand;Markers=$mCsv}); Write-Output ('CAND|'+$lbl+'|EXISTING|'+$cand+'|Found '+$mCsv); continue }; if(Test-Path -LiteralPath $cand -PathType Leaf){ Write-Output ('CAND|'+$lbl+'|BLOCKED|'+$cand+'|Path exists as a file, not a directory'); continue }; if(-not (Test-Path -LiteralPath $base -PathType Container)){ Write-Output ('CAND|'+$lbl+'|PARENT_MISSING|'+$cand+'|Parent directory does not exist: '+$base); continue }; if(-not $preferred){ $preferred=[pscustomobject]@{Label=$lbl;Path=$cand} }; Write-Output ('CAND|'+$lbl+'|ELIGIBLE|'+$cand+'|Parent exists; not yet probed (read-only)') }; if($existing.Count -gt 1){ foreach($ex in $existing){ Write-Output ('AMBIG|'+$ex.Label+'|'+$ex.Path+'|'+$ex.Markers+'|') }; Write-Output 'RESULT|AMBIGUOUS|MULTIPLE|Multiple existing Hostline installations detected|' } elseif($existing.Count -eq 1){ Write-Output ('RESULT|EXISTING|'+$existing[0].Label+'|'+$existing[0].Path+'|'+$existing[0].Markers) } elseif($preferred){ Write-Output ('RESULT|FRESH|'+$preferred.Label+'|'+$preferred.Path+'|preferred') } else { Write-Output 'RESULT|NONE|NONE|No eligible per-user location found|' }" 2^>nul`) do (
    if "%%a"=="CAND" (
        echo     - %%b : %%c ^(%%d^) - %%e
    ) else if "%%a"=="AMBIG" (
        set /a "HL_AMBIG_COUNT+=1"
        echo     [!] Ambiguous install (%%b^): %%c [%%d]
    ) else if "%%a"=="RESULT" (
        set "HL_DISC_STATUS=%%b"
        set "HL_DISC_PARAM1=%%c"
        set "HL_DISC_PARAM2=%%d"
        set "HL_DISC_PARAM3=%%e"
    )
)
echo.
if not defined HL_DISC_STATUS (
    echo     [ERROR] Failed to inspect candidate installation paths via PowerShell.
    exit /b 1
)
if "%HL_DISC_STATUS%"=="AMBIGUOUS" (
    echo     [ERROR] Multiple existing Hostline installations containing data were found.
    echo             Hostline refuses to overwrite, merge, or create another copy.
    echo             Recovery: Archive or remove the extra installation(s^) so only one
    echo             remains, preserving your config, DPAPI vault, logs, and backups.
    exit /b 1
)
if "%HL_DISC_STATUS%"=="NONE" (
    echo     [ERROR] No safe per-user installation root is available across LocalAppData,
    echo             AppData, UserProfile, or Documents (all unavailable or reparse points^).
    echo             Recovery: Ensure at least one standard user folder exists cleanly.
    exit /b 1
)
if "%HL_DISC_STATUS%"=="EXISTING" (
    set "HL_INSTALL_MODE=existing"
    set "HL_INSTALL_LABEL=%HL_DISC_PARAM1%"
    call :set_install_paths "%HL_DISC_PARAM2%"
    call :mark_existing_flags
    echo     [OK] Reusing existing installation: %HL_DISC_PARAM2%
    echo          Detected data: %HL_DISC_PARAM3%
    echo.
    exit /b 0
)
set "HL_INSTALL_MODE=fresh"
set "HL_INSTALL_LABEL=%HL_DISC_PARAM1%"
call :set_install_paths "%HL_DISC_PARAM2%"
echo     [OK] Preferred fresh root (unverified until install^): %HL_DISC_PARAM2%
echo.
exit /b 0

:mark_existing_flags
if exist "%HL_SOURCE_DIR%" ( set "HL_EXISTING_SRC=1" ) else ( set "HL_EXISTING_SRC=0" )
if exist "%HL_CONFIG_FILE%" ( set "HL_EXISTING_CFG=1" ) else ( set "HL_EXISTING_CFG=0" )
exit /b 0

:prepare_install_workspace
set "HL_SEL_STATUS="
set "HL_SEL_LABEL="
set "HL_SEL_PATH="
set "HL_CAND_DIAG="
for /f "usebackq tokens=1,2,3,4,5 delims=|" %%a in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $ErrorActionPreference='Stop'; function N([string]$p){ if([string]::IsNullOrWhiteSpace($p)){ return $null }; try { return [IO.Path]::GetFullPath($p).TrimEnd('\') } catch { return $null } }; function Clean([string]$s){ return ((($s -replace '[\r\n]+',' ') -replace '\|','/') -replace '\x22','\x27').Trim() }; function HasRP([string]$p){ if(-not $p -or -not (Test-Path -LiteralPath $p)){ return $false }; $it=Get-Item -LiteralPath $p -Force -ErrorAction Stop; return (($it.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) }; function TreeRP([string]$baseDir,[string]$cand){ $cur=N $baseDir; $root=N ([IO.Path]::GetPathRoot($cur)); while($cur -and -not [string]::Equals($cur,$root,[StringComparison]::OrdinalIgnoreCase)){ if(HasRP $cur){ return $cur }; $cur=N (Split-Path -Parent $cur) }; foreach($sub in @($cand,(Join-Path $cand 'source'),(Join-Path $cand 'config'),(Join-Path $cand 'logs'),(Join-Path $cand 'backups'),(Join-Path $cand 'tmp'),(Join-Path $cand 'config\agent.json'),(Join-Path $cand 'config\vault.dpapi.json'),(Join-Path $cand 'vault.dpapi.json'),(Join-Path $cand 'state.json'),(Join-Path $cand 'audit.jsonl'))){ if(HasRP $sub){ return $sub } }; return $null }; $blocked=@(); foreach($b in @($env:TEMP,$env:TMP,$env:ProgramFiles,${env:ProgramFiles(x86)},$env:ProgramData,$env:SystemRoot)){ $nb=N $b; if($nb){ $blocked+=$nb } }; function IsBlocked([string]$p){ foreach($b in $blocked){ if([string]::Equals($p,$b,[StringComparison]::OrdinalIgnoreCase) -or $p.StartsWith(($b+'\'),[StringComparison]::OrdinalIgnoreCase)){ return $true } }; return $false }; function TryPrep([string]$lbl,[string]$baseDir,[string]$cand){ $created=New-Object System.Collections.Generic.List[string]; try { if(-not $baseDir){ throw [ArgumentException]::new('Environment location is not defined.') }; if(IsBlocked $cand){ throw [UnauthorizedAccessException]::new('Protected or temporary system location is disallowed.') }; $rp=TreeRP $baseDir $cand; if($rp){ throw [IO.IOException]::new('Unsafe reparse point or junction detected: '+$rp) }; if(-not (Test-Path -LiteralPath $baseDir -PathType Container)){ throw [IO.DirectoryNotFoundException]::new('Unavailable parent directory: '+$baseDir) }; if(Test-Path -LiteralPath $cand -PathType Leaf){ throw [IO.IOException]::new('Target path already exists as a file: '+$cand) }; $reqs=@($cand,(Join-Path $cand 'config'),(Join-Path $cand 'logs'),(Join-Path $cand 'backups'),(Join-Path $cand 'tmp')); foreach($d in $reqs){ $ex=Test-Path -LiteralPath $d -PathType Container; $null=[System.IO.Directory]::CreateDirectory($d); if(-not (Test-Path -LiteralPath $d -PathType Container)){ throw [IO.IOException]::new('Directory verification failed: '+$d) }; if(HasRP $d){ throw [IO.IOException]::new('Directory is a reparse point: '+$d) }; if(-not $ex){ $created.Add($d) } }; foreach($pd in @($cand,(Join-Path $cand 'tmp'))){ $pf=Join-Path $pd ('.hostline-write-probe-'+[Guid]::NewGuid().ToString('N')+'.tmp'); $b=[Text.UTF8Encoding]::new($false).GetBytes('hostline-probe'); $fs=[IO.File]::Open($pf,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None); try { $fs.Write($b,0,$b.Length); $fs.Flush() } finally { $fs.Dispose() }; if(-not (Test-Path -LiteralPath $pf -PathType Leaf)){ throw [IO.IOException]::new('Write probe did not persist: '+$pf) }; [IO.File]::Delete($pf) }; return @{ok=$true;msg='Created, verified, and write-probed'} } catch { for($i=$created.Count-1; $i -ge 0; $i--){ $cd=$created[$i]; try { if((Test-Path -LiteralPath $cd -PathType Container) -and @(Get-ChildItem -LiteralPath $cd -Force -ErrorAction SilentlyContinue).Count -eq 0){ Remove-Item -LiteralPath $cd -Force -ErrorAction SilentlyContinue } } catch {} }; return @{ok=$false;msg=Clean($_.Exception.GetType().Name+': '+$_.Exception.Message)} } }; $docsRaw=if($env:HL_DOCUMENTS_DIR){$env:HL_DOCUMENTS_DIR}else{[Environment]::GetFolderPath('MyDocuments')}; $rawCands=@(@('LocalAppData',$env:LOCALAPPDATA),@('AppData',$env:APPDATA),@('UserProfile',$env:USERPROFILE),@('Documents',$docsRaw)); $seen=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase); $markers=@('source','install-state.json','config\agent.json','config\vault.dpapi.json','vault.dpapi.json','state.json','audit.jsonl','logs','backups'); $existing=@(); $cands=@(); foreach($rc in $rawCands){ $lbl=$rc[0]; $base=N $rc[1]; if(-not $base){ $cands+=@([pscustomobject]@{Label=$lbl;Base=$null;Path='-'}); continue }; $cand=Join-Path $base 'Hostline'; if(-not $seen.Add($cand)){ continue }; $cands+=@([pscustomobject]@{Label=$lbl;Base=$base;Path=$cand}); if(-not (TreeRP $base $cand) -and -not (IsBlocked $cand)){ foreach($m in $markers){ if(Test-Path -LiteralPath (Join-Path $cand $m)){ $existing+=@([pscustomobject]@{Label=$lbl;Base=$base;Path=$cand}); break } } } }; if($existing.Count -gt 1){ Write-Output 'SELECTED|FAIL|AMBIGUOUS|Multiple existing installations detected during preparation'; exit 1 }; if($existing.Count -eq 1){ $ex=$existing[0]; $r=TryPrep $ex.Label $ex.Base $ex.Path; if($r.ok){ Write-Output ('ATTEMPT|'+$ex.Label+'|'+$ex.Path+'|OK|'+$r.msg); Write-Output ('SELECTED|OK|'+$ex.Label+'|'+$ex.Path+'|existing') } else { Write-Output ('ATTEMPT|'+$ex.Label+'|'+$ex.Path+'|FAIL|'+$r.msg); Write-Output ('SELECTED|FAIL|'+$ex.Label+'|'+$ex.Path+'|'+$r.msg) }; exit 0 }; foreach($c in $cands){ $r=TryPrep $c.Label $c.Base $c.Path; if($r.ok){ Write-Output ('ATTEMPT|'+$c.Label+'|'+$c.Path+'|OK|'+$r.msg); Write-Output ('SELECTED|OK|'+$c.Label+'|'+$c.Path+'|fresh'); exit 0 } else { Write-Output ('ATTEMPT|'+$c.Label+'|'+$c.Path+'|FAIL|'+$r.msg) } }; Write-Output 'SELECTED|FAIL|ALL|-|All per-user candidate directories failed verification'" 2^>nul`) do (
    if "%%a"=="ATTEMPT" (
        call :log_cand_attempt "%%b" "%%c" "%%d" "%%e"
    ) else if "%%a"=="SELECTED" (
        set "HL_SEL_STATUS=%%b"
        set "HL_SEL_LABEL=%%c"
        set "HL_SEL_PATH=%%d"
        set "HL_LAST_CREATE_ERR=%%e"
    )
)

if not "%HL_SEL_STATUS%"=="OK" (
    echo.
    echo     [ERROR] Failed to prepare a verified, writable Hostline directory.
    if defined HL_LAST_CREATE_ERR echo             Last error: %HL_LAST_CREATE_ERR%
    echo             Recovery steps:
    echo               1. Check Windows Defender Controlled Folder Access or antivirus rules.
    echo               2. Verify NTFS write permissions on your user profile / AppData folders.
    echo               3. Remove any conflicting files or junctions named "Hostline".
    echo               4. Re-run %~nx0 after resolving directory access.
    exit /b 1
)

set "HL_INSTALL_LABEL=%HL_SEL_LABEL%"
if "%HL_LAST_CREATE_ERR%"=="existing" (
    set "HL_INSTALL_MODE=existing"
) else (
    set "HL_INSTALL_MODE=fresh"
)
call :set_install_paths "%HL_SEL_PATH%"
call :mark_existing_flags
echo     [OK] Active installation root: %HL_SEL_PATH%
exit /b 0

:log_cand_attempt
if "%~3"=="OK" (
    echo     [OK]   %~1 (%~2^) - %~4
) else (
    echo     [WARN] %~1 (%~2^) failed: %~4
)
exit /b 0

:revalidate_install_paths
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $ErrorActionPreference='Stop'; function N([string]$p){ if([string]::IsNullOrWhiteSpace($p)){ return $null }; return [IO.Path]::GetFullPath($p).TrimEnd('\') }; function HasRP([string]$p){ if(-not $p -or -not (Test-Path -LiteralPath $p)){ return $false }; return (((Get-Item -LiteralPath $p -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) }; $root=N $env:HL_INSTALL_DIR; if(-not $root){ exit 10 }; foreach($b in @($env:TEMP,$env:TMP,$env:ProgramFiles,${env:ProgramFiles(x86)},$env:ProgramData,$env:SystemRoot)){ $nb=N $b; if($nb -and ([string]::Equals($root,$nb,[StringComparison]::OrdinalIgnoreCase) -or $root.StartsWith(($nb+'\'),[StringComparison]::OrdinalIgnoreCase))){ exit 11 } }; $docsRaw=if($env:HL_DOCUMENTS_DIR){$env:HL_DOCUMENTS_DIR}else{[Environment]::GetFolderPath('MyDocuments')}; $allowed=@($env:LOCALAPPDATA,$env:APPDATA,$env:USERPROFILE,$docsRaw) | ForEach-Object { N $_ } | Where-Object { $_ } | ForEach-Object { Join-Path $_ 'Hostline' }; if(-not ($allowed | Where-Object { [string]::Equals($_,$root,[StringComparison]::OrdinalIgnoreCase) })){ exit 12 }; if(-not (Test-Path -LiteralPath $root -PathType Container)){ exit 13 }; $baseDir=Split-Path -Parent $root; $drv=N ([IO.Path]::GetPathRoot($baseDir)); $cur=N $baseDir; while($cur -and -not [string]::Equals($cur,$drv,[StringComparison]::OrdinalIgnoreCase)){ if(HasRP $cur){ exit 14 }; $cur=N (Split-Path -Parent $cur) }; $pairs=@(@($env:HL_SOURCE_DIR,(Join-Path $root 'source')),@($env:HL_CONFIG_DIR,(Join-Path $root 'config')),@($env:HL_CONFIG_FILE,(Join-Path $root 'config\agent.json')),@($env:HL_LOG_DIR,(Join-Path $root 'logs')),@($env:HL_BACKUP_DIR,(Join-Path $root 'backups')),@($env:HL_TMP_DIR,(Join-Path $root 'tmp'))); foreach($pr in $pairs){ if(-not [string]::Equals((N $pr[0]),$pr[1],[StringComparison]::OrdinalIgnoreCase)){ exit 15 }; if(HasRP $pr[1]){ exit 16 } }; foreach($s in @($root,(Join-Path $root 'vault.dpapi.json'),(Join-Path $root 'config\vault.dpapi.json'))){ if(HasRP $s){ exit 17 } }; exit 0" >nul 2>&1
if errorlevel 1 exit /b 1
exit /b 0

:: ============================================================================
:: Rollback & Summary Reporting
:: ============================================================================
:rollback_source
if "%HL_DID_BACKUP%"=="0" (
    call :log "Post-promotion failure on fresh install; failed source preserved for diagnosis at: %HL_SOURCE_DIR%"
    echo     [DIAG] Fresh install failed; no previous version existed to restore.
    echo            Failed source preserved at: %HL_SOURCE_DIR%
    exit /b 0
)
echo.
echo     [ROLLBACK] Post-promotion step failed (%HL_INSTALL_STAGE%^). Restoring previous source...
call :log "ROLLBACK: Starting post-promotion rollback (stage=%HL_INSTALL_STAGE%)"
call :revalidate_install_paths
if errorlevel 1 (
    call :log "ROLLBACK ABORTED: Install path failed safety revalidation."
    echo     [ERROR] Rollback aborted because install paths failed revalidation.
    exit /b 1
)
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; if (-not (Test-Path -LiteralPath $env:HL_BACKUP_SRC_DIR)) { throw 'Backup source directory is missing.' }; $bItem = Get-Item -LiteralPath $env:HL_BACKUP_SRC_DIR -Force; if (($bItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Backup source path is a reparse point.' }; if (Test-Path -LiteralPath $env:HL_SOURCE_DIR) { $sItem = Get-Item -LiteralPath $env:HL_SOURCE_DIR -Force; if (($sItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Active source path is a reparse point.' }; Move-Item -LiteralPath $env:HL_SOURCE_DIR -Destination $env:HL_FAILED_SRC_DIR -ErrorAction Stop }; Move-Item -LiteralPath $env:HL_BACKUP_SRC_DIR -Destination $env:HL_SOURCE_DIR -ErrorAction Stop; exit 0 } catch { Write-Error ($_.Exception.GetType().Name + ': ' + $_.Exception.Message); exit 1 }" > "%HL_STEP_OUT%" 2>&1
if errorlevel 1 (
    call :flush_step_log "HL_RB_ERR"
    call :log "ROLLBACK FAILED"
    echo     [ERROR] Automatic rollback failed.
    echo             Previous backup : %HL_BACKUP_SRC_DIR%
    echo             Active source   : %HL_SOURCE_DIR%
    echo             Failed preserve : %HL_FAILED_SRC_DIR%
    exit /b 1
)
call :flush_step_log "HL_DET_TMP"
set "HL_ROLLED_BACK=1"
call :log "ROLLBACK COMPLETE: Restored %HL_SOURCE_DIR% from backup. Failed build preserved at %HL_FAILED_SRC_DIR%."
echo     [OK] Previous source restored : %HL_SOURCE_DIR%
echo     [OK] Failed build preserved   : %HL_FAILED_SRC_DIR%
exit /b 0

:print_summary_and_exit
set "S_CODE=%~1"
if not "%S_CODE%"=="0" if "%HL_PROMOTED%"=="1" call :rollback_source
echo.
echo   +--------------------------------------------------------------------+
if "%S_CODE%"=="0" (
    echo   ^|  Hostline Setup Complete - ALL REQUIRED CHECKS PASSED              ^|
    call :log "STATUS: SUCCESS"
) else (
    echo   ^|  Hostline Setup INCOMPLETE / FAILED (stage: %HL_INSTALL_STAGE%^)
    call :log "STATUS: FAILED (stage=%HL_INSTALL_STAGE%, rolledBack=%HL_ROLLED_BACK%)"
)
echo   +--------------------------------------------------------------------+
echo.
echo   Verification Results:
echo     Check                     Script          Result    Detail
echo     --------------------------------------------------------------------
call :print_row "Dependencies"            "%HL_DEPS_CMD%" "%HL_RES_DEPS%"  "%HL_DET_DEPS%"
call :print_row "MCP integration tests"   "%HL_SCR_MCP%"  "%HL_RES_MCP%"   "%HL_DET_MCP%"
call :print_row "TypeScript checks"       "%HL_SCR_TSC%"  "%HL_RES_TSC%"   "%HL_DET_TSC%"
call :print_row "Production build"        "%HL_SCR_BUILD%" "%HL_RES_BUILD%" "%HL_DET_BUILD%"
echo.
echo   Paths:
echo     Release ref      : %HL_RELEASE_REF% (%HL_REF_KIND%)
echo     Archive SHA-256  : %HL_ACTUAL_SHA256% (%HL_SHA256_SOURCE%)
echo     Install root     : %HL_INSTALL_DIR% (%HL_INSTALL_LABEL%)
echo     Controller       : %HL_INSTALL_DIR%\hostline-controller.bat
echo     Desktop shortcut : %HL_SHORTCUT_STATUS%
echo     Source directory : %HL_SOURCE_DIR%
echo     Config file      : %HL_CONFIG_FILE%
if "%HL_ROLLED_BACK%"=="1" (
    echo     Rollback status  : RESTORED previous source
    echo     Failed build dir : %HL_FAILED_SRC_DIR%
) else if "%HL_DID_BACKUP%"=="1" (
    echo     Previous backup  : %HL_BACKUP_SRC_DIR%
)
echo     Install log      : %HL_LOG_FILE%
echo.
if "%S_CODE%"=="0" (
    echo   Next steps:
    echo     - Desktop Icon: Launch "Hostline" from your Desktop anytime.
    if "%HL_LAUNCHED%"=="0" echo     - Start agent : pushd "%HL_SOURCE_DIR%" ^&^& npm run %HL_SCR_AGENT% -- --data-dir "%HL_INSTALL_DIR%" --port %HL_PORT%
    echo     - Lifecycle   : powershell -ExecutionPolicy Bypass -File "%HL_SOURCE_DIR%\agent\hostline-lifecycle.ps1" -Action status -DataDir "%HL_INSTALL_DIR%"
    echo     - Reveal keys : node "%HL_SOURCE_DIR%\agent\hostline-agent.mjs" --data-dir "%HL_INSTALL_DIR%" --reveal-vault
    echo     - Live UI     : https://hostline.vercel.app/live (tokens stay sealed in %HL_INSTALL_DIR%\vault.dpapi.json^)
    echo     - Web AI Setup: https://hostline.vercel.app/web-ai (ChatGPT Web, Claude Web, Gemini, IDE guides^)
    echo     - Uninstall   : run "%HL_INSTALL_DIR%\hostline-uninstall.bat" (never removes Node.js or user projects^)
) else (
    echo   Troubleshooting:
    echo     - Inspect the redacted log above: %HL_LOG_FILE%
    echo     - Checksum errors: verify the published SHA-256 for %HL_RELEASE_REF% or pass --sha256 ^<64-hex^>.
    echo     - Network/proxy errors: verify HTTPS access to github.com, bun.sh, and registry.npmjs.org.
    echo     - PowerShell errors: confirm Windows PowerShell 5.1+ is enabled.
    echo     - Port conflicts: re-run with --port ^<free-port^> (e.g. 48722^).
    echo     - Re-run this script anytime; existing config, DPAPI vault, and backups are preserved.
)
echo.
call :cleanup_tmp
call :maybe_pause
endlocal
exit /b %S_CODE%

:discover_exit
echo   +--------------------------------------------------------------------+
echo   ^|  Discovery Complete (read-only mode)                               ^|
echo   +--------------------------------------------------------------------+
echo   Selected / preferred root: %HL_INSTALL_DIR% (%HL_INSTALL_LABEL%)
echo   No directories, probe files, downloads, logs, or dependencies were modified.
echo.
call :maybe_pause
endlocal
exit /b 0

:: ============================================================================
:: Subroutines
:: ============================================================================
:run_pkg_script
set "RS_LABEL=%~1"
set "RS_NAME=%~2"
set "RS_RES_VAR=%~3"
set "RS_DET_VAR=%~4"
if "%RS_NAME%"=="MISSING" (
    set "%RS_RES_VAR%=MISSING"
    set "%RS_DET_VAR%=script not found in package.json"
    call :log "MISSING: %RS_LABEL% - script not found in package.json"
    echo     [MISSING] %RS_LABEL%: script not found in package.json
    exit /b 0
)
echo     Running %RS_LABEL% (npm run %RS_NAME%^)...
call :log "Running script %RS_NAME% (%RS_LABEL%)"
pushd "%HL_SOURCE_DIR%"
call npm run %RS_NAME% > "%HL_STEP_OUT%" 2>&1
set "RS_RC=%errorlevel%"
popd
call :flush_step_log "RS_DETAIL"
if "%RS_RC%"=="0" (
    set "%RS_RES_VAR%=PASS"
    set "%RS_DET_VAR%=exit 0"
    call :log "PASS: %RS_LABEL% (%RS_NAME%)"
    echo     [PASS] %RS_LABEL% (%RS_NAME%^)
) else (
    set "%RS_RES_VAR%=FAIL"
    set "%RS_DET_VAR%=exit %RS_RC%"
    call :log "FAIL: %RS_LABEL% (%RS_NAME%) exit=%RS_RC%"
    echo     [FAIL] %RS_LABEL% (%RS_NAME%, exit %RS_RC%^)
)
exit /b 0

:flush_step_log
set "FL_OUT_VAR=%~1"
set "%FL_OUT_VAR%=see install log"
if not exist "%HL_STEP_OUT%" exit /b 0
for /f "usebackq tokens=*" %%m in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $ErrorActionPreference='SilentlyContinue'; $lines = Get-Content -LiteralPath $env:HL_STEP_OUT -Encoding UTF8; $last = 'no output'; foreach ($l in $lines) { $r = [regex]::Replace([string]$l, '(?i)(Bearer\s+)[A-Za-z0-9._\-+/=]+', '$1[REDACTED]'); $r = [regex]::Replace($r, '(?i)((?:token|secret|password|apikey|api_key|csrf|authorization)[a-z0-9_]*[\x22\x27]?\s*[:=]\s*[\x22\x27]?)[^\x22\x27\s,;]+', '$1[REDACTED]'); $r = [regex]::Replace($r, '(https?://)[^/\s:@]+:[^/\s@]+@', '$1[REDACTED]@'); if ($env:HL_LOG_FILE) { Add-Content -LiteralPath $env:HL_LOG_FILE -Value $r -Encoding UTF8 }; $t = $r.Trim(); if ($t -and $t -notmatch '^npm (warn|notice)') { $last = $t } }; Remove-Item -LiteralPath $env:HL_STEP_OUT -Force; if ($last.Length -gt 90) { $last = $last.Substring(0, 90) + '...' }; Write-Output $last" 2^>nul`) do (
    set "%FL_OUT_VAR%=%%m"
)
if exist "%HL_STEP_OUT%" del /f /q "%HL_STEP_OUT%" >nul 2>&1
exit /b 0

:cleanup_tmp
if defined HL_ZIP_FILE if exist "%HL_ZIP_FILE%" del /f /q "%HL_ZIP_FILE%" >nul 2>&1
if defined HL_CHECKSUM_FILE if exist "%HL_CHECKSUM_FILE%" del /f /q "%HL_CHECKSUM_FILE%" >nul 2>&1
if defined HL_STEP_OUT if exist "%HL_STEP_OUT%" del /f /q "%HL_STEP_OUT%" >nul 2>&1
if defined HL_STAGE_DIR if exist "%HL_STAGE_DIR%" (
    powershell.exe -NoProfile -Command "if (Test-Path -LiteralPath $env:HL_STAGE_DIR) { $it=Get-Item -LiteralPath $env:HL_STAGE_DIR -Force; if (($it.Attributes -band [IO.FileAttributes]::ReparsePoint) -eq 0) { Remove-Item -LiteralPath $env:HL_STAGE_DIR -Recurse -Force -ErrorAction SilentlyContinue } }" >nul 2>&1
)
exit /b 0

:fail_exit
set "FX_STAGE=%~1"
set "FX_MSG=%~2"
call :log "ERROR [%FX_STAGE%]: %FX_MSG%"
call :log "STATUS: FAILED (stage=%FX_STAGE%)"
echo.
echo     [ERROR] %FX_MSG%
if defined HL_LOG_FILE echo             Log file: %HL_LOG_FILE%
if "%HL_ROLLED_BACK%"=="1" (
    echo             Previous source restored to: %HL_SOURCE_DIR%
) else if "%HL_DID_BACKUP%"=="1" if exist "%HL_BACKUP_SRC_DIR%" (
    echo             Previous source backup preserved: %HL_BACKUP_SRC_DIR%
)
echo.
call :cleanup_tmp
call :maybe_pause
endlocal
exit /b 1

:print_row
powershell.exe -NoProfile -Command "$a=('%~1'+'                         ').Substring(0,25); $b=('%~2'+'               ').Substring(0,15); $c=('%~3'+'         ').Substring(0,9); Write-Output ('    ' + $a + ' ' + $b + ' ' + $c + ' ' + '%~4')"
exit /b 0

:ask_yes_no
set "AYN_PROMPT=%~1"
set "AYN_VAR=%~2"
:ayn_loop
set "AYN_ANS="
set /p "AYN_ANS=%AYN_PROMPT% [yes/no]: "
if /i "%AYN_ANS%"=="yes" ( set "%AYN_VAR%=1" & exit /b 0 )
if /i "%AYN_ANS%"=="y"   ( set "%AYN_VAR%=1" & exit /b 0 )
if /i "%AYN_ANS%"=="no"  ( set "%AYN_VAR%=0" & exit /b 0 )
if /i "%AYN_ANS%"=="n"   ( set "%AYN_VAR%=0" & exit /b 0 )
echo     Please type "yes" or "no".
goto :ayn_loop

:check_dep
set "D_LBL=%~1"
set "D_CMD=%~2"
set "D_ARG=%~3"
set "D_REQ=%~4"
set "D_MIN=%~5"
set "D_STATUS_VAR=%~6"
set "D_VER_VAR=%~7"
for /f "usebackq tokens=*" %%p in (`powershell.exe -NoProfile -Command "('%~1'+'                ').Substring(0,14)"`) do set "D_PAD=%%p"
where %D_CMD% >nul 2>&1
if errorlevel 1 (
    if /i "%D_REQ%"=="required" (
        echo     %D_PAD% : MISSING       (required ^>= %D_MIN%^)
    ) else (
        echo     %D_PAD% : OPTIONAL      (not installed^)
    )
    set "%D_STATUS_VAR%=MISSING"
    set "%D_VER_VAR%=none"
    exit /b 0
)
set "D_RAW="
for /f "usebackq tokens=*" %%v in (`%D_CMD% %D_ARG% 2^>^&1`) do (
    if not defined D_RAW set "D_RAW=%%v"
)
if not defined D_RAW set "D_RAW=unknown"
set "D_PARSED=unknown"
for /f "usebackq tokens=*" %%p in (`powershell.exe -NoProfile -Command "$m=[regex]::Match($env:D_RAW,'\d+\.\d+(?:\.\d+)?'); if($m.Success){$m.Value}else{'unknown'}" 2^>nul`) do set "D_PARSED=%%p"
if "%D_MIN%"=="" (
    echo     %D_PAD% : OK            %D_PARSED%
    set "%D_STATUS_VAR%=OK"
    set "%D_VER_VAR%=%D_PARSED%"
    exit /b 0
)
set "D_OK=0"
powershell.exe -NoProfile -Command "try { $v=[version](($env:D_PARSED -split '\.' | Select-Object -First 3) -join '.'); if($v.Build -lt 0){$v=[version]($v.ToString()+'.0')}; $m=[version]$env:D_MIN; if($v -ge $m){exit 0}else{exit 1} } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 set "D_OK=1"
if "%D_OK%"=="1" (
    echo     %D_PAD% : OK            %D_PARSED% (satisfies ^>= %D_MIN%^)
    set "%D_STATUS_VAR%=OK"
) else (
    echo     %D_PAD% : INCOMPATIBLE  %D_PARSED% (requires ^>= %D_MIN%^)
    set "%D_STATUS_VAR%=INCOMPATIBLE"
)
set "%D_VER_VAR%=%D_PARSED%"
exit /b 0

:log
if not "%HL_LOGGING%"=="1" exit /b 0
if not defined HL_LOG_FILE exit /b 0
set "HL_LOG_MSG=%~1"
powershell.exe -NoProfile -Command "$ts=Get-Date -Format 'yyyy-MM-ddTHH:mm:ssK'; Add-Content -LiteralPath $env:HL_LOG_FILE -Value ('['+$ts+'] '+$env:HL_LOG_MSG) -Encoding UTF8" >nul 2>&1
set "HL_LOG_MSG="
exit /b 0

:validate_port
set "P_RAW=%~1"
if not defined P_RAW exit /b 1
powershell.exe -NoProfile -Command "$p=0; if (($env:P_RAW -cmatch '^[0-9]{1,5}$') -and [int]::TryParse($env:P_RAW,[ref]$p) -and $p -ge 1024 -and $p -le 65535) { exit 0 } else { exit 1 }" >nul 2>&1
if errorlevel 1 exit /b 1
exit /b 0

:refresh_tool_paths
where node >nul 2>&1
if not errorlevel 1 exit /b 0
for /f "usebackq tokens=*" %%p in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $m=[Environment]::GetEnvironmentVariable('Path','Machine'); $u=[Environment]::GetEnvironmentVariable('Path','User'); $extra=@((Join-Path $env:ProgramFiles 'nodejs'),(Join-Path $env:LOCALAPPDATA 'Programs\nodejs'),(Join-Path $env:USERPROFILE 'scoop\apps\nodejs\current'),(Join-Path $env:USERPROFILE '.bun\bin')) | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Container) }; Write-Output (($extra + @($m,$u) | Where-Object { $_ }) -join ';')" 2^>nul`) do set "PATH=%%p;%PATH%"
exit /b 0

:maybe_pause
if not "%HL_SKIP_LAUNCH%"=="1" pause
exit /b 0
