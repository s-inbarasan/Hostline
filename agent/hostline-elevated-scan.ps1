<#
.SYNOPSIS
  Explicitly approved elevated (scan-only) inventory wrapper for Hostline on Windows.
.DESCRIPTION
  Runs ONLY hostline-inventory.ps1 via Windows UAC prompt (Start-Process -Verb RunAs)
  and writes read-only scan results to the requested output JSON file.
  The Hostline MCP agent itself remains a standard-user process.
#>
param(
  [Parameter(Mandatory = $true)]
  [string]$OutFile
)

$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$invScript = Join-Path $scriptDir 'hostline-inventory.ps1'

if (-not (Test-Path -LiteralPath $invScript -PathType Leaf)) {
  throw "Inventory helper not found: $invScript"
}

$argList = @(
  '-NoProfile',
  '-NonInteractive',
  '-ExecutionPolicy', 'Bypass',
  '-File', ('"' + $invScript + '"'),
  '-OutFile', ('"' + $OutFile + '"')
)

$proc = Start-Process -FilePath 'powershell.exe' -ArgumentList $argList -Verb RunAs -Wait -PassThru -WindowStyle Hidden
exit $proc.ExitCode
