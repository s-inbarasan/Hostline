@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul 2>&1
title Hostline Self-Contained Setup (v0.5.0)

:: ============================================================================
:: Hostline Self-Contained Windows Bootstrapper
:: Website    : https://hostline.vercel.app/
:: Repository : https://github.com/s-inbarasan/Hostline
:: Version    : 0.5.0
:: Default    : http://127.0.0.1:48721 (loopback-only)
::
:: What this script does:
::   1. Detects Windows version, architecture, PowerShell, curl/IWR, winget,
::      Node.js (>= 20), npm, and TCP port ownership.
::   2. If Node.js is missing/incompatible, explains and offers winget install,
::      then verifies installation afterward.
::   3. Downloads the latest source ZIP directly from GitHub:
::      https://github.com/s-inbarasan/Hostline/archive/refs/heads/main.zip
::   4. Validates the ZIP (size, magic bytes, central directory, Zip-Slip)
::      and extracts via built-in PowerShell Expand-Archive into staging.
::   5. Validates essential files/dirs and package.json BEFORE replacing any
::      existing installation or executing downloaded code.
::   6. Preserves existing config, credentials, tokens, logs, and audit files.
::      Backs up existing %LOCALAPPDATA%\Hostline\source before updating and
::      rolls back automatically if promotion fails.
::   7. Runs npm install, discovers actual scripts from package.json, and runs
::      MCP integration tests, TypeScript checks, and production build.
::   8. Displays individual PASS/FAIL/MISSING results with failure reasons.
::   9. Offers to launch Hostline only after required checks pass.
::  10. Saves redacted installation logs under %LOCALAPPDATA%\Hostline\logs.
::
:: Usage:
::   hostline-setup.bat                  Full interactive setup
::   hostline-setup.bat --discover-only  Read-only system check (no writes)
::   hostline-setup.bat --port 48722     Use custom loopback port (1024-65535)
::   hostline-setup.bat --skip-launch    Skip launch prompt and exit pause
::   hostline-setup.bat --help           Display this usage guide
:: ============================================================================

set "HL_VERSION=0.5.0"
set "HL_HOST=127.0.0.1"
set "HL_PORT=48721"
set "HL_REPO_ZIP_URL=https://github.com/s-inbarasan/Hostline/archive/refs/heads/main.zip"
set "HL_DISCOVER_ONLY=0"
set "HL_SKIP_LAUNCH=0"
set "HL_NODE_MIN=20.0.0"

set "HL_NODE_STATUS=MISSING"
set "HL_NODE_VER=none"
set "HL_NPM_STATUS=MISSING"
set "HL_NPM_VER=none"
set "HL_WINGET_STATUS=MISSING"
set "HL_WINGET_VER=none"
set "HL_PS_STATUS=MISSING"
set "HL_PS_VER=none"
set "HL_CURL_STATUS=MISSING"
set "HL_CURL_VER=none"
set "HL_IWR_STATUS=MISSING"
set "HL_DL_METHOD=none"
set "HL_LOGGING=0"
set "HL_LOG_FILE="
set "HL_ZIP_FILE="
set "HL_STAGE_DIR="
set "HL_STEP_OUT="
set "HL_BACKUP_SRC_DIR="
set "HL_EXISTING_SRC=0"
set "HL_EXISTING_CFG=0"
set "HL_LAUNCHED=0"
set "HL_INSTALL_STAGE=init"
set "HL_OVERALL_OK=0"

set "HL_SCR_MCP=MISSING"
set "HL_SCR_TSC=MISSING"
set "HL_SCR_BUILD=MISSING"
set "HL_SCR_AGENT=MISSING"
set "HL_RES_NPM=SKIPPED"
set "HL_RES_MCP=SKIPPED"
set "HL_RES_TSC=SKIPPED"
set "HL_RES_BUILD=SKIPPED"
set "HL_DET_NPM=not run"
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
echo [ERROR] Unknown option: %~1
echo Run "%~nx0 --help" to view supported options.
exit /b 1

:show_help
echo.
echo   Hostline Self-Contained Windows Setup (v%HL_VERSION%)
echo   ----------------------------------------------------------------------
echo   Usage:
echo     %~nx0                  Full download, validate, install, and verify
echo     %~nx0 --discover-only  Read-only system inspection (zero disk writes)
echo     %~nx0 --port ^<num^>     Specify loopback port (default: 48721)
echo     %~nx0 --skip-launch    Skip launch prompt and final pause
echo     %~nx0 --help           Show this help message
echo.
exit /b 0

:args_done
if not defined LOCALAPPDATA (
    echo [ERROR] LOCALAPPDATA is not defined. Cannot determine a safe per-user path.
    call :maybe_pause
    exit /b 1
)

set "HL_INSTALL_DIR=%LOCALAPPDATA%\Hostline"
set "HL_SOURCE_DIR=%LOCALAPPDATA%\Hostline\source"
set "HL_CONFIG_DIR=%LOCALAPPDATA%\Hostline\config"
set "HL_CONFIG_FILE=%LOCALAPPDATA%\Hostline\config\agent.json"
set "HL_LOG_DIR=%LOCALAPPDATA%\Hostline\logs"
set "HL_BACKUP_DIR=%LOCALAPPDATA%\Hostline\backups"
set "HL_TMP_DIR=%LOCALAPPDATA%\Hostline\tmp"

