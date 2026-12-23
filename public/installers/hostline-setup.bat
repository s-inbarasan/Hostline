@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul 2>&1
title Hostline Setup (v0.5.0)

:: ============================================================================
:: Hostline Intelligent Dependency Installer & Bootstrapper for Windows
:: Website  : https://hostline.vercel.app/
:: Version  : 0.5.0
:: Default  : http://127.0.0.1:48721 (loopback-only)
::
:: Safety guarantees:
::   - Detects OS, architecture, installed tools, and versions before changes
::   - Never reinstalls, downgrades, or silently upgrades working dependencies
::   - Installs missing/incompatible required deps ONLY after explicit approval
::   - Never crawls personal folders (Documents, Desktop, Downloads, etc.)
::   - Never terminates existing processes or unrelated Windows services
::   - Never modifies firewall rules, Defender settings, or remote tunnels
::   - Never overwrites an existing agent.json configuration file
::   - Logs setup steps and verification outcomes under %LOCALAPPDATA%\Hostline\logs
::
:: Usage:
::   hostline-setup.bat                  Interactive discovery & setup
::   hostline-setup.bat --discover-only  Inspect system & exit with no writes
::   hostline-setup.bat --port 48722     Use a custom loopback port (1024-65535)
::   hostline-setup.bat --help           Display this usage guide
:: ============================================================================

set "HL_VERSION=0.5.0"
set "HL_HOST=127.0.0.1"
set "HL_PORT=48721"
set "HL_DISCOVER_ONLY=0"
set "HL_INSTALL_DIR=%LOCALAPPDATA%\Hostline"
set "HL_BIN_DIR=%LOCALAPPDATA%\Hostline\bin"
set "HL_CONFIG_DIR=%LOCALAPPDATA%\Hostline\config"
set "HL_CONFIG_FILE=%LOCALAPPDATA%\Hostline\config\agent.json"
set "HL_LOG_DIR=%LOCALAPPDATA%\Hostline\logs"
set "HL_BACKUP_DIR=%LOCALAPPDATA%\Hostline\backups"
set "HL_LOG_FILE="
set "HL_LOGGING=0"
set "HL_NODE_MIN=20.0.0"
set "HL_NODE_STATUS=MISSING"
set "HL_NODE_VER=none"
set "HL_WINGET_STATUS=MISSING"
set "HL_WINGET_VER=none"
set "HL_INSTALL_SUMMARY=0"

:: --- Parse optional command-line arguments ---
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
echo   Hostline Windows Setup (v%HL_VERSION%)
echo   ----------------------------------------------------------------------
echo   Usage:
echo     %~nx0                  Interactive discovery, dependency check, and setup
echo     %~nx0 --discover-only  Run read-only discovery with zero disk writes
echo     %~nx0 --port ^<num^>     Specify loopback port (default: 48721)
echo     %~nx0 --help           Show this help message
echo.
exit /b 0

:args_done
call :validate_port "%HL_PORT%"
if errorlevel 1 (
    echo [ERROR] Invalid port "%HL_PORT%". Choose a number between 1024 and 65535.
    pause
    exit /b 1
)

cls >nul 2>&1
echo.
echo   +--------------------------------------------------------------------+
echo   ^|  Hostline Windows Setup                            v%HL_VERSION%  ^|
echo   ^|  Intelligent dependency check and local workspace setup            ^|
echo   +--------------------------------------------------------------------+
echo.
echo   This script inspects your OS, architecture, installed runtimes, and
echo   port ownership first. Working dependencies are left completely untouched.
echo.

