<#
.SYNOPSIS
  Safe lifecycle helper for the local Hostline MCP agent on Windows.
.DESCRIPTION
  Manages only a PID recorded in %LOCALAPPDATA%\Hostline\agent.pid after
  verifying that the running process command line belongs to hostline-agent.mjs.
  Explicitly quotes every Windows command-line argument so paths containing spaces,
  apostrophes, or trailing backslashes work reliably.
  Never terminates unrelated Node.js processes or modifies developer environments.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action status
  powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action start -Port 48721
  powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action stop
  powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action restart
  powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action install-startup
  powershell -ExecutionPolicy Bypass -File agent\hostline-lifecycle.ps1 -Action remove-startup
#>
param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('start', 'stop', 'restart', 'status', 'install-startup', 'remove-startup')]
  [string]$Action,

  [ValidateRange(1024, 65535)]
  [int]$Port = 48721,

  [string]$AllowRoot = '',

  [string[]]$AllowExec = @(),

  [switch]$ExportPlaintextCredentials
)

$ErrorActionPreference = 'Stop'

if (-not $env:LOCALAPPDATA) {
  throw 'LOCALAPPDATA is not defined. Cannot determine safe per-user Hostline directory.'
}

$DataDir = Join-Path $env:LOCALAPPDATA 'Hostline'
$LogsDir = Join-Path $DataDir 'logs'
$PidFile = Join-Path $DataDir 'agent.pid'
$TaskName = 'HostlineAgent'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AgentScript = [System.IO.Path]::GetFullPath((Join-Path $ScriptDir 'hostline-agent.mjs'))

function Format-Win32Arg {
  param([AllowEmptyString()][string]$Value)
  if ($null -eq $Value) { return '""' }
  if ($Value.Length -gt 0 -and $Value -notmatch '[\s"]') {
    return $Value
  }
  # Exact CommandLineToArgvW escaping for spaces, quotes, and backslashes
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

function Get-VerifiedHostlineProcess {
  if (-not (Test-Path -LiteralPath $PidFile)) {
    return $null
  }
  $raw = (Get-Content -LiteralPath $PidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
  $pidNum = 0
  if (-not [int]::TryParse([string]$raw, [ref]$pidNum) -or $pidNum -le 0) {
    return $null
  }
  $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $pidNum" -ErrorAction SilentlyContinue
  if (-not $proc) {
    Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
    return $null
  }
  if ($proc.CommandLine -and $proc.CommandLine -match 'hostline-agent\.mjs') {
    return $proc
  }
  # PID was recycled by an unrelated process — never touch it
  Write-Warning "PID $pidNum does not belong to hostline-agent.mjs; ignoring stale PID file."
  Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
  return $null
}

function Stop-HostlineAgent {
  $proc = Get-VerifiedHostlineProcess
  if (-not $proc) {
    Write-Output 'Hostline agent is not running (no verified PID).'
    return
  }
  Write-Output "Stopping verified Hostline agent PID $($proc.ProcessId)..."
  Stop-Process -Id $proc.ProcessId -ErrorAction Stop
  Start-Sleep -Milliseconds 600
  if (Get-Process -Id $proc.ProcessId -ErrorAction SilentlyContinue) {
    Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
  }
  Remove-Item -LiteralPath $PidFile -Force -ErrorAction SilentlyContinue
  Write-Output 'Hostline agent stopped cleanly.'
}

function Start-HostlineAgent {
  $existing = Get-VerifiedHostlineProcess
  if ($existing) {
    Write-Output "Hostline agent is already running (PID $($existing.ProcessId))."
    return
  }
  if (-not (Test-Path -LiteralPath $AgentScript)) {
    throw "Agent script not found: $AgentScript"
  }
  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
  if (-not $nodeCmd) {
    throw 'Node.js 20+ LTS is required on PATH to start Hostline.'
  }
  New-Item -ItemType Directory -Path $LogsDir -Force | Out-Null
  $argumentString = Build-AgentArgumentString `
    -ScriptPath $AgentScript `
    -ListenPort $Port `
    -TargetDataDir $DataDir `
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
  Start-Sleep -Milliseconds 900
  try {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/v1/health" -TimeoutSec 3
    if ($health.ok) {
      Write-Output "Hostline agent started (PID $($started.Id)) on http://127.0.0.1:$Port (version $($health.data.version))."
      return
    }
  } catch {
    # Fall through to log warning
  }
  Write-Warning "Agent started (PID $($started.Id)) but health check did not respond yet. Check $stderrLog."
}

switch ($Action) {
  'status' {
    $proc = Get-VerifiedHostlineProcess
    if ($proc) {
      Write-Output "Running (PID $($proc.ProcessId)): $($proc.CommandLine)"
    } else {
      Write-Output 'Stopped.'
    }
  }
  'start' { Start-HostlineAgent }
  'stop' { Stop-HostlineAgent }
  'restart' {
    Stop-HostlineAgent
    Start-HostlineAgent
  }
  'install-startup' {
    $confirm = Read-Host "Register per-user Windows logon task '$TaskName' to start Hostline on loopback port $Port? [yes/no]"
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
      '-Port', ([string]$Port)
    ) -join ' '
    $taskAction = New-ScheduledTaskAction -Execute $pwshExe -Argument $taskArgs
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
    Register-ScheduledTask -TaskName $TaskName -Action $taskAction -Trigger $trigger -Settings $settings -Force | Out-Null
    Write-Output "Registered per-user startup task '$TaskName'."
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
