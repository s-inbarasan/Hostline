@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul 2>&1
title Hostline Setup (v0.4.2-preview)

:: ============================================================================
:: Hostline Local Agent Bootstrapper for Windows
:: Website  : https://hostline.dev
:: Version  : 0.4.2-preview
:: Default  : http://127.0.0.1:48721 (loopback-only)
::
:: Safety guarantees:
::   - Never crawls personal folders (Documents, Desktop, Downloads, etc.)
::   - Never terminates existing processes or unrelated Windows services
::   - Never modifies firewall rules, Defender settings, or remote tunnels
::   - Never overwrites an existing agent.json configuration file
::   - Requires explicit user confirmation before writing any files
::
:: Usage:
::   hostline-setup.bat                  Interactive discovery & preview setup
::   hostline-setup.bat --discover-only  Inspect system & exit with no changes
::   hostline-setup.bat --port 48722     Use a custom loopback port (1024-65535)
::   hostline-setup.bat --help           Display this usage guide
:: ============================================================================

set "HL_VERSION=0.4.2-preview"
set "HL_HOST=127.0.0.1"
set "HL_PORT=48721"
set "HL_DISCOVER_ONLY=0"
set "HL_INSTALL_DIR=%LOCALAPPDATA%\Hostline"
set "HL_BIN_DIR=%LOCALAPPDATA%\Hostline\bin"
set "HL_CONFIG_DIR=%LOCALAPPDATA%\Hostline\config"
set "HL_CONFIG_FILE=%LOCALAPPDATA%\Hostline\config\agent.json"
set "HL_LOG_DIR=%LOCALAPPDATA%\Hostline\logs"
set "HL_BACKUP_DIR=%LOCALAPPDATA%\Hostline\backups"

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
echo   Hostline Windows Bootstrapper (v%HL_VERSION%)
echo   ----------------------------------------------------------------------
echo   Usage:
echo     %~nx0                  Interactive discovery and preview setup
echo     %~nx0 --discover-only  Run read-only discovery with no disk writes
echo     %~nx0 --port ^<num^>     Specify loopback port (default: 48721)
echo     %~nx0 --help           Show this help message
echo.
exit /b 0

:args_done
:: Validate numeric port range (1024..65535)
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
echo   ^|  Local-first desktop orchestration bootstrapper                    ^|
echo   +--------------------------------------------------------------------+
echo.
echo   This script inspects your workstation, shows every planned change,
echo   and asks for explicit confirmation before writing any files.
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
    echo     [ERROR] Hostline preview requires Windows 10 22H2 (build 19045+) or Windows 11.
    echo             Detected: %HL_OS_CAPTION% (Build %HL_OS_BUILD%).
    echo             OS detection failed or this Windows version is unsupported.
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
    echo     Hostline requires 64-bit Windows 10 (22H2+) or Windows 11.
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
:: [2/7] Storage Volume Metadata (read-only, zero personal file crawling)
:: ============================================================================
echo   [2/7] Storage volumes (metadata only - no personal files scanned)
echo   ----------------------------------------------------------------------
powershell -NoProfile -Command "try { $vols = Get-Volume -ErrorAction Stop | Where-Object { $_.DriveLetter -ne $null } | Sort-Object DriveLetter; if ($vols) { $vols | ForEach-Object { '    {0}:  {1,-16}  {2,-6}  {3,7:N1} GB total  {4,7:N1} GB free' -f $_.DriveLetter, $(if ($_.FileSystemLabel) { $_.FileSystemLabel } else { '(No Label)' }), $_.FileSystem, ($_.Size/1GB), ($_.SizeRemaining/1GB) } } else { Write-Output '    No drive-letter volumes reported.' } } catch { Write-Output '    Volume query unavailable under current PowerShell policy.' }" 2>nul
echo.

:: ============================================================================
:: [3/7] Installed Runtimes & Tools
:: ============================================================================
echo   [3/7] Detected developer tools and browser
echo   ----------------------------------------------------------------------
call :check_cmd "Node.js"      "node"    "-v"           "recommended"
call :check_cmd "Git"          "git"     "--version"    "optional"
call :check_cmd "PowerShell 7" "pwsh"    "--version"    "optional"
call :check_cmd "winget"       "winget"  "--version"    "optional"
call :check_cmd "VS Code"      "code"    "--version"    "optional"
call :check_cmd "Docker"       "docker"  "--version"    "optional"

set "HL_CHROME="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "HL_CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined HL_CHROME if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "HL_CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined HL_CHROME if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "HL_CHROME=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if defined HL_CHROME (
    echo     Google Chrome  : FOUND     %HL_CHROME%
) else (
    echo     Google Chrome  : MISSING   default browser will be used
)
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
:: [5/7] Existing Installation Check & Planned Changes Summary
:: ============================================================================
echo   [5/7] Review planned changes before continuing
echo   ----------------------------------------------------------------------
if exist "%HL_CONFIG_FILE%" (
    echo     Existing config : FOUND     %HL_CONFIG_FILE% (will NOT be overwritten^)
) else (
    echo     Existing config : NONE      a default loopback config will be created
)
echo.
echo     Directories to prepare : %HL_INSTALL_DIR%
echo                              (bin, config, logs, backups^)
echo     Planned agent URL       : http://%HL_HOST%:%HL_PORT% (not active in preview)
echo     Network binding        : Loopback only (127.0.0.1^)
echo     Remote tunnel          : DISABLED by default
echo     Initial allowed roots  : NONE (0 directories exposed^)
echo     Secret storage         : Not provisioned in this preview
echo     Existing services      : Left completely untouched
echo     Personal files scanned : NONE
echo.