:: Validate PowerShell first (required for safe checks, extraction, and validation)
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

cls >nul 2>&1
echo.
echo   +--------------------------------------------------------------------+
echo   ^|  Hostline Self-Contained Windows Setup                   v%HL_VERSION%  ^|
echo   ^|  Downloads, validates, installs, and verifies Hostline locally     ^|
echo   +--------------------------------------------------------------------+
echo.
echo   No manual ZIP download or extraction is required.
echo   Working tools, existing configs, credentials, and logs are preserved.
echo.

:: ============================================================================
:: [1/8] System, Download Tools, and Dependency Inspection
:: ============================================================================
set "HL_INSTALL_STAGE=discovery"
echo   [1/8] Inspecting Windows, download tools, and dependencies
echo   ----------------------------------------------------------------------

set "HL_OS_CAPTION=unknown"
set "HL_OS_BUILD=unknown"
set "HL_OS_SUPPORTED=0"
for /f "usebackq tokens=1,2,3 delims=|" %%a in (`powershell.exe -NoProfile -Command "try { $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop; $b = [int]$os.BuildNumber; $c = [string]$os.Caption; $ok = (($c -match 'Windows 10' -and $b -ge 19045) -or ($c -match 'Windows 11' -and $b -ge 22000)); Write-Output ($c + '|' + $b + '|' + [int]$ok) } catch { exit 1 }" 2^>nul`) do (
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
if not errorlevel 1 (
    set "HL_CURL_STATUS=OK"
    for /f "usebackq tokens=1,2" %%a in (`curl.exe --version 2^>nul`) do (
        if "!HL_CURL_VER!"=="none" set "HL_CURL_VER=%%b"
    )
)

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

call :check_dep "Node.js" "node"   "-v"        "required" "%HL_NODE_MIN%" "HL_NODE_STATUS" "HL_NODE_VER"
call :check_dep "npm"     "npm"    "-v"        "optional" ""             "HL_NPM_STATUS"  "HL_NPM_VER"
call :check_dep "winget"  "winget" "--version" "optional" ""             "HL_WINGET_STATUS" "HL_WINGET_VER"
call :check_dep "Git"     "git"    "--version" "optional" ""             "HL_GIT_STATUS"  "HL_GIT_VER"
echo.

:: Port ownership check (never kills unrelated processes)
set "HL_PORT_PID="
for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr /R /C:":%HL_PORT% " ^| findstr /I "LISTENING"') do (
    if not defined HL_PORT_PID set "HL_PORT_PID=%%p"
)
if defined HL_PORT_PID (
    set "HL_PORT_PROC=unknown process"
    for /f "tokens=1 delims=," %%n in ('tasklist /FI "PID eq %HL_PORT_PID%" /FO CSV /NH 2^>nul') do set "HL_PORT_PROC=%%~n"
    echo     [WARN] TCP port %HL_PORT% is currently in use by !HL_PORT_PROC! (PID %HL_PORT_PID%^).
    echo            Hostline will NEVER terminate an existing process.
) else (
    echo     [OK] TCP port %HL_PORT% is currently free.
)
echo.

:: Check existing installation state (read-only)
if exist "%HL_SOURCE_DIR%" set "HL_EXISTING_SRC=1"
if exist "%HL_CONFIG_FILE%" set "HL_EXISTING_CFG=1"

