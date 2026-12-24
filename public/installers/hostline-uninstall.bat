@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul 2>&1
title Hostline Uninstaller (v0.5.0)

:: ============================================================================
:: Hostline Safe Adaptive Uninstaller
:: - Discovers Hostline dynamically across all 4 per-user candidate roots
::   (LocalAppData -> AppData -> UserProfile -> Documents) or --data-dir "<path>".
:: - Rejects ambiguity when multiple installations exist, rejects reparse points,
::   and stops only the verified Hostline agent PID.
:: - Preserves user configuration, DPAPI vault, logs, audit history, and backups
::   BY DEFAULT; deleting user data requires a separate explicit confirmation.
:: ============================================================================

set "HL_TARGET_ARG="
set "HL_INSTALL_DIR="

:parse_args
if "%~1"=="" goto :args_done
if /i "%~1"=="--data-dir" (
    if "%~2"=="" (
        echo [ERROR] Missing path after --data-dir.
        pause
        exit /b 1
    )
    set "HL_TARGET_ARG=%~2"
    shift
    shift
    goto :parse_args
)
if /i "%~1"=="--help" (
    echo Usage: %~nx0 [--data-dir ^<path^>]
    exit /b 0
)
shift
goto :parse_args

:args_done
where powershell.exe >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Windows PowerShell (powershell.exe^) is required to run Hostline Uninstaller safely.
    pause
    exit /b 1
)

:: Discover and validate the active installation path
set "HL_DISC_STATUS="
set "HL_DISC_DETAIL="
for /f "usebackq tokens=1,2,3 delims=|" %%a in (`powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $ErrorActionPreference='Stop'; function N([string]$p){ if([string]::IsNullOrWhiteSpace($p)){ return $null }; $f=[IO.Path]::GetFullPath($p); if($f.Length -gt 3){ return $f.TrimEnd('\','/') }; return $f }; function HasRP([string]$p){ if(-not $p -or -not (Test-Path -LiteralPath $p)){ return $false }; return (((Get-Item -LiteralPath $p -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) }; $blocked=@($env:TEMP,$env:TMP,$env:ProgramFiles,${env:ProgramFiles(x86)},$env:ProgramData,$env:SystemRoot) | ForEach-Object { N $_ } | Where-Object { $_ }; function IsBlocked([string]$p){ foreach($b in $blocked){ if([string]::Equals($p,$b,[StringComparison]::OrdinalIgnoreCase) -or $p.StartsWith(($b+'\'),[StringComparison]::OrdinalIgnoreCase)){ return $true } }; return $false }; $docsRaw=if($env:HL_DOCUMENTS_DIR){$env:HL_DOCUMENTS_DIR}else{[Environment]::GetFolderPath('MyDocuments')}; $allowed=@($env:LOCALAPPDATA,$env:APPDATA,$env:USERPROFILE,$docsRaw) | ForEach-Object { N $_ } | Where-Object { $_ } | ForEach-Object { Join-Path $_ 'Hostline' }; $markers=@('install-state.json','source','config\agent.json','config\vault.dpapi.json','vault.dpapi.json','state.json','audit.jsonl','logs','backups','hostline-controller.bat'); if($env:HL_TARGET_ARG){ $t=N $env:HL_TARGET_ARG; if(-not $t -or (IsBlocked $t)){ Write-Output 'ERR|Target path is empty or blocked system directory|'; exit 0 }; if(-not ($allowed | Where-Object { [string]::Equals($_,$t,[StringComparison]::OrdinalIgnoreCase) })){ Write-Output 'ERR|Target path is not a recognized per-user Hostline root|'; exit 0 }; if(-not (Test-Path -LiteralPath $t -PathType Container)){ Write-Output ('NONE|' + $t + '|'); exit 0 }; if(HasRP $t){ Write-Output ('ERR|Target is a reparse point|' + $t); exit 0 }; Write-Output ('OK|' + $t + '|explicit'); exit 0 }; $seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase); $found=@(); foreach($cand in $allowed){ if(-not $seen.Add($cand)){ continue }; if(IsBlocked $cand){ continue }; if(-not (Test-Path -LiteralPath $cand -PathType Container)){ continue }; if(HasRP $cand){ Write-Output ('ERR|Reparse point detected at candidate|' + $cand); exit 0 }; foreach($m in $markers){ if(Test-Path -LiteralPath (Join-Path $cand $m)){ $found+=$cand; break } } }; if($found.Count -gt 1){ Write-Output ('AMBIG|' + ($found -join '; ') + '|'); exit 0 }; if($found.Count -eq 0){ Write-Output 'NONE|No Hostline installation found|'; exit 0 }; Write-Output ('OK|' + $found[0] + '|discovered')" 2^>nul`) do (
    set "HL_DISC_STATUS=%%a"
    set "HL_INSTALL_DIR=%%b"
    set "HL_DISC_DETAIL=%%c"
)

