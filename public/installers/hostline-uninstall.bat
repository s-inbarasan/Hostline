@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul 2>&1
title Hostline Uninstaller

set "HL_INSTALL_DIR=%LOCALAPPDATA%\Hostline"
set "HL_SHORTCUT=%USERPROFILE%\Desktop\Hostline.lnk"

echo.
echo   +--------------------------------------------------------------------+
echo   ^|  Hostline Uninstaller                                              ^|
echo   +--------------------------------------------------------------------+
echo.
echo   Target folder : %HL_INSTALL_DIR%
echo   Shortcut      : %HL_SHORTCUT%
echo.
echo   Safety guarantee:
echo     This script only removes Hostline files under %%LOCALAPPDATA%%\Hostline
echo     and the optional Desktop shortcut. User project directories and
echo     unrelated Windows services are never modified.
echo.

:confirm_uninstall
set "HL_CONFIRM="
set /p "HL_CONFIRM=  Remove Hostline local installation and shortcut? [yes/no]: "
if /i "!HL_CONFIRM!"=="yes" goto :do_uninstall
if /i "!HL_CONFIRM!"=="y" goto :do_uninstall
if /i "!HL_CONFIRM!"=="no" goto :cancelled
if /i "!HL_CONFIRM!"=="n" goto :cancelled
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
if exist "%HL_SHORTCUT%" (
    del /q "%HL_SHORTCUT%" 2>nul
    if errorlevel 1 (
        echo   [WARN] Could not remove Desktop shortcut: %HL_SHORTCUT%
    ) else (
        echo   Removed : %HL_SHORTCUT%
    )
) else (
    echo   Absent  : %HL_SHORTCUT%
)

if exist "%HL_INSTALL_DIR%" (
    rmdir /s /q "%HL_INSTALL_DIR%" 2>nul
    if exist "%HL_INSTALL_DIR%" (
        echo   [WARN] Some files in %HL_INSTALL_DIR% could not be removed.
        echo           Stop any running Hostline process and retry.
    ) else (
        echo   Removed : %HL_INSTALL_DIR%
    )
) else (
    echo   Absent  : %HL_INSTALL_DIR%
)

echo.
echo   Done. Hostline local artifacts have been cleaned up.
echo.
pause
endlocal
exit /b 0
