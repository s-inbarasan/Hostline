<#
.SYNOPSIS
  Read-only system-wide Windows drive, registry, and developer tool discovery helper for Hostline.
.DESCRIPTION
  Inspects local drives, PATH, environment variables, Program Files, AppData, user developer folders,
  and Windows Uninstall/App Paths registry keys without modifying any files or developer environments.
  Targeted depth-limited traversal avoids full-OS recursion while explicitly recording access-denied
  locations so the dashboard/controller never misreports partial scans as empty.
  PowerShell 5.1 compatible.
#>
param(
  [string]$OutFile = '',
  [string[]]$ExtraRoots = @(),
  [string[]]$TargetExecutables = @(),
  [int]$MaxDepth = 3
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

$isElevated = $false
try {
  $id = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = New-Object Security.Principal.WindowsPrincipal($id)
  $isElevated = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
} catch {
  $isElevated = $false
}

$drives = New-Object System.Collections.Generic.List[object]
$skipped = New-Object System.Collections.Generic.List[object]
$candidates = New-Object System.Collections.Generic.List[object]
$registryApps = New-Object System.Collections.Generic.List[object]
$seenFiles = New-Object System.Collections.Generic.HashSet[string]([StringComparer]::OrdinalIgnoreCase)
$seenSkipped = New-Object System.Collections.Generic.HashSet[string]([StringComparer]::OrdinalIgnoreCase)
$locationsScanned = 0

function Add-Skipped {
  param([string]$TargetPath, [string]$Reason, [string]$Code = 'ACCESS_DENIED', [bool]$RequiresElev = $true)
  if ([string]::IsNullOrWhiteSpace($TargetPath)) { return }
  if ($seenSkipped.Add($TargetPath)) {
    $skipped.Add(@{
      path = $TargetPath
      reason = $Reason
      code = $Code
      requiresElevation = $RequiresElev
    })
  }
}

function Add-CandidateFile {
  param([string]$FilePath, [string]$Source)
  if ([string]::IsNullOrWhiteSpace($FilePath)) { return }
  try {
    if (-not (Test-Path -LiteralPath $FilePath -PathType Leaf -ErrorAction Stop)) { return }
    $full = [System.IO.Path]::GetFullPath($FilePath)
    if ($seenFiles.Add($full)) {
      $candidates.Add(@{
        name = [System.IO.Path]::GetFileName($full)
        path = $full
        source = $Source
      })
    }
  } catch [System.UnauthorizedAccessException] {
    Add-Skipped -TargetPath $FilePath -Reason $_.Exception.Message -Code 'ACCESS_DENIED' -RequiresElev $true
  } catch [System.Security.SecurityException] {
    Add-Skipped -TargetPath $FilePath -Reason $_.Exception.Message -Code 'ACCESS_DENIED' -RequiresElev $true
  } catch {
    # Ignore non-existent paths
  }
}

$skipFolderNames = New-Object System.Collections.Generic.HashSet[string]([StringComparer]::OrdinalIgnoreCase)
foreach ($sn in @('$Recycle.Bin', 'System Volume Information', 'WinSxS', 'DriverStore', 'Installer', 'node_modules', '.git', '.cache', 'Temp', 'tmp')) {
  [void]$skipFolderNames.Add($sn)
}

function Scan-DirectoryBounded {
  param([string]$RootDir, [string]$Source, [int]$DepthRemaining, [string[]]$TargetNames)
  if ([string]::IsNullOrWhiteSpace($RootDir) -or $DepthRemaining -lt 0) { return }
  try {
    if (-not (Test-Path -LiteralPath $RootDir -PathType Container -ErrorAction Stop)) { return }
    $dirInfo = Get-Item -LiteralPath $RootDir -Force -ErrorAction Stop
    if (($dirInfo.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
      Add-Skipped -TargetPath $RootDir -Reason 'Reparse point or junction skipped during directory walk.' -Code 'REPARSE_POINT' -RequiresElev $false
      return
    }
    $script:locationsScanned++

    $files = [System.IO.Directory]::GetFiles($RootDir)
    foreach ($f in $files) {
      $fn = [System.IO.Path]::GetFileName($f)
      if ($TargetNames -contains $fn.ToLowerInvariant()) {
        Add-CandidateFile -FilePath $f -Source $Source
      }
    }

    if ($DepthRemaining -gt 0) {
      $subDirs = [System.IO.Directory]::GetDirectories($RootDir)
      foreach ($sd in $subDirs) {
        $sdName = [System.IO.Path]::GetFileName($sd)
        if ($skipFolderNames.Contains($sdName)) { continue }
        Scan-DirectoryBounded -RootDir $sd -Source $Source -DepthRemaining ($DepthRemaining - 1) -TargetNames $TargetNames
      }
    }
  } catch [System.UnauthorizedAccessException] {
    Add-Skipped -TargetPath $RootDir -Reason $_.Exception.Message -Code 'ACCESS_DENIED' -RequiresElev $true
  } catch [System.Security.SecurityException] {
    Add-Skipped -TargetPath $RootDir -Reason $_.Exception.Message -Code 'ACCESS_DENIED' -RequiresElev $true
  } catch [System.IO.PathTooLongException] {
    Add-Skipped -TargetPath $RootDir -Reason 'Path length exceeded Windows limit.' -Code 'IO_ERROR' -RequiresElev $false
  } catch {
    Add-Skipped -TargetPath $RootDir -Reason $_.Exception.Message -Code 'IO_ERROR' -RequiresElev $false
  }
}

$targetExeLower = @(
  'node.exe', 'npm.cmd', 'npm.exe', 'bun.exe',
  'python.exe', 'python3.exe', 'py.exe', 'pip.exe', 'pip3.exe',
  'git.exe', 'git-lfs.exe',
  'powershell.exe', 'pwsh.exe', 'wt.exe',
  'java.exe', 'javac.exe', 'dotnet.exe',
  'cl.exe', 'gcc.exe', 'g++.exe', 'clang.exe', 'vswhere.exe',
  'cmake.exe', 'ninja.exe',
  'rustc.exe', 'cargo.exe',
  'adb.exe', 'sdkmanager.bat', 'gradle.bat', 'gradle.exe',
  'docker.exe', 'ffmpeg.exe',
  'msedge.exe', 'chrome.exe', 'code.exe'
)
if ($TargetExecutables -and $TargetExecutables.Count -gt 0) {
  $extraExeSet = New-Object System.Collections.Generic.HashSet[string]([StringComparer]::OrdinalIgnoreCase)
  foreach ($baseExe in $targetExeLower) { [void]$extraExeSet.Add($baseExe) }
  foreach ($customExe in $TargetExecutables) {
    if ([string]::IsNullOrWhiteSpace($customExe)) { continue }
    $leaf = [System.IO.Path]::GetFileName($customExe.Trim()).ToLowerInvariant()
    if ($leaf -match '^[a-z0-9._-]{1,80}$') {
      [void]$extraExeSet.Add($leaf)
    }
  }
  $targetExeLower = @($extraExeSet)
}

# 1. Enumerate local drives
foreach ($d in [System.IO.DriveInfo]::GetDrives()) {
  if ($d.DriveType -eq [System.IO.DriveType]::CDRom -or $d.DriveType -eq [System.IO.DriveType]::Network) {
    continue
  }
  $driveRoot = $d.Name
  $info = @{
    name = $driveRoot
    label = ''
    driveType = [string]$d.DriveType
    filesystem = ''
    totalBytes = 0
    freeBytes = 0
    accessible = $false
    skippedReason = $null
  }
  try {
    if ($d.IsReady) {
      $info.label = [string]$d.VolumeLabel
      $info.filesystem = [string]$d.DriveFormat
      $info.totalBytes = [int64]$d.TotalSize
      $info.freeBytes = [int64]$d.AvailableFreeSpace
      [void][System.IO.Directory]::GetDirectories($driveRoot)
      $info.accessible = $true
    } else {
      $info.skippedReason = 'Drive not ready.'
      Add-Skipped -TargetPath $driveRoot -Reason 'Drive not ready.' -Code 'NOT_FOUND' -RequiresElev $false
    }
  } catch [System.UnauthorizedAccessException] {
    $info.skippedReason = $_.Exception.Message
    Add-Skipped -TargetPath $driveRoot -Reason $_.Exception.Message -Code 'ACCESS_DENIED' -RequiresElev $true
  } catch {
    $info.skippedReason = $_.Exception.Message
    Add-Skipped -TargetPath $driveRoot -Reason $_.Exception.Message -Code 'IO_ERROR' -RequiresElev $false
  }
  $drives.Add($info)
}

# 2. Targeted roots across every accessible local drive (not only C:\)
foreach ($dr in $drives) {
  if (-not $dr.accessible) { continue }
  $root = $dr.name
  $driveFolders = @(
    @{ path = (Join-Path $root 'Program Files'); source = 'program-files'; depth = $MaxDepth },
    @{ path = (Join-Path $root 'Program Files (x86)'); source = 'program-files'; depth = $MaxDepth },
    @{ path = (Join-Path $root 'Tools'); source = 'drive-scan'; depth = $MaxDepth },
    @{ path = (Join-Path $root 'Dev'); source = 'drive-scan'; depth = $MaxDepth },
    @{ path = (Join-Path $root 'SDK'); source = 'drive-scan'; depth = $MaxDepth },
    @{ path = (Join-Path $root 'Android'); source = 'drive-scan'; depth = $MaxDepth },
    @{ path = (Join-Path $root 'Apps'); source = 'drive-scan'; depth = $MaxDepth },
    @{ path = (Join-Path $root 'Programs'); source = 'drive-scan'; depth = $MaxDepth },
    @{ path = (Join-Path $root 'nodejs'); source = 'drive-scan'; depth = 1 },
    @{ path = (Join-Path $root 'Python312'); source = 'drive-scan'; depth = 1 },
    @{ path = (Join-Path $root 'Python313'); source = 'drive-scan'; depth = 1 },
    @{ path = (Join-Path $root 'Java'); source = 'drive-scan'; depth = 2 }
  )
  foreach ($df in $driveFolders) {
    if (Test-Path -LiteralPath $df.path -PathType Container -ErrorAction SilentlyContinue) {
      Scan-DirectoryBounded -RootDir $df.path -Source $df.source -DepthRemaining $df.depth -TargetNames $targetExeLower
    }
  }
}

# 3. User profile, AppData, LocalAppData & explicit extra roots
$userRoots = @(
  @{ path = (Join-Path $env:LOCALAPPDATA 'Programs'); source = 'appdata'; depth = 3 },
  @{ path = (Join-Path $env:LOCALAPPDATA 'Android\Sdk'); source = 'appdata'; depth = 2 },
  @{ path = (Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps'); source = 'appdata'; depth = 1 },
  @{ path = (Join-Path $env:APPDATA 'npm'); source = 'appdata'; depth = 1 },
  @{ path = (Join-Path $env:USERPROFILE '.bun\bin'); source = 'well-known'; depth = 1 },
  @{ path = (Join-Path $env:USERPROFILE '.cargo\bin'); source = 'well-known'; depth = 1 },
  @{ path = (Join-Path $env:USERPROFILE '.dotnet'); source = 'well-known'; depth = 1 },
  @{ path = (Join-Path $env:USERPROFILE 'scoop\shims'); source = 'well-known'; depth = 1 },
  @{ path = (Join-Path $env:USERPROFILE 'Dev'); source = 'well-known'; depth = 2 },
  @{ path = (Join-Path $env:USERPROFILE 'Tools'); source = 'well-known'; depth = 2 }
)
foreach ($ur in $userRoots) {
  if ($ur.path -and (Test-Path -LiteralPath $ur.path -PathType Container -ErrorAction SilentlyContinue)) {
    Scan-DirectoryBounded -RootDir $ur.path -Source $ur.source -DepthRemaining $ur.depth -TargetNames $targetExeLower
  }
}

foreach ($er in $ExtraRoots) {
  if ($er -and (Test-Path -LiteralPath $er -PathType Container -ErrorAction SilentlyContinue)) {
    Scan-DirectoryBounded -RootDir $er -Source 'drive-scan' -DepthRemaining $MaxDepth -TargetNames $targetExeLower
  }
}

# 4. Inspect PATH entries (depth 0)
foreach ($pDir in (($env:PATH -split ';') | Where-Object { $_ -and $_.Trim() })) {
  Scan-DirectoryBounded -RootDir $pDir.Trim() -Source 'path' -DepthRemaining 0 -TargetNames $targetExeLower
}

# 5. Inspect developer environment variables
$envMap = @{
  JAVA_HOME = @('bin\java.exe')
  ANDROID_HOME = @('platform-tools\adb.exe', 'cmdline-tools\latest\bin\sdkmanager.bat')
  ANDROID_SDK_ROOT = @('platform-tools\adb.exe')
  CARGO_HOME = @('bin\cargo.exe', 'bin\rustc.exe')
  DOTNET_ROOT = @('dotnet.exe')
  GRADLE_HOME = @('bin\gradle.bat')
  PYTHON_HOME = @('python.exe')
  BUN_INSTALL = @('bin\bun.exe')
}
foreach ($evName in $envMap.Keys) {
  $evVal = [Environment]::GetEnvironmentVariable($evName)
  if ($evVal) {
    foreach ($rel in $envMap[$evName]) {
      Add-CandidateFile -FilePath (Join-Path $evVal $rel) -Source 'env-var'
    }
  }
}

# 6. Inspect Windows Registry Uninstall + App Paths
$regPaths = @(
  'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
)
foreach ($rp in $regPaths) {
  try {
    $items = Get-ItemProperty -Path $rp -ErrorAction SilentlyContinue
    foreach ($it in $items) {
      if ($it.DisplayName) {
        $registryApps.Add(@{
          displayName = [string]$it.DisplayName
          displayVersion = if ($it.DisplayVersion) { [string]$it.DisplayVersion } else { $null }
          installLocation = if ($it.InstallLocation) { [string]$it.InstallLocation } else { $null }
        })
      }
    }
  } catch [System.Security.SecurityException] {
    Add-Skipped -TargetPath $rp -Reason $_.Exception.Message -Code 'ACCESS_DENIED' -RequiresElev $true
  } catch {
    # ignore missing hive paths
  }
}

try {
  foreach ($apRoot in @('HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\*', 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\*')) {
    $apItems = Get-ItemProperty -Path $apRoot -ErrorAction SilentlyContinue
    foreach ($ap in $apItems) {
      $defaultVal = $ap.'(default)'
      if ($defaultVal) {
        $cleaned = ([string]$defaultVal).Trim().Trim('"')
        Add-CandidateFile -FilePath $cleaned -Source 'registry'
      }
    }
  }
} catch {
  # ignore
}

$payload = @{
  elevated = $isElevated
  locationsScanned = $locationsScanned
  drives = $drives
  skippedLocations = $skipped
  candidates = $candidates
  registryApps = $registryApps
} | ConvertTo-Json -Depth 6

if ($OutFile) {
  $bytes = [Text.UTF8Encoding]::new($false).GetBytes($payload + [Environment]::NewLine)
  [System.IO.File]::WriteAllBytes($OutFile, $bytes)
} else {
  [Console]::Out.WriteLine($payload)
}