:: ============================================================================
:: [1/7] Operating System & Architecture
:: ============================================================================
echo   [1/7] Operating system and architecture
echo   ----------------------------------------------------------------------
set "HL_OS_CAPTION=unknown"
set "HL_OS_BUILD=unknown"
set "HL_OS_SUPPORTED=0"
for /f "usebackq tokens=1,2,3 delims=|" %%a in (`powershell -NoProfile -Command "try { $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop; $b = [int]$os.BuildNumber; $c = [string]$os.Caption; $ok = (($c -match 'Windows 10' -and $b -ge 19045) -or ($c -match 'Windows 11' -and $b -ge 22000)); Write-Output ($c + '|' + $b + '|' + [int]$ok) } catch { exit 1 }" 2^>nul`) do (
    set "HL_OS_CAPTION=%%a"
    set "HL_OS_BUILD=%%b"
    set "HL_OS_SUPPORTED=%%c"
)
if not "%HL_OS_SUPPORTED%"=="1" (
    echo     [ERROR] Hostline requires Windows 10 22H2 (build 19045+^) or Windows 11.
    echo             Detected: %HL_OS_CAPTION% (Build %HL_OS_BUILD%^).
    echo             Recovery: Upgrade Windows or confirm PowerShell CIM access.
    echo.
    pause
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
    echo.
    pause
    exit /b 1
)

set "HL_ELEV=Standard user (recommended)"
net session >nul 2>&1 && set "HL_ELEV=Administrator (elevated; not required)"
if not defined LOCALAPPDATA (
    echo     [ERROR] LOCALAPPDATA is not defined. Cannot determine a safe per-user install path.
    pause
    exit /b 1
)

echo     System       : %HL_OS_CAPTION% (Build %HL_OS_BUILD%)
echo     Architecture : %HL_ARCH%
echo     Account      : %USERDOMAIN%\%USERNAME%
echo     Session mode : %HL_ELEV%
echo     Target path  : %HL_INSTALL_DIR%
echo.

:: ============================================================================
:: [2/7] Storage Volume Metadata (read-only)
:: ============================================================================
echo   [2/7] Storage volumes (metadata only - no personal files scanned)
echo   ----------------------------------------------------------------------
powershell -NoProfile -Command "try { $vols = Get-Volume -ErrorAction Stop | Where-Object { $_.DriveLetter -ne $null } | Sort-Object DriveLetter; if ($vols) { $vols | ForEach-Object { '    {0}:  {1,-16}  {2,-6}  {3,7:N1} GB total  {4,7:N1} GB free' -f $_.DriveLetter, $(if ($_.FileSystemLabel) { $_.FileSystemLabel } else { '(No Label)' }), $_.FileSystem, ($_.Size/1GB), ($_.SizeRemaining/1GB) } } else { Write-Output '    No drive-letter volumes reported.' } } catch { Write-Output '    Volume query unavailable under current PowerShell policy.' }" 2>nul
echo.

:: ============================================================================
:: [3/7] Intelligent Dependency & Version Detection
:: ============================================================================
echo   [3/7] Dependency inspection and version checks
echo   ----------------------------------------------------------------------
call :check_dep "Node.js"      "node"   "-v"        "required" "%HL_NODE_MIN%" "HL_NODE_STATUS" "HL_NODE_VER"
call :check_dep "winget"       "winget" "--version" "optional" ""             "HL_WINGET_STATUS" "HL_WINGET_VER"
call :check_dep "Git"          "git"    "--version" "optional" ""             "HL_GIT_STATUS" "HL_GIT_VER"
call :check_dep "PowerShell 7" "pwsh"   "--version" "optional" ""             "HL_PWSH_STATUS" "HL_PWSH_VER"
call :check_dep "VS Code"      "code"   "--version" "optional" ""             "HL_CODE_STATUS" "HL_CODE_VER"
call :check_dep "Docker"       "docker" "--version" "optional" ""             "HL_DOCKER_STATUS" "HL_DOCKER_VER"

set "HL_CHROME="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "HL_CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined HL_CHROME if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "HL_CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined HL_CHROME if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "HL_CHROME=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if defined HL_CHROME (
    echo     Google Chrome  : OK            %HL_CHROME%
) else (
    echo     Google Chrome  : OPTIONAL      default browser will be used
)
echo.

echo   Dependency policy:
echo     - Status OK dependencies are NEVER reinstalled, downgraded, or upgraded.
echo     - Optional tools are reported for visibility only and never auto-installed.
echo.