if "%HL_DISC_STATUS%"=="NONE" (
    echo.
    echo   No Hostline installation was found across LocalAppData, AppData,
    echo   UserProfile, or Documents. Nothing to remove.
    echo.
    pause
    exit /b 0
)
if "%HL_DISC_STATUS%"=="AMBIG" (
    echo.
    echo   [ERROR] Multiple Hostline installations detected:
    echo           %HL_INSTALL_DIR%
    echo           Pass --data-dir "<exact-path>" to specify which installation to remove.
    echo.
    pause
    exit /b 1
)
if not "%HL_DISC_STATUS%"=="OK" (
    echo.
    echo   [ERROR] Install path validation failed: %HL_INSTALL_DIR%
    echo           Nothing was removed. Inspect the path manually.
    echo.
    pause
    exit /b 1
)

echo.
echo   +--------------------------------------------------------------------+
echo   ^|  Hostline Safe Uninstaller                                v0.5.0  ^|
echo   +--------------------------------------------------------------------+
echo.
echo   Target folder  : %HL_INSTALL_DIR%
echo   App artifacts  : source\, tmp\, agent.pid, hostline-controller.bat, hostline.ico
echo   Desktop link   : Hostline.lnk (removed only if pointing to this Hostline folder^)
echo   Scheduled task : HostlineAgent (removed only if registered^)
echo.
echo   Data preservation:
echo     - User config, DPAPI vault, logs, audit history, and backups are PRESERVED
echo       by default (config\, vault.dpapi.json, logs\, audit.jsonl, backups\, state.json^).
echo     - Only after removing the application will a separate prompt ask whether
echo       you also want to delete saved user data.
echo     - Node.js, Bun, Git, user projects, and unrelated processes are untouched.
echo.

:confirm_app_remove
set "HL_CONFIRM_APP="
set /p "HL_CONFIRM_APP=  Uninstall Hostline application files from %HL_INSTALL_DIR% (preserving user data)? [yes/no]: "
if /i "%HL_CONFIRM_APP%"=="yes" goto :do_app_uninstall
if /i "%HL_CONFIRM_APP%"=="y" goto :do_app_uninstall
if /i "%HL_CONFIRM_APP%"=="no" goto :cancelled
if /i "%HL_CONFIRM_APP%"=="n" goto :cancelled
echo   Please type "yes" or "no".
goto :confirm_app_remove

:cancelled
echo.
echo   Uninstall cancelled. No files or settings were modified.
echo.
pause
endlocal
exit /b 0

:do_app_uninstall
echo.
echo   Stopping verified Hostline agent if running...
if exist "%HL_INSTALL_DIR%\source\agent\hostline-lifecycle.ps1" (
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%HL_INSTALL_DIR%\source\agent\hostline-lifecycle.ps1" -Action stop -DataDir "%HL_INSTALL_DIR%" >nul 2>&1
) else (
    powershell.exe -NoProfile -Command "$pidFile=Join-Path $env:HL_INSTALL_DIR 'agent.pid'; if(Test-Path -LiteralPath $pidFile){ $p=0; $raw=Get-Content -LiteralPath $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1; if([int]::TryParse([string]$raw,[ref]$p) -and $p -gt 0){ $pr=Get-CimInstance Win32_Process -Filter ('ProcessId='+$p) -ErrorAction SilentlyContinue; if($pr -and $pr.CommandLine -match 'hostline-agent\.mjs'){ Stop-Process -Id $p -Force -ErrorAction SilentlyContinue } }; Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue }" >nul 2>&1
)

