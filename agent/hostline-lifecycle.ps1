<#
.SYNOPSIS
  Safe adaptive lifecycle helper for the local Hostline MCP agent on Windows.
.DESCRIPTION
  Resolves the active Hostline data/installation root via explicit -DataDir or
  adaptive per-user discovery (LocalAppData -> AppData -> UserProfile -> Documents).
  Manages only processes verified to belong to hostline-agent.mjs for the resolved
  data directory. Rejects reparse-point targets, prevents duplicate agent processes,
  checks port ownership without colliding or killing unrelated processes, and supports
  spaces, apostrophes, parentheses, exclamation marks, and non-ASCII Unicode paths.
  PowerShell 5.1 compatible.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action status -DataDir "C:\Users\Dev\Hostline"
  powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action start -DataDir "C:\Users\Dev\Hostline" -Port 48721
  powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action stop -DataDir "C:\Users\Dev\Hostline"
  powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action restart -DataDir "C:\Users\Dev\Hostline"
  powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action install-startup -DataDir "C:\Users\Dev\Hostline"
#>
param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('start', 'stop', 'restart', 'status', 'install-startup', 'remove-startup')]
  [string]$Action,

  [string]$DataDir = '',

  [ValidateRange(1024, 65535)]
  [int]$Port = 48721,

  [string]$AllowRoot = '',

  [string[]]$AllowExec = @(),

  [switch]$ExportPlaintextCredentials,

  [switch]$Json
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