:: Refuse to write through any pre-existing junction/symlink in Hostline's path
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $baseItem=Get-Item -LiteralPath $env:LOCALAPPDATA -Force; if (($baseItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { exit 12 }; $base=[IO.Path]::GetFullPath($env:LOCALAPPDATA); $target=Join-Path $base 'Hostline'; if (-not [string]::Equals([IO.Path]::GetFullPath($env:HL_INSTALL_DIR),[IO.Path]::GetFullPath($target),[StringComparison]::OrdinalIgnoreCase)) { exit 10 }; $paths=@($target,(Join-Path $target 'source'),(Join-Path $target 'config'),(Join-Path $target 'logs'),(Join-Path $target 'backups'),(Join-Path $target 'tmp'),(Join-Path $target 'config\agent.json')); foreach($p in $paths){ if(Test-Path -LiteralPath $p){ $item=Get-Item -LiteralPath $p -Force; if(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){ exit 11 } } }; exit 0" >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Hostline path safety check failed (reparse point or redirected path detected^).
    echo         No files or directories were modified. Inspect %HL_INSTALL_DIR% manually.
    call :maybe_pause
    exit /b 1
)

if "%HL_DISCOVER_ONLY%"=="1" goto :discover_exit

:: ============================================================================
:: [2/8] Node.js Prerequisite (>= 20.0.0)
:: ============================================================================
set "HL_INSTALL_STAGE=nodejs"
echo   [2/8] Checking Node.js requirement (^>= %HL_NODE_MIN%)
echo   ----------------------------------------------------------------------
if "%HL_NODE_STATUS%"=="OK" (
    echo     [OK] Node.js v%HL_NODE_VER% already meets requirement. Leaving untouched.
) else (
    echo     [!] Node.js v%HL_NODE_MIN% or newer is required to install packages, run
    echo         verification checks, and start the local Hostline MCP agent.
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
    if "!HL_NODE_CONFIRM!"=="0" (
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
    :: Refresh PATH from Machine + User scopes in this session
    for /f "usebackq tokens=*" %%p in (`powershell.exe -NoProfile -Command "$m=[Environment]::GetEnvironmentVariable('Path','Machine'); $u=[Environment]::GetEnvironmentVariable('Path','User'); Write-Output ($m + ';' + $u)" 2^>nul`) do set "PATH=%%p"
    call :check_dep "Node.js" "node" "-v" "required" "%HL_NODE_MIN%" "HL_NODE_STATUS" "HL_NODE_VER"
    if not "!HL_NODE_STATUS!"=="OK" (
        echo     [ERROR] Node.js ^>= %HL_NODE_MIN% could not be verified in this session.
        echo             Recovery: Close and reopen your terminal, confirm "node -v",
        echo             and run %~nx0 again.
        call :maybe_pause
        exit /b 1
    )
    echo     [OK] Verified Node.js v!HL_NODE_VER!.
)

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
echo     Download URL    : %HL_REPO_ZIP_URL%
echo     Downloader      : %HL_DL_METHOD% (HTTPS + TLS 1.2)
echo     Source target   : %HL_SOURCE_DIR%
echo     Logs folder     : %HL_LOG_DIR%
echo     Backups folder  : %HL_BACKUP_DIR%
echo     Loopback URL    : http://%HL_HOST%:%HL_PORT%
echo.
if "%HL_EXISTING_SRC%"=="1" (
    echo     Existing source : FOUND  (will be backed up to backups\source-TIMESTAMP^)
    echo                       No existing source files are silently deleted.
) else (
    echo     Existing source : NONE   (fresh install^)
)
if "%HL_EXISTING_CFG%"=="1" (
    echo     Existing config : FOUND  (preserved untouched at %HL_CONFIG_FILE%^)
) else (
    echo     Existing config : NONE   (starter loopback agent.json will be created^)
)
echo     Credentials     : Existing tokens, state.json, vault, and logs preserved.
echo     Admin rights    : NOT required.
echo     Remote tunnels  : DISABLED by default.
echo.
call :ask_yes_no "  Proceed with download, extraction, npm install, and checks?" HL_PROCEED
if "%HL_PROCEED%"=="0" (
    echo.
    echo   Setup cancelled by user. Zero files or settings were modified.
    call :maybe_pause
    exit /b 0
)
echo.

:: ============================================================================
:: [4/8] Workspace Prep, ACL Hardening, Log Start & Validated ZIP Download
:: ============================================================================
set "HL_INSTALL_STAGE=download"
echo   [4/8] Preparing workspace and downloading Hostline source ZIP
echo   ----------------------------------------------------------------------
for %%d in ("%HL_INSTALL_DIR%" "%HL_CONFIG_DIR%" "%HL_LOG_DIR%" "%HL_BACKUP_DIR%" "%HL_TMP_DIR%") do (
    if not exist "%%~d" (
        mkdir "%%~d" 2>nul
        if errorlevel 1 (
            echo     [ERROR] Failed to create directory: %%~d
            call :maybe_pause
            exit /b 1
        )
    )
)

:: Harden per-user directory ACLs before writing logs, temp ZIPs, or configs
icacls "%HL_INSTALL_DIR%" /inheritance:r /grant:r "%USERDOMAIN%\%USERNAME%:(OI)(CI)(F)" >nul 2>&1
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
set "HL_STAGE_DIR=%HL_TMP_DIR%\stage-%HL_STAMP%-%HL_RUN_ID%"
set "HL_STEP_OUT=%HL_TMP_DIR%\step-%HL_STAMP%-%HL_RUN_ID%.out"
set "HL_BACKUP_SRC_DIR=%HL_BACKUP_DIR%\source-%HL_STAMP%"
set "HL_LOGGING=1"

call :log "=== Hostline Self-Contained Setup v%HL_VERSION% ==="
call :log "STATUS: IN_PROGRESS (if interrupted via Ctrl+C, installation did not complete)"
call :log "OS: %HL_OS_CAPTION% (Build %HL_OS_BUILD%, %HL_ARCH%)"
call :log "PowerShell: %HL_PS_VER% | Node.js: %HL_NODE_VER% | npm: %HL_NPM_VER%"
call :log "Source URL: %HL_REPO_ZIP_URL%"
call :log "Target directory: %HL_SOURCE_DIR%"

:: Preserve existing config; create starter config only if absent
if "%HL_EXISTING_CFG%"=="0" (
    powershell.exe -NoProfile -Command "try { $ErrorActionPreference='Stop'; $cfg = [ordered]@{ schemaVersion = 1; bindHost = $env:HL_HOST; port = [int]$env:HL_PORT; tlsMode = 'loopback-http'; requireOriginMatch = $true; requireCsrfHeader = $true; remoteTunnel = @{ enabled = $false; provider = 'none' }; execution = @{ defaultTimeoutMs = 15000; maxRequestBodyBytes = 1048576; confirmOnWrite = $true; confirmOnDelete = $true; confirmOnExec = $true; confirmOnProcessTerminate = $true; maxOutputBytes = 65536; allowScriptHosts = $false; allowedExecutables = @() }; allowedRoots = @() }; $json = $cfg | ConvertTo-Json -Depth 5; $bytes = ([Text.UTF8Encoding]::new($false)).GetBytes($json + [Environment]::NewLine); $tmp = $env:HL_CONFIG_FILE + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'; $s = [IO.File]::Open($tmp,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None); try { $s.Write($bytes,0,$bytes.Length) } finally { $s.Dispose() }; [IO.File]::Move($tmp,$env:HL_CONFIG_FILE); exit 0 } catch { if ($tmp -and (Test-Path -LiteralPath $tmp)) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }; exit 1 }" >nul 2>&1
    if errorlevel 1 (
        call :fail_exit "config" "Failed to create starter agent.json safely."
        exit /b 1
    )
    call :log "Created starter config: %HL_CONFIG_FILE%"
    echo     [OK] Created starter config: %HL_CONFIG_FILE%
) else (
    call :log "Preserved existing config: %HL_CONFIG_FILE%"
    echo     [OK] Preserved existing config: %HL_CONFIG_FILE%
)

:: Download ZIP (prefer curl.exe with TLS 1.2 + HTTPS, fallback to Invoke-WebRequest)
set "HL_DL_OK=0"
if "%HL_CURL_STATUS%"=="OK" (
    echo     Downloading via curl.exe...
    call :log "Downloading ZIP via curl.exe"
    curl.exe --fail --show-error --silent --location --proto "=https" --tlsv1.2 --connect-timeout 20 --max-time 300 --retry 2 --retry-delay 2 --user-agent "Hostline-Setup/%HL_VERSION%" -o "%HL_ZIP_FILE%" "%HL_REPO_ZIP_URL%" > "%HL_STEP_OUT%" 2>&1
    if not errorlevel 1 (
        set "HL_DL_OK=1"
        call :flush_step_log "HL_DET_TMP"
    ) else (
        call :flush_step_log "HL_DET_TMP"
        call :log "WARN: curl.exe download failed (!HL_DET_TMP!); trying Invoke-WebRequest fallback."
        if exist "%HL_ZIP_FILE%" del /f /q "%HL_ZIP_FILE%" >nul 2>&1
        echo     [WARN] curl.exe failed ^(!HL_DET_TMP!^). Trying PowerShell Invoke-WebRequest...
    )
)

if "%HL_DL_OK%"=="0" if "%HL_IWR_STATUS%"=="OK" (
    echo     Downloading via PowerShell Invoke-WebRequest...
    call :log "Downloading ZIP via PowerShell Invoke-WebRequest"
    powershell.exe -NoProfile -Command "try { $ErrorActionPreference='Stop'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; if (-not $env:HL_REPO_ZIP_URL.StartsWith('https://')) { throw 'Non-HTTPS download URL rejected.' }; $ProgressPreference='SilentlyContinue'; $r = Invoke-WebRequest -Uri $env:HL_REPO_ZIP_URL -OutFile $env:HL_ZIP_FILE -UseBasicParsing -MaximumRedirection 5 -TimeoutSec 300 -PassThru -ErrorAction Stop; if ($r.StatusCode -and $r.StatusCode -ne 200) { throw ('Unexpected HTTP status: ' + $r.StatusCode) }; exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }" > "%HL_STEP_OUT%" 2>&1
    if not errorlevel 1 (
        set "HL_DL_OK=1"
        call :flush_step_log "HL_DET_TMP"
    ) else (
        call :flush_step_log "HL_DET_TMP"
        if exist "%HL_ZIP_FILE%" del /f /q "%HL_ZIP_FILE%" >nul 2>&1
        call :fail_exit "download" "Download failed: !HL_DET_TMP!"
        exit /b 1
    )
)

if "%HL_DL_OK%"=="0" (
    call :fail_exit "download" "Unable to download Hostline ZIP archive."
    exit /b 1
)

:: Validate ZIP integrity (non-empty, PK header, ZipFile central directory, Zip-Slip protection)
echo     Validating ZIP integrity and archive paths...
powershell.exe -NoProfile -Command "try { $ErrorActionPreference='Stop'; if (-not (Test-Path -LiteralPath $env:HL_ZIP_FILE)) { throw 'Downloaded ZIP file is missing.' }; $fi = Get-Item -LiteralPath $env:HL_ZIP_FILE -Force; if ($fi.Length -lt 1024) { throw ('Downloaded ZIP is too small (' + $fi.Length + ' bytes).') }; $fs = [IO.File]::OpenRead($env:HL_ZIP_FILE); try { $hdr = New-Object byte[] 4; if ($fs.Read($hdr,0,4) -ne 4 -or $hdr[0] -ne 0x50 -or $hdr[1] -ne 0x4B -or $hdr[2] -ne 0x03 -or $hdr[3] -ne 0x04) { throw 'File does not have a valid ZIP header (PK).' } } finally { $fs.Dispose() }; Add-Type -AssemblyName System.IO.Compression.FileSystem; $zip = [IO.Compression.ZipFile]::OpenRead($env:HL_ZIP_FILE); try { if ($zip.Entries.Count -lt 1) { throw 'ZIP archive is empty.' }; $hasPkg = $false; foreach ($e in $zip.Entries) { $n = $e.FullName; if ($n.Contains([char]0) -or $n.StartsWith('/') -or $n.StartsWith('\') -or $n -match '^[A-Za-z]:' -or ($n -split '[\\/]' -contains '..') -or $n.Contains(':')) { throw ('Unsafe entry path rejected in ZIP: ' + $n) }; if ($n -match '(^|/)package\.json$') { $hasPkg = $true } }; if (-not $hasPkg) { throw 'ZIP archive does not contain package.json.' }; Write-Output ('OK|' + $fi.Length + '|' + $zip.Entries.Count) } finally { $zip.Dispose() }; exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }" > "%HL_STEP_OUT%" 2>&1
if errorlevel 1 (
    call :flush_step_log "HL_DET_TMP"
    call :cleanup_tmp
    call :fail_exit "zip-validation" "Invalid or incomplete ZIP rejected: !HL_DET_TMP!"
    exit /b 1
)
call :flush_step_log "HL_ZIP_INFO"
call :log "ZIP validated: !HL_ZIP_INFO!"
echo     [OK] ZIP validated (!HL_ZIP_INFO!)
echo.

:: ============================================================================
:: [5/8] Extract, Validate Essential Files, Backup Existing & Promote
:: ============================================================================
set "HL_INSTALL_STAGE=extract"
echo   [5/8] Extracting and validating Hostline source files
echo   ----------------------------------------------------------------------
mkdir "%HL_STAGE_DIR%" 2>nul
if errorlevel 1 (
    call :cleanup_tmp
    call :fail_exit "extract" "Failed to create staging directory."
    exit /b 1
)

powershell.exe -NoProfile -Command "try { $ErrorActionPreference='Stop'; Expand-Archive -LiteralPath $env:HL_ZIP_FILE -DestinationPath $env:HL_STAGE_DIR -Force -ErrorAction Stop; exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }" > "%HL_STEP_OUT%" 2>&1
if errorlevel 1 (
    call :flush_step_log "HL_DET_TMP"
    call :cleanup_tmp
    call :fail_exit "extract" "Expand-Archive failed: !HL_DET_TMP!"
    exit /b 1
)
call :flush_step_log "HL_DET_TMP"

:: Locate extracted top-level repo folder, reject reparse points, and validate essential files/dirs
set "HL_EXTRACTED_ROOT="
powershell.exe -NoProfile -Command "try { $ErrorActionPreference='Stop'; $links = Get-ChildItem -LiteralPath $env:HL_STAGE_DIR -Force -Recurse | Where-Object { ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 }; if ($links) { throw 'Extracted archive contains unsafe reparse points.' }; $root = $env:HL_STAGE_DIR; if (-not (Test-Path -LiteralPath (Join-Path $root 'package.json'))) { $dirs = @(Get-ChildItem -LiteralPath $root -Directory -Force); if ($dirs.Count -eq 1 -and (Test-Path -LiteralPath (Join-Path $dirs[0].FullName 'package.json'))) { $root = $dirs[0].FullName } else { throw 'Could not locate single repository root with package.json.' } }; $reqFiles = @('package.json','agent\hostline-agent.mjs','agent\hostline-lifecycle.ps1','tests\mcp-integration.test.mjs','tsconfig.json','vite.config.ts','index.html'); foreach ($rf in $reqFiles) { if (-not (Test-Path -LiteralPath (Join-Path $root $rf) -PathType Leaf)) { throw ('Missing required file: ' + $rf) } }; $reqDirs = @('agent','packages\protocol','packages\agent-stub','src','tests','public\installers'); foreach ($rd in $reqDirs) { if (-not (Test-Path -LiteralPath (Join-Path $root $rd) -PathType Container)) { throw ('Missing required directory: ' + $rd) } }; $pkg = Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json; if (-not $pkg.scripts) { throw 'package.json is missing scripts section.' }; Write-Output $root; exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }" > "%HL_STEP_OUT%" 2>&1
if errorlevel 1 (
    call :flush_step_log "HL_DET_TMP"
    call :cleanup_tmp
    call :fail_exit "validate-source" "Extracted project validation failed: !HL_DET_TMP!"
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
echo     [OK] Essential files, directories, and package.json verified.

:: Backup existing source directory safely (never silently delete!)
set "HL_DID_BACKUP=0"
if exist "%HL_SOURCE_DIR%" (
    powershell.exe -NoProfile -Command "try { $ErrorActionPreference='Stop'; $item = Get-Item -LiteralPath $env:HL_SOURCE_DIR -Force; if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Existing source path is a reparse point.' }; $links = Get-ChildItem -LiteralPath $env:HL_SOURCE_DIR -Force -Recurse | Where-Object { ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 }; if ($links) { throw 'Existing source contains reparse points; refusing automatic move.' }; Move-Item -LiteralPath $env:HL_SOURCE_DIR -Destination $env:HL_BACKUP_SRC_DIR -ErrorAction Stop; exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }" > "%HL_STEP_OUT%" 2>&1
    if errorlevel 1 (
        call :flush_step_log "HL_DET_TMP"
        call :cleanup_tmp
        call :fail_exit "backup" "Failed to back up existing source installation: !HL_DET_TMP!"
        exit /b 1
    )
    call :flush_step_log "HL_DET_TMP"
    set "HL_DID_BACKUP=1"
    call :log "Backed up existing source installation to: %HL_BACKUP_SRC_DIR%"
    echo     [OK] Existing source backed up to: %HL_BACKUP_SRC_DIR%
)

:: Promote validated staging root into %LOCALAPPDATA%\Hostline\source
powershell.exe -NoProfile -Command "try { $ErrorActionPreference='Stop'; Move-Item -LiteralPath $env:HL_EXTRACTED_ROOT -Destination $env:HL_SOURCE_DIR -ErrorAction Stop; exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }" > "%HL_STEP_OUT%" 2>&1
if errorlevel 1 (
    call :flush_step_log "HL_DET_TMP"
    if "%HL_DID_BACKUP%"=="1" if exist "%HL_BACKUP_SRC_DIR%" if not exist "%HL_SOURCE_DIR%" (
        powershell.exe -NoProfile -Command "try { Move-Item -LiteralPath $env:HL_BACKUP_SRC_DIR -Destination $env:HL_SOURCE_DIR -ErrorAction Stop } catch { }" >nul 2>&1
        call :log "Rolled back previous source installation from backup."
    )
    call :cleanup_tmp
    call :fail_exit "promote" "Failed to move validated source into target directory: !HL_DET_TMP!"
    exit /b 1
)
call :flush_step_log "HL_DET_TMP"

:: Clean up temporary download & staging ONLY after extraction, validation, and promotion succeed
call :cleanup_tmp
call :log "Temporary download and staging artifacts cleaned up."
echo     [OK] Installed source to: %HL_SOURCE_DIR%
echo.

:: ============================================================================
:: [6/8] Install Dependencies (npm install)
:: ============================================================================
set "HL_INSTALL_STAGE=npm-install"
echo   [6/8] Installing npm dependencies
echo   ----------------------------------------------------------------------
echo     Working dir: %HL_SOURCE_DIR%
echo     Running: npm install (output logged with secret redaction)...
call :log "Running npm install in %HL_SOURCE_DIR%"

pushd "%HL_SOURCE_DIR%"
if errorlevel 1 (
    call :fail_exit "npm-install" "Failed to enter source directory."
    exit /b 1
)

call npm install > "%HL_STEP_OUT%" 2>&1
set "HL_RC=!errorlevel!"
popd
call :flush_step_log "HL_DET_NPM"

if not "%HL_RC%"=="0" (
    set "HL_RES_NPM=FAIL"
    call :log "FAIL: npm install exited with code %HL_RC% (!HL_DET_NPM!)"
    echo     [FAIL] npm install (exit %HL_RC%^): !HL_DET_NPM!
    call :print_summary_and_exit 1
    exit /b 1
)
set "HL_RES_NPM=PASS"
set "HL_DET_NPM=exit 0"
call :log "PASS: npm install completed."
echo     [PASS] npm install completed.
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
:: [8/8] Optional Launch & Final Summary
:: ============================================================================
set "HL_INSTALL_STAGE=complete"
echo   [8/8] Ready to launch Hostline
echo   ----------------------------------------------------------------------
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

call :ask_yes_no "  All required checks passed. Launch Hostline now (npm run %HL_SCR_AGENT%)?" HL_DO_LAUNCH
if "%HL_DO_LAUNCH%"=="0" (
    echo     Skipped launch. Start anytime from "%HL_SOURCE_DIR%" with: npm run %HL_SCR_AGENT%
    call :print_summary_and_exit 0
    exit /b 0
)

:: Re-check port before launching
set "HL_PORT_BUSY="
for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr /R /C:":%HL_PORT% " ^| findstr /I "LISTENING"') do (
    if not defined HL_PORT_BUSY set "HL_PORT_BUSY=%%p"
)
if defined HL_PORT_BUSY (
    echo     [WARN] Port %HL_PORT% is already in use by PID %HL_PORT_BUSY%. Refusing to collide.
    echo            Start Hostline manually on a free port after closing the listener.
    call :log "WARN: Launch skipped because port %HL_PORT% is occupied by PID %HL_PORT_BUSY%."
    call :print_summary_and_exit 0
    exit /b 0
)

start "Hostline Local MCP Agent" /D "%HL_SOURCE_DIR%" cmd /k "npm run %HL_SCR_AGENT%"
set "HL_LAUNCHED=1"
call :log "Launched Hostline agent in a separate window via: npm run %HL_SCR_AGENT%"
echo     Waiting briefly for loopback health endpoint...
powershell.exe -NoProfile -Command "$url='http://'+$env:HL_HOST+':'+$env:HL_PORT+'/api/v1/health'; for($i=0;$i -lt 10;$i++){ Start-Sleep -Milliseconds 500; try { $r=Invoke-RestMethod -Uri $url -TimeoutSec 2 -ErrorAction Stop; if($r.ok){ Write-Output ('HEALTHY|'+$r.data.version); exit 0 } } catch { } }; Write-Output 'PENDING'; exit 0" > "%HL_STEP_OUT%" 2>&1
set "HL_HEALTH=PENDING"
for /f "usebackq tokens=*" %%h in ("%HL_STEP_OUT%") do set "HL_HEALTH=%%h"
call :flush_step_log "HL_DET_TMP"
echo     Agent status   : %HL_HEALTH% (credentials stored locally; never printed here)
call :print_summary_and_exit 0
exit /b 0

:: ============================================================================
:: Summary & Failure Reporting
:: ============================================================================
:print_summary_and_exit
set "S_CODE=%~1"
echo.
echo   +--------------------------------------------------------------------+
if "%S_CODE%"=="0" (
    echo   ^|  Hostline Setup Complete - ALL REQUIRED CHECKS PASSED              ^|
    call :log "STATUS: SUCCESS"
) else (
    echo   ^|  Hostline Setup INCOMPLETE / FAILED (stage: %HL_INSTALL_STAGE%^)
    call :log "STATUS: FAILED (stage=%HL_INSTALL_STAGE%)"
)
echo   +--------------------------------------------------------------------+
echo.
echo   Verification Results:
echo     Check                     Script          Result    Detail
echo     --------------------------------------------------------------------
call :print_row "npm install"           "install"       "%HL_RES_NPM%"   "%HL_DET_NPM%"
call :print_row "MCP integration tests" "%HL_SCR_MCP%"  "%HL_RES_MCP%"   "%HL_DET_MCP%"
call :print_row "TypeScript checks"     "%HL_SCR_TSC%"  "%HL_RES_TSC%"   "%HL_DET_TSC%"
call :print_row "Production build"      "%HL_SCR_BUILD%" "%HL_RES_BUILD%" "%HL_DET_BUILD%"
echo.
echo   Paths:
echo     Source directory : %HL_SOURCE_DIR%
echo     Config file      : %HL_CONFIG_FILE%
if "%HL_DID_BACKUP%"=="1" echo     Previous backup  : %HL_BACKUP_SRC_DIR%
echo     Install log      : %HL_LOG_FILE%
echo.
if "%S_CODE%"=="0" (
    echo   Next steps:
    if "%HL_LAUNCHED%"=="0" echo     - Start agent : pushd "%HL_SOURCE_DIR%" ^&^& npm run %HL_SCR_AGENT%
    echo     - Lifecycle   : powershell -ExecutionPolicy Bypass -File "%HL_SOURCE_DIR%\agent\hostline-lifecycle.ps1" -Action status
    echo     - Live UI     : https://hostline.vercel.app/live (paste tokens from %HL_INSTALL_DIR%\runtime-credentials.json^)
    echo     - Uninstall   : run hostline-uninstall.bat (never removes Node.js or user projects^)
) else (
    echo   Troubleshooting:
    echo     - Inspect the redacted log above: %HL_LOG_FILE%
    echo     - Network/proxy errors: verify HTTPS access to github.com and registry.npmjs.org.
    echo     - PowerShell errors: confirm Windows PowerShell 5.1+ is enabled.
    echo     - Port conflicts: re-run with --port ^<free-port^> (e.g. 48722^).
    echo     - Re-run this script anytime; existing config, credentials, and backups are preserved.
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
echo   No directories, downloads, logs, or dependencies were modified.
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
set "RS_RC=!errorlevel!"
popd
call :flush_step_log "RS_DETAIL"
if "%RS_RC%"=="0" (
    set "%RS_RES_VAR%=PASS"
    set "%RS_DET_VAR%=exit 0"
    call :log "PASS: %RS_LABEL% (%RS_NAME%)"
    echo     [PASS] %RS_LABEL% (%RS_NAME%^)
) else (
    set "%RS_RES_VAR%=FAIL"
    set "%RS_DET_VAR%=exit !RS_RC!: !RS_DETAIL!"
    call :log "FAIL: %RS_LABEL% (%RS_NAME%) exit=!RS_RC! detail=!RS_DETAIL!"
    echo     [FAIL] %RS_LABEL% (%RS_NAME%, exit !RS_RC!^): !RS_DETAIL!
)
exit /b 0

:flush_step_log
set "FL_OUT_VAR=%~1"
set "%FL_OUT_VAR%=see install log"
if not exist "%HL_STEP_OUT%" exit /b 0
for /f "usebackq tokens=*" %%m in (`powershell.exe -NoProfile -Command "$ErrorActionPreference='SilentlyContinue'; $lines = Get-Content -LiteralPath $env:HL_STEP_OUT; $last = 'no output'; foreach ($l in $lines) { $r = [regex]::Replace([string]$l, '(?i)(Bearer\s+)[A-Za-z0-9._\-+/=]+', '$1[REDACTED]'); $r = [regex]::Replace($r, '(?i)((?:token|secret|password|apikey|api_key|csrf|authorization)[a-z0-9_]*[\x22\x27]?\s*[:=]\s*[\x22\x27]?)[^\x22\x27\s,;]+', '$1[REDACTED]'); $r = [regex]::Replace($r, '(https?://)[^/\s:@]+:[^/\s@]+@', '$1[REDACTED]@'); if ($env:HL_LOG_FILE) { Add-Content -LiteralPath $env:HL_LOG_FILE -Value $r -Encoding UTF8 }; $t = $r.Trim(); if ($t -and $t -notmatch '^npm (warn|notice)') { $last = $t } }; Remove-Item -LiteralPath $env:HL_STEP_OUT -Force; if ($last.Length -gt 90) { $last = $last.Substring(0, 90) + '...' }; Write-Output $last" 2^>nul`) do (
    set "%FL_OUT_VAR%=%%m"
)
if exist "%HL_STEP_OUT%" del /f /q "%HL_STEP_OUT%" >nul 2>&1
exit /b 0

:cleanup_tmp
if defined HL_ZIP_FILE if exist "%HL_ZIP_FILE%" del /f /q "%HL_ZIP_FILE%" >nul 2>&1
if defined HL_STEP_OUT if exist "%HL_STEP_OUT%" del /f /q "%HL_STEP_OUT%" >nul 2>&1
if defined HL_STAGE_DIR if exist "%HL_STAGE_DIR%" (
    powershell.exe -NoProfile -Command "if (Test-Path -LiteralPath $env:HL_STAGE_DIR) { Remove-Item -LiteralPath $env:HL_STAGE_DIR -Recurse -Force -ErrorAction SilentlyContinue }" >nul 2>&1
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
if "%HL_DID_BACKUP%"=="1" if exist "%HL_BACKUP_SRC_DIR%" echo             Previous source backup preserved: %HL_BACKUP_SRC_DIR%
echo.
call :cleanup_tmp
call :maybe_pause
endlocal
exit /b 1

:print_row
set "PR_LBL=%~1                         "
set "PR_LBL=!PR_LBL:~0,25!"
set "PR_SCR=%~2               "
set "PR_SCR=!PR_SCR:~0,15!"
set "PR_RES=%~3         "
set "PR_RES=!PR_RES:~0,9!"
set "PR_DET=%~4"
echo     !PR_LBL! !PR_SCR! !PR_RES! !PR_DET!
exit /b 0

:ask_yes_no
set "AYN_PROMPT=%~1"
set "AYN_VAR=%~2"
:ayn_loop
set "AYN_ANS="
set /p "AYN_ANS=%AYN_PROMPT% [yes/no]: "
if /i "!AYN_ANS!"=="yes" ( set "%AYN_VAR%=1" & exit /b 0 )
if /i "!AYN_ANS!"=="y"   ( set "%AYN_VAR%=1" & exit /b 0 )
if /i "!AYN_ANS!"=="no"  ( set "%AYN_VAR%=0" & exit /b 0 )
if /i "!AYN_ANS!"=="n"   ( set "%AYN_VAR%=0" & exit /b 0 )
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
set "D_PAD=%D_LBL%                "
set "D_PAD=!D_PAD:~0,14!"
where %D_CMD% >nul 2>&1
if errorlevel 1 (
    if /i "%D_REQ%"=="required" (
        echo     !D_PAD! : MISSING       (required ^>= %D_MIN%^)
    ) else (
        echo     !D_PAD! : OPTIONAL      (not installed^)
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
    echo     !D_PAD! : OK            !D_PARSED!
    set "%D_STATUS_VAR%=OK"
    set "%D_VER_VAR%=!D_PARSED!"
    exit /b 0
)
set "D_OK=0"
powershell.exe -NoProfile -Command "try { $v=[version](($env:D_PARSED -split '\.' | Select-Object -First 3) -join '.'); if($v.Build -lt 0){$v=[version]($v.ToString()+'.0')}; $m=[version]$env:D_MIN; if($v -ge $m){exit 0}else{exit 1} } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 set "D_OK=1"
if "!D_OK!"=="1" (
    echo     !D_PAD! : OK            !D_PARSED! (satisfies ^>= %D_MIN%^)
    set "%D_STATUS_VAR%=OK"
) else (
    echo     !D_PAD! : INCOMPATIBLE  !D_PARSED! (requires ^>= %D_MIN%^)
    set "%D_STATUS_VAR%=INCOMPATIBLE"
)
set "%D_VER_VAR%=!D_PARSED!"
exit /b 0

:log
if "%HL_LOGGING%"=="1" if defined HL_LOG_FILE (
    for /f "usebackq tokens=*" %%d in (`powershell.exe -NoProfile -Command "Get-Date -Format 'yyyy-MM-ddTHH:mm:ssK'" 2^>nul`) do set "L_TS=%%d"
    echo [!L_TS!] %~1>> "%HL_LOG_FILE%" 2>nul
)
exit /b 0

:validate_port
set "P_RAW=%~1"
if not defined P_RAW exit /b 1
powershell.exe -NoProfile -Command "$p=0; if (($env:P_RAW -cmatch '^[0-9]{1,5}$') -and [int]::TryParse($env:P_RAW,[ref]$p) -and $p -ge 1024 -and $p -le 65535) { exit 0 } else { exit 1 }" >nul 2>&1
if errorlevel 1 exit /b 1
exit /b 0

:maybe_pause
if not "%HL_SKIP_LAUNCH%"=="1" pause
exit /b 0