:: ============================================================================
:: [4/7] TCP Port Ownership Check
:: ============================================================================
echo   [4/7] Checking TCP port ownership (%HL_PORT%)
echo   ----------------------------------------------------------------------
:check_port_loop
set "HL_PORT_PID="
for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr /R /C:":%HL_PORT% " ^| findstr /I "LISTENING"') do (
    if not defined HL_PORT_PID set "HL_PORT_PID=%%p"
)

if defined HL_PORT_PID (
    set "HL_PORT_PROC=unknown process"
    for /f "tokens=1 delims=," %%n in ('tasklist /FI "PID eq %HL_PORT_PID%" /FO CSV /NH 2^>nul') do set "HL_PORT_PROC=%%~n"
    echo     [WARN] TCP port %HL_PORT% is already in use by !HL_PORT_PROC! (PID %HL_PORT_PID%^).
    echo            Hostline will NEVER terminate an existing process.
    if "%HL_DISCOVER_ONLY%"=="1" (
        echo.
        goto :discover_exit
    )
    echo.
    set "HL_NEW_PORT="
    set /p "HL_NEW_PORT=    Enter an alternate port (1024-65535) or press Enter to abort: "
    if "!HL_NEW_PORT!"=="" (
        echo.
        echo     Setup aborted cleanly. No files or services were modified.
        echo.
        pause
        exit /b 0
    )
    call :validate_port "!HL_NEW_PORT!"
    if errorlevel 1 (
        echo     [ERROR] Invalid port "!HL_NEW_PORT!". Please enter a number 1024-65535.
        echo.
        goto :check_port_loop
    )
    set "HL_PORT=!HL_NEW_PORT!"
    goto :check_port_loop
)
echo     [OK] No current listener was found on TCP port %HL_PORT%.
echo.

if "%HL_DISCOVER_ONLY%"=="1" goto :discover_exit