function Normalize-PathSafe {
  param([string]$RawPath)
  if ([string]::IsNullOrWhiteSpace($RawPath)) { return $null }
  try {
    $full = [System.IO.Path]::GetFullPath($RawPath)
    if ($full.Length -gt 3) {
      return $full.TrimEnd('\', '/')
    }
    return $full
  } catch {
    return $null
  }
}

function Test-HasReparsePoint {
  param([string]$TargetPath)
  if (-not $TargetPath) { return $false }
  if (-not (Test-Path -LiteralPath $TargetPath)) { return $false }
  $item = Get-Item -LiteralPath $TargetPath -Force -ErrorAction Stop
  return (($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0)
}

function Assert-PathSafeTree {
  param([string]$TargetDir)
  $norm = Normalize-PathSafe $TargetDir
  if (-not $norm) { throw 'Resolved installation path is invalid or empty.' }

  $blockedBases = @($env:TEMP, $env:TMP, $env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:ProgramData, $env:SystemRoot) |
    ForEach-Object { Normalize-PathSafe $_ } | Where-Object { $_ }
  foreach ($b in $blockedBases) {
    if ([string]::Equals($norm, $b, [StringComparison]::OrdinalIgnoreCase) -or
        $norm.StartsWith(($b + '\'), [StringComparison]::OrdinalIgnoreCase)) {
      throw "Refusing unsafe protected or temporary installation path: $norm"
    }
  }

  $driveRoot = Normalize-PathSafe ([System.IO.Path]::GetPathRoot($norm))
  $cur = $norm
  while ($cur -and -not [string]::Equals($cur, $driveRoot, [StringComparison]::OrdinalIgnoreCase)) {
    if (Test-HasReparsePoint $cur) {
      throw "Unsafe reparse point or junction detected in path chain: $cur"
    }
    $parent = Normalize-PathSafe (Split-Path -Parent $cur)
    if (-not $parent -or $parent -eq $cur) { break }
    $cur = $parent
  }

  foreach ($sub in @('source', 'config', 'logs', 'backups', 'tmp', 'vault.dpapi.json', 'config\vault.dpapi.json', 'config\agent.json')) {
    $sp = Join-Path $norm $sub
    if (Test-HasReparsePoint $sp) {
      throw "Unsafe reparse point detected inside Hostline path: $sp"
    }
  }
  return $norm
}

function Resolve-HostlineDataDir {
  param([string]$ExplicitDir)
  if (-not [string]::IsNullOrWhiteSpace($ExplicitDir)) {
    return Assert-PathSafeTree $ExplicitDir
  }

  $docsRaw = if ($env:HL_DOCUMENTS_DIR) { $env:HL_DOCUMENTS_DIR } else { [Environment]::GetFolderPath('MyDocuments') }
  $rawCandidates = @(
    @('LocalAppData', $env:LOCALAPPDATA),
    @('AppData', $env:APPDATA),
    @('UserProfile', $env:USERPROFILE),
    @('Documents', $docsRaw)
  )
  $markers = @('install-state.json', 'source', 'config\agent.json', 'config\vault.dpapi.json', 'vault.dpapi.json', 'state.json', 'agent.pid', 'logs', 'backups')
  $seen = New-Object System.Collections.Generic.HashSet[string]([StringComparer]::OrdinalIgnoreCase)
  $existing = New-Object System.Collections.Generic.List[string]
  $firstValid = $null

  foreach ($rc in $rawCandidates) {
    $base = Normalize-PathSafe $rc[1]
    if (-not $base) { continue }
    $cand = Join-Path $base 'Hostline'
    if (-not $seen.Add($cand)) { continue }
    try {
      [void](Assert-PathSafeTree $cand)
    } catch {
      continue
    }
    if (-not $firstValid -and (Test-Path -LiteralPath $base -PathType Container)) {
      $firstValid = $cand
    }
    foreach ($m in $markers) {
      if (Test-Path -LiteralPath (Join-Path $cand $m)) {
        $existing.Add($cand)
        break
      }
    }
  }

  if ($existing.Count -gt 1) {
    throw ("Multiple existing Hostline installations were detected (" + ($existing -join '; ') + "). Pass -DataDir explicitly to select one.")
  }
  if ($existing.Count -eq 1) {
    return $existing[0]
  }
  if ($firstValid) {
    return $firstValid
  }
  throw 'Unable to resolve any safe per-user Hostline directory.'
}

$ResolvedDataDir = Resolve-HostlineDataDir -ExplicitDir $DataDir
$ConfigDir = Join-Path $ResolvedDataDir 'config'
$ConfigFile = Join-Path $ConfigDir 'agent.json'
$LogsDir = Join-Path $ResolvedDataDir 'logs'
$PidFile = Join-Path $ResolvedDataDir 'agent.pid'
$TaskName = 'HostlineAgent'

if (-not $PSBoundParameters.ContainsKey('Port') -and (Test-Path -LiteralPath $ConfigFile -PathType Leaf)) {
  try {
    $cfgObj = Get-Content -LiteralPath $ConfigFile -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($cfgObj -and $cfgObj.port) {
      $cfgPort = [int]$cfgObj.port
      if ($cfgPort -ge 1024 -and $cfgPort -le 65535) {
        $Port = $cfgPort
      }
    }
  } catch {
    # Ignore invalid config JSON and keep default port
  }
}

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AgentScript = Normalize-PathSafe (Join-Path $ScriptDir 'hostline-agent.mjs')
if (-not (Test-Path -LiteralPath $AgentScript -PathType Leaf)) {
  $altAgent = Normalize-PathSafe (Join-Path $ResolvedDataDir 'source\agent\hostline-agent.mjs')
  if ($altAgent -and (Test-Path -LiteralPath $altAgent -PathType Leaf)) {
    $AgentScript = $altAgent
  }
}

function Format-Win32Arg {
  param([AllowEmptyString()][string]$Value)
  if ($null -eq $Value) { return '""' }
  if ($Value.Length -gt 0 -and $Value -notmatch '[\s"]') {
    return $Value
  }
  $escaped = $Value -replace '(\\*)"', '$1$1\"'
  $escaped = $escaped -replace '(\\+)$', '$1$1'
  return '"' + $escaped + '"'
}

function Build-AgentArgumentString {
  param(
    [string]$ScriptPath,
    [int]$ListenPort,
    [string]$TargetDataDir,
    [string]$RootPath,
    [string[]]$ExecAllowlist,
    [bool]$IncludePlaintextExport
  )
  $parts = @(
    (Format-Win32Arg $ScriptPath),
    '--host',
    '127.0.0.1',
    '--port',
    ([string]$ListenPort),
    '--data-dir',
    (Format-Win32Arg $TargetDataDir)
  )
  if ($RootPath) {
    $parts += @('--allow-root', (Format-Win32Arg $RootPath))
  }
  foreach ($execItem in $ExecAllowlist) {
    if ($execItem) {
      $parts += @('--allow-exec', (Format-Win32Arg $execItem))
    }
  }
  if ($IncludePlaintextExport) {
    $parts += '--export-plaintext-credentials'
  }
  return ($parts -join ' ')
}

function Get-NormalizedDataDirArg {
  param([string]$CmdLine)
  if ([string]::IsNullOrWhiteSpace($CmdLine)) { return $null }
  $pattern = '(?:^|\s)--data-dir(?:\s+|=)(?:"((?:\\.|[^"\\])*)"|''([^'']*)''|([^\s"]+))'
  $m = [regex]::Match($CmdLine, $pattern, [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
  if (-not $m.Success) { return $null }
  $raw = if ($m.Groups[1].Success) {
    $m.Groups[1].Value -replace '\\"', '"' -replace '\\\\', '\'
  } elseif ($m.Groups[2].Success) {
    $m.Groups[2].Value
  } else {
    $m.Groups[3].Value
  }
  return (Normalize-PathSafe $raw)
}

function Test-CommandLineBelongsToHostline {
  param([string]$CmdLine, [string]$ExpectedDataDir)
  if ([string]::IsNullOrWhiteSpace($CmdLine)) { return $false }
  if ($CmdLine -notmatch '(^|[\s"\\/])hostline-agent\.mjs([\s"]|$)') { return $false }
  $expectedNorm = Normalize-PathSafe $ExpectedDataDir
  if (-not $expectedNorm) { return $false }
  $actualNorm = Get-NormalizedDataDirArg $CmdLine
  if (-not $actualNorm) { return $false }
  return [string]::Equals($actualNorm, $expectedNorm, [StringComparison]::OrdinalIgnoreCase)
}

function Get-VerifiedHostlineProcess {
  # 1. Verify recorded agent.pid first
  if (Test-Path -LiteralPath $PidFile -PathType Leaf) {
    $raw = (Get-Content -LiteralPath $PidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
    $pidNum = 0
    if ([int]::TryParse([string]$raw, [ref]$pidNum) -and $pidNum -gt 0) {
      $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $pidNum" -ErrorAction SilentlyContinue
      if ($proc -and (Test-CommandLineBelongsToHostline $proc.CommandLine $ResolvedDataDir)) {
        return $proc
      }
      if (-not $proc) {
        Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
      } else {
        Write-Warning "PID $pidNum does not belong to hostline-agent.mjs for $ResolvedDataDir; ignoring stale PID file."
        Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
      }
    }
  }

  # 2. Prevent duplicates if hostline-agent.mjs is already running for this DataDir without agent.pid
  $candidates = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue
  foreach ($c in $candidates) {
    if (Test-CommandLineBelongsToHostline $c.CommandLine $ResolvedDataDir) {
      return $c
    }
  }
  return $null
}

function Get-PortOwnerPid {
  param([int]$ListenPort)
  try {
    if (Get-Command Get-NetTCPConnection -ErrorAction SilentlyContinue) {
      $conn = Get-NetTCPConnection -LocalPort $ListenPort -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($conn -and $conn.OwningProcess -gt 0) {
        return [int]$conn.OwningProcess
      }
    }
  } catch {
    # Fallback cleanly to netstat
  }
  try {
    $lines = & netstat -ano 2>$null
    foreach ($ln in $lines) {
      if ($ln -match (":$ListenPort\s+") -and $ln -match 'LISTENING\s+(\d+)\s*$') {
        return [int]$Matches[1]
      }
    }
  } catch {
    # ignore
  }
  return 0
}

function Stop-HostlineAgent {
  $proc = Get-VerifiedHostlineProcess
  if (-not $proc) {
    if ($Json) {
      @{ status = 'stopped'; pid = $null; port = $Port; dataDir = $ResolvedDataDir; stopped = $false } | ConvertTo-Json -Compress
    } else {
      Write-Output "Hostline agent is not running for $ResolvedDataDir (no verified PID)."
    }
    return
  }
  if (-not $Json) {
    Write-Output "Stopping verified Hostline agent PID $($proc.ProcessId)..."
  }
  Stop-Process -Id $proc.ProcessId -ErrorAction Stop
  Start-Sleep -Milliseconds 600
  if (Get-Process -Id $proc.ProcessId -ErrorAction SilentlyContinue) {
    Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
  }
  Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
  if ($Json) {
    @{ status = 'stopped'; pid = [int]$proc.ProcessId; port = $Port; dataDir = $ResolvedDataDir; stopped = $true } | ConvertTo-Json -Compress
  } else {
    Write-Output 'Hostline agent stopped cleanly.'
  }
}

function Start-HostlineAgent {
  $existing = Get-VerifiedHostlineProcess
  if ($existing) {
    if ($Json) {
      @{ status = 'running'; pid = [int]$existing.ProcessId; port = $Port; dataDir = $ResolvedDataDir; alreadyRunning = $true } | ConvertTo-Json -Compress
    } else {
      Write-Output "Hostline agent is already running (PID $($existing.ProcessId))."
    }
    return
  }

  $portOwner = Get-PortOwnerPid -ListenPort $Port
  if ($portOwner -gt 0) {
    $ownerProc = Get-CimInstance Win32_Process -Filter "ProcessId = $portOwner" -ErrorAction SilentlyContinue
    $ownerName = if ($ownerProc) { $ownerProc.Name } else { 'unknown process' }
    throw "Port $Port is already occupied by $ownerName (PID $portOwner). Hostline will not collide or terminate unrelated processes."
  }

  if (-not $AgentScript -or -not (Test-Path -LiteralPath $AgentScript -PathType Leaf)) {
    throw "Agent script not found: $AgentScript"
  }
  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
  if (-not $nodeCmd) {
    $nodeCandidates = @(
      (Join-Path $env:ProgramFiles 'nodejs\node.exe'),
      (Join-Path ${env:ProgramFiles(x86)} 'nodejs\node.exe'),
      (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe'),
      (Join-Path $env:USERPROFILE 'scoop\apps\nodejs\current\node.exe')
    )
    foreach ($nc in $nodeCandidates) {
      if ($nc -and (Test-Path -LiteralPath $nc -PathType Leaf)) {
        $env:PATH = (Split-Path -Parent $nc) + ';' + $env:PATH
        $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
        if ($nodeCmd) { break }
      }
    }
  }
  if (-not $nodeCmd) {
    throw 'Node.js 20+ LTS is required on PATH to start Hostline.'
  }

  $null = [System.IO.Directory]::CreateDirectory($LogsDir)
  $argumentString = Build-AgentArgumentString `
    -ScriptPath $AgentScript `
    -ListenPort $Port `
    -TargetDataDir $ResolvedDataDir `
    -RootPath $AllowRoot `
    -ExecAllowlist $AllowExec `
    -IncludePlaintextExport ([bool]$ExportPlaintextCredentials)

  $stdoutLog = Join-Path $LogsDir 'lifecycle-stdout.log'
  $stderrLog = Join-Path $LogsDir 'lifecycle-stderr.log'
  $started = Start-Process `
    -FilePath $nodeCmd.Source `
    -ArgumentList $argumentString `
    -WindowStyle Hidden `
    -RedirectStandardOutput $stdoutLog `
    -RedirectStandardError $stderrLog `
    -PassThru
  Set-Content -LiteralPath $PidFile -Value ([string]$started.Id) -Encoding Ascii -NoNewline

  $healthy = $false
  $agentVersion = $null
  for ($i = 0; $i -lt 12; $i++) {
    Start-Sleep -Milliseconds 350
    try {
      $health = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/v1/health" -TimeoutSec 2 -ErrorAction Stop
      if ($health.ok) {
        $healthy = $true
        $agentVersion = $health.data.version
        break
      }
    } catch {
      # keep waiting
    }
  }

  if ($Json) {
    @{
      status = if ($healthy) { 'running' } else { 'starting' }
      pid = [int]$started.Id
      port = $Port
      dataDir = $ResolvedDataDir
      version = $agentVersion
      healthy = $healthy
    } | ConvertTo-Json -Compress
    return
  }

  if ($healthy) {
    Write-Output "Hostline agent started (PID $($started.Id)) on http://127.0.0.1:$Port (version $agentVersion, dataDir $ResolvedDataDir)."
  } else {
    Write-Warning "Agent started (PID $($started.Id)) but health check did not respond yet. Check $stderrLog."
  }
}

switch ($Action) {
  'status' {
    $proc = Get-VerifiedHostlineProcess
    $portOwner = Get-PortOwnerPid -ListenPort $Port
    $healthy = $false
    $agentVer = $null
    if ($proc -or $portOwner -gt 0) {
      try {
        $h = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/v1/health" -TimeoutSec 2 -ErrorAction Stop
        if ($h.ok) {
          $healthy = $true
          $agentVer = $h.data.version
        }
      } catch {
        $healthy = $false
      }
    }
    if ($Json) {
      @{
        status = if ($proc -and $healthy) { 'running' } elseif ($proc) { 'unresponsive' } else { 'stopped' }
        pid = if ($proc) { [int]$proc.ProcessId } else { $null }
        port = $Port
        portOccupiedByOther = if (-not $proc -and $portOwner -gt 0) { $portOwner } else { $null }
        dataDir = $ResolvedDataDir
        agentScript = $AgentScript
        healthy = $healthy
        version = $agentVer
      } | ConvertTo-Json -Compress
    } else {
      if ($proc) {
        Write-Output "Running (PID $($proc.ProcessId), port $Port, dataDir $ResolvedDataDir, healthy=$healthy): $($proc.CommandLine)"
      } else {
        Write-Output "Stopped (dataDir $ResolvedDataDir, port $Port)."
      }
    }
  }
  'start' { Start-HostlineAgent }
  'stop' { Stop-HostlineAgent }
  'restart' {
    Stop-HostlineAgent
    Start-HostlineAgent
  }
  'install-startup' {
    $confirm = Read-Host "Register per-user Windows logon task '$TaskName' for '$ResolvedDataDir' on port $Port? [yes/no]"
    if ($confirm -notin @('yes', 'y', 'YES', 'Y')) {
      Write-Output 'Startup task registration cancelled.'
      return
    }
    $pwshExe = (Get-Command powershell.exe -ErrorAction Stop).Source
    $taskArgs = @(
      '-NoProfile',
      '-WindowStyle', 'Hidden',
      '-ExecutionPolicy', 'Bypass',
      '-File', (Format-Win32Arg $PSCommandPath),
      '-Action', 'start',
      '-DataDir', (Format-Win32Arg $ResolvedDataDir),
      '-Port', ([string]$Port)
    ) -join ' '
    $taskAction = New-ScheduledTaskAction -Execute $pwshExe -Argument $taskArgs
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
    Register-ScheduledTask -TaskName $TaskName -Action $taskAction -Trigger $trigger -Settings $settings -Force | Out-Null
    Write-Output "Registered per-user startup task '$TaskName' for $ResolvedDataDir."
  }
  'remove-startup' {
    $existingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    if ($existingTask) {
      Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
      Write-Output "Removed startup task '$TaskName'."
    } else {
      Write-Output "Startup task '$TaskName' is not registered."
    }
  }
}