echo   Removing Hostline application files (without following reparse points^)...
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; $root=[IO.Path]::GetFullPath($env:HL_INSTALL_DIR); $rItem=Get-Item -LiteralPath $root -Force; if(($rItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){ throw 'Install root is a reparse point.' }; foreach($dirName in @('source','tmp')){ $sub=Join-Path $root $dirName; if(Test-Path -LiteralPath $sub){ $it=Get-Item -LiteralPath $sub -Force; if(($it.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){ throw ('Refusing to remove reparse point: ' + $sub) }; $links=Get-ChildItem -LiteralPath $sub -Force -Recurse -ErrorAction Stop | Where-Object { ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 }; if($links){ throw ('Reparse-point entries found inside ' + $sub) }; Remove-Item -LiteralPath $sub -Recurse -Force -ErrorAction Stop } }; foreach($fileName in @('agent.pid','hostline-controller.bat','hostline.ico')){ $fp=Join-Path $root $fileName; if(Test-Path -LiteralPath $fp){ Remove-Item -LiteralPath $fp -Force -ErrorAction Stop } }; exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }"
if errorlevel 1 (
    echo   [ERROR] Application file removal failed or encountered a reparse point.
    echo           Inspect %HL_INSTALL_DIR% manually before retrying.
    pause
    exit /b 1
)
echo   [OK] Removed application directories (source\, tmp\^) and controller files.

:: Remove optional per-user HostlineAgent scheduled task only if registered
powershell.exe -NoProfile -Command "try { if (Get-ScheduledTask -TaskName 'HostlineAgent' -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName 'HostlineAgent' -Confirm:$false; exit 0 } else { exit 2 } } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 (
    echo   [OK] Removed scheduled task HostlineAgent.
) else if errorlevel 2 (
    echo   [OK] Scheduled task HostlineAgent was not registered.
)

:: Remove verified Desktop shortcut pointing to this Hostline installation
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $desktop=[Environment]::GetFolderPath('Desktop'); $lnk=Join-Path $desktop 'Hostline.lnk'; if(-not (Test-Path -LiteralPath $lnk)){ exit 2 }; $ws=New-Object -ComObject WScript.Shell; $s=$ws.CreateShortcut($lnk); $tp=([string]$s.TargetPath).ToLowerInvariant(); $args=([string]$s.Arguments).ToLowerInvariant(); $rootLower=$env:HL_INSTALL_DIR.ToLowerInvariant(); if(($tp -eq 'http://127.0.0.1:48721') -or ($tp.StartsWith($rootLower) -and $tp.EndsWith('hostline-controller.bat')) -or $args.Contains($rootLower)){ Remove-Item -LiteralPath $lnk -Force -ErrorAction Stop; exit 0 }; exit 3 } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 (
    echo   [OK] Removed verified Desktop shortcut Hostline.lnk.
) else if errorlevel 3 (
    echo   [INFO] Kept Desktop Hostline.lnk (targets another path^).
)

echo.
echo   Preserved user data inside %HL_INSTALL_DIR%:
echo     config\, vault.dpapi.json, logs\, audit.jsonl, backups\, state.json
echo.

:confirm_data_purge
set "HL_PURGE_DATA="
set /p "HL_PURGE_DATA=  Also permanently delete ALL preserved user data (config, DPAPI vault, logs, backups)? [yes/no]: "
if /i "%HL_PURGE_DATA%"=="no" goto :done_preserved
if /i "%HL_PURGE_DATA%"=="n" goto :done_preserved
if /i "%HL_PURGE_DATA%"=="yes" goto :do_data_purge
if /i "%HL_PURGE_DATA%"=="y" goto :do_data_purge
echo   Please type "yes" or "no".
goto :confirm_data_purge

:done_preserved
echo.
echo   Hostline application uninstalled cleanly. User data and vault were preserved.
echo   Node.js, user projects, and unrelated processes were left untouched.
echo.
pause
endlocal
exit /b 0

:do_data_purge
echo.
echo   Removing preserved user data directories and vault files...
powershell.exe -NoProfile -Command "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); try { $ErrorActionPreference='Stop'; $root=[IO.Path]::GetFullPath($env:HL_INSTALL_DIR); if(Test-Path -LiteralPath $root){ $links=Get-ChildItem -LiteralPath $root -Force -Recurse -ErrorAction Stop | Where-Object { ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 }; if($links){ throw 'Reparse points found inside Hostline folder; refusing data purge.' }; foreach($sub in @('config','logs','backups')){ $p=Join-Path $root $sub; if(Test-Path -LiteralPath $p){ Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction Stop } }; foreach($f in @('vault.dpapi.json','state.json','inventory-cache.json','install-state.json','audit.jsonl','runtime-credentials.json')){ $fp=Join-Path $root $f; if(Test-Path -LiteralPath $fp){ Remove-Item -LiteralPath $fp -Force -ErrorAction Stop } } }; Write-Output 'OK'; exit 0 } catch { Write-Error $_.Exception.Message; exit 1 }"
if errorlevel 1 (
    echo   [ERROR] Some user data files could not be removed automatically.
    pause
    exit /b 1
)
echo   [OK] User data and vault files removed from %HL_INSTALL_DIR%.
echo.
pause
endlocal
exit /b 0
