@echo off
setlocal EnableExtensions
chcp 65001 >nul 2>&1
title Hostline Uninstaller (v0.5.0)

if not defined LOCALAPPDATA (
    echo [ERROR] LOCALAPPDATA is not defined. Refusing to guess an uninstall path.
    pause
    exit /b 1
)

set "HL_INSTALL_DIR=%LOCALAPPDATA%\Hostline"
set "HL_SHORTCUT=%USERPROFILE%\Desktop\Hostline.lnk"

echo.
echo   +--------------------------------------------------------------------+
echo   ^|  Hostline Uninstaller                                     v0.5.0  ^|
echo   +--------------------------------------------------------------------+
echo.
echo   Target folder : %HL_INSTALL_DIR%
echo     Includes    : source\, config\, logs\, backups\, tmp\
echo   Task          : HostlineAgent (removed only if registered)
echo   Shortcut      : %HL_SHORTCUT% (removed only if targeting Hostline)
echo.
echo   Safety checks:
echo     - The target must resolve to exactly %%LOCALAPPDATA%%\Hostline.
echo     - Reparse-point folders are not followed or recursively removed.
echo     - Node.js, winget, Git, user projects, and unrelated processes or
echo       services are never stopped or modified.
echo     - To keep your config, backups, or logs, copy them elsewhere before
echo       confirming removal.
echo.

:: Validate the target path before asking for destructive confirmation.
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $baseItem=Get-Item -LiteralPath $env:LOCALAPPDATA -Force; if (($baseItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { exit 12 }; $target=[IO.Path]::GetFullPath($env:HL_INSTALL_DIR).TrimEnd('\'); $expected=[IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'Hostline')).TrimEnd('\'); if (-not [string]::Equals($target,$expected,[StringComparison]::OrdinalIgnoreCase)) { exit 10 }; if (Test-Path -LiteralPath $target) { $item=Get-Item -LiteralPath $target -Force; if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { exit 11 } }; exit 0" >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Install path validation failed or the target is a reparse point.
    echo         Nothing was removed. Inspect the path manually before retrying.
    pause
    exit /b 1
)

:confirm_uninstall
set "HL_CONFIRM="
set /p "HL_CONFIRM=  Remove %HL_INSTALL_DIR% (source, config, logs, backups)? [yes/no]: "
if /i "%HL_CONFIRM%"=="yes" goto :do_uninstall
if /i "%HL_CONFIRM%"=="y" goto :do_uninstall
if /i "%HL_CONFIRM%"=="no" goto :cancelled
if /i "%HL_CONFIRM%"=="n" goto :cancelled
echo   Please type "yes" or "no".
goto :confirm_uninstall

:cancelled
echo.
echo   Uninstall cancelled. No files or settings were modified.
echo.
pause
endlocal
exit /b 0

:do_uninstall
echo.
echo   Removing validated Hostline installation artifacts...

:: Do not recurse through junctions/symlinks inside the installation directory.
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $target=[IO.Path]::GetFullPath($env:HL_INSTALL_DIR); if (Test-Path -LiteralPath $target) { $links=Get-ChildItem -LiteralPath $target -Force -Recurse -ErrorAction Stop | Where-Object { ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 }; if ($links) { throw 'Reparse-point entries exist; refusing recursive removal.' }; Remove-Item -LiteralPath $target -Recurse -Force -ErrorAction Stop }" >nul 2>&1
if errorlevel 1 (
    echo   [ERROR] Folder removal failed or contained a reparse point.
    echo           No task or shortcut was removed. Inspect %HL_INSTALL_DIR% manually.
    pause
    exit /b 1
)
echo   Removed : %HL_INSTALL_DIR%

:: Remove optional per-user HostlineAgent scheduled task only if registered
powershell.exe -NoProfile -Command "try { if (Get-ScheduledTask -TaskName 'HostlineAgent' -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName 'HostlineAgent' -Confirm:$false; exit 0 } else { exit 2 } } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 (
    echo   Removed : Scheduled task HostlineAgent
) else if errorlevel 2 (
    echo   Absent  : Scheduled task HostlineAgent
) else (
    echo   Kept    : Could not inspect scheduled task HostlineAgent
)

:: Remove only the exact legacy shortcut targeting Hostline's default loopback URL.
if exist "%HL_SHORTCUT%" (
    powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $ws=New-Object -ComObject WScript.Shell; $s=$ws.CreateShortcut($env:HL_SHORTCUT); if ($s.TargetPath -eq 'http://127.0.0.1:48721') { Remove-Item -LiteralPath $env:HL_SHORTCUT -Force; exit 0 } else { exit 3 }" >nul 2>&1
    if errorlevel 1 (
        echo   Kept    : %HL_SHORTCUT% (not verified as a Hostline shortcut)
    ) else (
        echo   Removed : %HL_SHORTCUT%
    )
) else (
    echo   Absent  : %HL_SHORTCUT%
)

echo.
echo   Hostline removal finished.
echo   Node.js, user projects, and unrelated processes were left untouched.
echo.
pause
endlocal
exit /b 0