:confirm_setup
set "HL_CONFIRM="
set /p "HL_CONFIRM=  Proceed with Hostline directory setup? [yes/no]: "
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
:: [6/7] Prepare Folders & Starter Configuration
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

if not exist "%HL_CONFIG_FILE%" (
    powershell -NoProfile -Command "try { $ErrorActionPreference='Stop'; $cfg = [ordered]@{ schemaVersion = 1; bindHost = $env:HL_HOST; port = [int]$env:HL_PORT; tlsMode = 'loopback-http'; requireOriginMatch = $true; requireCsrfHeader = $true; remoteTunnel = @{ enabled = $false; provider = 'none' }; execution = @{ defaultTimeoutMs = 30000; maxRequestBodyBytes = 2097152; confirmOnDelete = $true; confirmOnProcessTerminate = $true }; allowedRoots = @() }; $json = $cfg | ConvertTo-Json -Depth 5; $bytes = ([System.Text.UTF8Encoding]::new($false)).GetBytes($json + [Environment]::NewLine); $tmp = $env:HL_CONFIG_FILE + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'; $stream = [System.IO.File]::Open($tmp, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None); try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }; [System.IO.File]::Move($tmp, $env:HL_CONFIG_FILE); exit 0 } catch { if ($tmp -and (Test-Path -LiteralPath $tmp)) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }; exit 1 }" >nul 2>&1
    if errorlevel 1 (
        echo     [ERROR] Could not create starter config safely. No existing config was overwritten.
        echo             Directories may have been created; inspect %HL_INSTALL_DIR% before retrying.
        pause
        exit /b 1
    )
    if exist "%HL_CONFIG_FILE%" (
        echo     Created  : %HL_CONFIG_FILE%
    ) else (
        echo     [ERROR] Configuration file verification failed.
        pause
        exit /b 1
    )
) else (
    echo     Kept     : %HL_CONFIG_FILE%
)
echo.

echo   +--------------------------------------------------------------------+
echo   ^|  PREVIEW RELEASE NOTICE                                            ^|
echo   +--------------------------------------------------------------------+
echo   This preview bootstrapper does not include or install a native agent binary.
echo.
echo   Native agent installation, checksum verification, service startup,
echo   and dashboard launch are not implemented in this preview release.
echo   Do not treat the prepared workspace as a working Hostline installation.
echo.

:: ============================================================================
:: [7/7] Native Agent Availability
:: ============================================================================
echo   [7/7] Native agent availability
echo   ----------------------------------------------------------------------
echo     [INFO] This is a discovery/setup preview only.
echo     No native agent binary is bundled or installed by this script.
echo     No dashboard server is started and no Desktop shortcut is created.
echo     The URL below remains unavailable until a signed agent release
echo     is installed and its health endpoint passes verification.

:finish
echo.
echo   +--------------------------------------------------------------------+
echo   ^|  Preview Workspace Prepared                                       ^|
echo   +--------------------------------------------------------------------+
echo     Workspace : %HL_INSTALL_DIR%
echo     Config    : %HL_CONFIG_FILE%
echo     Agent     : NOT INSTALLED
echo     Dashboard : NOT RUNNING
echo     Uninstall : Run hostline-uninstall.bat to remove preview files
echo.
pause
endlocal
exit /b 0

:discover_exit
echo   +--------------------------------------------------------------------+
echo   ^|  Discovery Complete (read-only mode)                               ^|
echo   +--------------------------------------------------------------------+
echo   No directories, files, or settings were created or modified.
echo.
pause
endlocal
exit /b 0

:: ============================================================================
:: Helper Subroutines
:: ============================================================================
:check_cmd
set "LBL=%~1"
set "CMD=%~2"
set "ARG=%~3"
set "REQ=%~4"
set "PAD=%LBL%                "
set "PAD=!PAD:~0,14!"
where %CMD% >nul 2>&1
if errorlevel 1 (
    echo     !PAD! : MISSING   (%REQ%^)
    exit /b 0
)
set "VER_STR=installed"
for /f "usebackq tokens=*" %%v in (`%CMD% %ARG% 2^>^&1`) do (
    if "!VER_STR!"=="installed" set "VER_STR=%%v"
)
echo     !PAD! : FOUND     !VER_STR!
exit /b 0

:validate_port
set "P_RAW=%~1"
if not defined P_RAW exit /b 1
powershell -NoProfile -Command "$p=0; if (($env:P_RAW -cmatch '^[0-9]{1,5}$') -and [int]::TryParse($env:P_RAW,[ref]$p) -and $p -ge 1024 -and $p -le 65535) { exit 0 } else { exit 1 }" >nul 2>&1
if errorlevel 1 exit /b 1
exit /b 0