:: Refuse to write through a pre-existing junction/symlink in the app-owned path.
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; $baseItem=Get-Item -LiteralPath $env:LOCALAPPDATA -Force; if (($baseItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { exit 12 }; $base=[IO.Path]::GetFullPath($env:LOCALAPPDATA); $target=Join-Path $base 'Hostline'; if (-not [string]::Equals([IO.Path]::GetFullPath($env:HL_INSTALL_DIR),[IO.Path]::GetFullPath($target),[StringComparison]::OrdinalIgnoreCase)) { exit 10 }; $paths=@($target,(Join-Path $target 'bin'),(Join-Path $target 'config'),(Join-Path $target 'logs'),(Join-Path $target 'backups'),(Join-Path $target 'config\agent.json')); foreach($p in $paths){ if(Test-Path -LiteralPath $p){ $item=Get-Item -LiteralPath $p -Force; if(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){ exit 11 } } }; exit 0" >nul 2>&1
if errorlevel 1 (
    echo [ERROR] The Hostline target path contains an unsafe or redirected path.
    echo         No directories or configuration files were created.
    pause
    exit /b 1
)

:: ============================================================================
:: [5/7] Review Planned Actions & Request Permission
:: ============================================================================
echo   [5/7] Review planned changes before continuing
echo   ----------------------------------------------------------------------
if exist "%HL_CONFIG_FILE%" (
    echo     Existing config : FOUND         %HL_CONFIG_FILE% (will NOT be overwritten^)
) else (
    echo     Existing config : NONE          default loopback agent.json will be created
)
if "%HL_NODE_STATUS%"=="OK" (
    echo     Node.js action  : SKIP          v%HL_NODE_VER% already meets ^>= %HL_NODE_MIN%
) else if "%HL_NODE_STATUS%"=="INCOMPATIBLE" (
    echo     Node.js action  : NEEDS UPDATE  detected v%HL_NODE_VER% (requires ^>= %HL_NODE_MIN%^)
) else (
    echo     Node.js action  : MISSING       required to run agent/hostline-agent.mjs
)
echo.
echo     Directories     : %HL_INSTALL_DIR% (bin, config, logs, backups^)
echo     Install log     : %HL_LOG_DIR%\install-YYYYMMDD-HHMMSS.log
echo     Loopback URL    : http://%HL_HOST%:%HL_PORT%
echo     Remote tunnel   : DISABLED by default
echo     Existing procs  : Left completely untouched
echo     Personal files  : NONE scanned
echo.

:confirm_setup
set "HL_CONFIRM="
set /p "HL_CONFIRM=  Proceed with Hostline workspace setup? [yes/no]: "
if /i "!HL_CONFIRM!"=="yes" goto :do_setup
if /i "!HL_CONFIRM!"=="y" goto :do_setup
if /i "!HL_CONFIRM!"=="no" goto :cancelled
if /i "!HL_CONFIRM!"=="n" goto :cancelled
echo     Please type "yes" or "no".
goto :confirm_setup

:cancelled
echo.
echo   Setup cancelled. Zero files or system settings were modified.
echo.
pause
exit /b 0

:: ============================================================================
:: [6/7] Prepare Workspace, Initialize Log & Optional Required Dep Install
:: ============================================================================
:do_setup
echo.
echo   [6/7] Preparing Hostline workspace
echo   ----------------------------------------------------------------------
for %%d in ("%HL_INSTALL_DIR%" "%HL_BIN_DIR%" "%HL_CONFIG_DIR%" "%HL_LOG_DIR%" "%HL_BACKUP_DIR%") do (
    if not exist "%%~d" (
        mkdir "%%~d" 2>nul
        if errorlevel 1 (
            echo     [ERROR] Failed to create directory: %%~d
            pause
            exit /b 1
        )
        echo     Created  : %%~d
    ) else (
        echo     Exists   : %%~d
    )
)

for /f "usebackq tokens=*" %%t in (`powershell -NoProfile -Command "Get-Date -Format 'yyyyMMdd-HHmmss'" 2^>nul`) do set "HL_STAMP=%%t"
if not defined HL_STAMP set "HL_STAMP=manual"
set "HL_LOG_FILE=%HL_LOG_DIR%\install-%HL_STAMP%.log"
set "HL_LOGGING=1"
call :log "Hostline setup v%HL_VERSION% started on %HL_OS_CAPTION% (Build %HL_OS_BUILD%, %HL_ARCH%)"
call :log "Selected loopback endpoint: http://%HL_HOST%:%HL_PORT%"
call :log "Detected Node.js status=%HL_NODE_STATUS% version=%HL_NODE_VER% min=%HL_NODE_MIN%"

if not exist "%HL_CONFIG_FILE%" (
    powershell -NoProfile -Command "try { $ErrorActionPreference='Stop'; $cfg = [ordered]@{ schemaVersion = 1; bindHost = $env:HL_HOST; port = [int]$env:HL_PORT; tlsMode = 'loopback-http'; requireOriginMatch = $true; requireCsrfHeader = $true; remoteTunnel = @{ enabled = $false; provider = 'none' }; execution = @{ defaultTimeoutMs = 15000; maxRequestBodyBytes = 1048576; confirmOnWrite = $true; confirmOnDelete = $true; confirmOnExec = $true; confirmOnProcessTerminate = $true; maxOutputBytes = 65536; allowScriptHosts = $false; allowedExecutables = @() }; allowedRoots = @() }; $json = $cfg | ConvertTo-Json -Depth 5; $bytes = ([System.Text.UTF8Encoding]::new($false)).GetBytes($json + [Environment]::NewLine); $tmp = $env:HL_CONFIG_FILE + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'; $stream = [System.IO.File]::Open($tmp, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None); try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }; [System.IO.File]::Move($tmp, $env:HL_CONFIG_FILE); exit 0 } catch { if ($tmp -and (Test-Path -LiteralPath $tmp)) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }; exit 1 }" >nul 2>&1
    if errorlevel 1 (
        call :log "ERROR: Failed to write starter agent.json safely."
        echo     [ERROR] Could not create starter config safely. No existing config was overwritten.
        echo             Inspect %HL_INSTALL_DIR% and log file before retrying.
        pause
        exit /b 1
    )
    if exist "%HL_CONFIG_FILE%" (
        call :log "Created starter config: %HL_CONFIG_FILE%"
        echo     Created  : %HL_CONFIG_FILE%
    ) else (
        call :log "ERROR: agent.json verification failed."
        echo     [ERROR] Configuration file verification failed.
        pause
        exit /b 1
    )
) else (
    call :log "Preserved existing config: %HL_CONFIG_FILE%"
    echo     Kept     : %HL_CONFIG_FILE%
)
echo.

:: Install ONLY missing/incompatible required dependency (Node.js LTS >= 20.0.0)
if not "%HL_NODE_STATUS%"=="OK" (
    echo   Required dependency check: Node.js ^>= %HL_NODE_MIN% is %HL_NODE_STATUS%.
    if not "%HL_WINGET_STATUS%"=="OK" (
        call :log "WARN: winget not available; manual Node.js LTS installation required."
        echo     [WARN] winget is not available on this machine.
        echo            Recovery: Install Node.js 20+ LTS manually from https://nodejs.org/
        echo            then re-run hostline-setup.bat to verify.
        echo.
    ) else (
        echo     Command that will run if you approve:
        echo       winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
        echo.
        set "HL_DEP_CONFIRM="
        set /p "HL_DEP_CONFIRM=  Install Node.js LTS now via winget? [yes/no]: "
        if /i "!HL_DEP_CONFIRM!"=="yes" (
            call :install_node_lts
        ) else if /i "!HL_DEP_CONFIRM!"=="y" (
            call :install_node_lts
        ) else (
            call :log "User skipped Node.js LTS installation."
            echo     Skipped Node.js installation. You can install it later from https://nodejs.org/
            echo.
        )
    )
) else (
    call :log "Node.js v%HL_NODE_VER% already satisfies >= %HL_NODE_MIN%; no change made."
)

:: ============================================================================
:: [7/7] Final Verification & Next Steps
:: ============================================================================
echo   [7/7] Verification and next steps
echo   ----------------------------------------------------------------------
:: Harden per-user directory ACLs so other local accounts cannot read Hostline state/logs
icacls "%HL_INSTALL_DIR%" /inheritance:r /grant:r "%USERDOMAIN%\%USERNAME%:(OI)(CI)(F)" >nul 2>&1
if errorlevel 1 (
    call :log "WARN: icacls ACL hardening returned non-zero for %HL_INSTALL_DIR%."
    echo     [WARN] Could not apply restrictive ACLs automatically on %HL_INSTALL_DIR%.
) else (
    call :log "Applied restrictive owner-only ACLs to %HL_INSTALL_DIR%."
    echo     ACL hardened   : %HL_INSTALL_DIR% (owner-only full control)
)
call :log "Setup completed with Node.js status=%HL_NODE_STATUS% version=%HL_NODE_VER%"
echo     Node.js status : %HL_NODE_STATUS% (%HL_NODE_VER%)
echo     Config file    : %HL_CONFIG_FILE%
echo     Install log    : %HL_LOG_FILE%
echo.
echo   +--------------------------------------------------------------------+
echo   ^|  PREVIEW RELEASE NOTICE                                            ^|
echo   +--------------------------------------------------------------------+
echo   This preview script prepares the local Hostline workspace and checks
echo   required runtimes. It does not bundle a signed native Windows binary.
echo.
echo   To run the local Hostline MCP agent from the repository:
echo     1. Open a terminal in the cloned Hostline directory
echo     2. Run: npm run agent
echo     3. Open %LOCALAPPDATA%\Hostline\runtime-credentials.json
echo     4. Paste the operatorToken and csrfToken into the /live dashboard
echo.
echo   Lifecycle helper (Windows start/stop/restart/optional logon task):
echo     powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action status
echo.
echo   Rollback / uninstall: run hostline-uninstall.bat (never removes Node.js or user projects).
echo.
pause
endlocal
exit /b 0

:discover_exit
echo   +--------------------------------------------------------------------+
echo   ^|  Discovery Complete (read-only mode)                               ^|
echo   +--------------------------------------------------------------------+
echo   No directories, logs, files, or dependencies were modified.
echo.
pause
endlocal
exit /b 0

:: ============================================================================
:: Helper Subroutines
:: ============================================================================
:install_node_lts
call :log "Starting winget installation of OpenJS.NodeJS.LTS"
echo     Installing OpenJS.NodeJS.LTS...
winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements >> "%HL_LOG_FILE%" 2>&1
if errorlevel 1 (
    call :log "ERROR: winget install OpenJS.NodeJS.LTS failed."
    echo     [ERROR] Node.js installation failed. Inspect log: %HL_LOG_FILE%
    echo             Recovery: Install Node.js 20+ LTS from https://nodejs.org/ and re-run setup.
    echo.
    exit /b 1
)
:: Refresh PATH in current cmd session so verification finds the newly installed binary
for /f "usebackq tokens=*" %%p in (`powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')" 2^>nul`) do set "PATH=%%p"
call :check_dep "Node.js" "node" "-v" "required" "%HL_NODE_MIN%" "HL_NODE_STATUS" "HL_NODE_VER"
if "%HL_NODE_STATUS%"=="OK" (
    call :log "Verified Node.js v%HL_NODE_VER% after installation."
    echo     [OK] Verified Node.js v%HL_NODE_VER%.
) else (
    call :log "WARN: Post-install Node.js verification returned status=%HL_NODE_STATUS% ver=%HL_NODE_VER%."
    echo     [WARN] Node.js installed, but this shell could not yet verify v%HL_NODE_MIN%+.
    echo            Recovery: Close and reopen your terminal, then run "node -v".
)
echo.
exit /b 0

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
        set "%D_STATUS_VAR%=MISSING"
    ) else (
        echo     !D_PAD! : OPTIONAL      (not installed^)
        set "%D_STATUS_VAR%=MISSING"
    )
    set "%D_VER_VAR%=none"
    exit /b 0
)
set "D_RAW="
for /f "usebackq tokens=*" %%v in (`%D_CMD% %D_ARG% 2^>^&1`) do (
    if not defined D_RAW set "D_RAW=%%v"
)
if not defined D_RAW set "D_RAW=unknown"
set "D_PARSED=unknown"
for /f "usebackq tokens=*" %%p in (`powershell -NoProfile -Command "$m=[regex]::Match($env:D_RAW,'\d+\.\d+(?:\.\d+)?'); if($m.Success){$m.Value}else{'unknown'}" 2^>nul`) do set "D_PARSED=%%p"
if "%D_MIN%"=="" (
    echo     !D_PAD! : OK            !D_PARSED!
    set "%D_STATUS_VAR%=OK"
    set "%D_VER_VAR%=!D_PARSED!"
    exit /b 0
)
set "D_OK=0"
powershell -NoProfile -Command "try { $v=[version](($env:D_PARSED -split '\.' | Select-Object -First 3) -join '.'); if($v.Build -lt 0){$v=[version]($v.ToString()+'.0')}; $m=[version]$env:D_MIN; if($v -ge $m){exit 0}else{exit 1} } catch { exit 1 }" >nul 2>&1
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
    for /f "usebackq tokens=*" %%d in (`powershell -NoProfile -Command "Get-Date -Format 'yyyy-MM-ddTHH:mm:ssK'" 2^>nul`) do set "L_TS=%%d"
    echo [!L_TS!] %~1>> "%HL_LOG_FILE%" 2>nul
)
exit /b 0

:validate_port
set "P_RAW=%~1"
if not defined P_RAW exit /b 1
powershell -NoProfile -Command "$p=0; if (($env:P_RAW -cmatch '^[0-9]{1,5}$') -and [int]::TryParse($env:P_RAW,[ref]$p) -and $p -ge 1024 -and $p -le 65535) { exit 0 } else { exit 1 }" >nul 2>&1
if errorlevel 1 exit /b 1
exit /b 0
