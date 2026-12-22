<#
.SYNOPSIS
  Runs an OWASP ZAP PASSIVE Baseline Scan against a local or staging Dudit instance using Docker.
  NEVER executes an Active Scan and refuses production domains by default.

.EXAMPLE
  .\scripts\dast\zap-baseline.ps1 -TargetUrl "http://host.docker.internal:3000"
#>
param(
  [string]$TargetUrl = "http://host.docker.internal:3000",
  [string]$ReportDir = "reports/dast",
  [int]$MaxMinutes = 3
)

$ErrorActionPreference = "Stop"

# Safety guardrail: block production domains
if ($TargetUrl -match "dudit\.com\.br" -and $TargetUrl -notmatch "staging|homolog|dev|local") {
  Write-Error "ABORTED: Refusing to run ZAP against a production URL ($TargetUrl). Target local or staging only."
  exit 1
}

# Verify Docker availability
$dockerVersion = docker --version 2>$null
if (-not $dockerVersion) {
  Write-Error "Docker is required to run OWASP ZAP Baseline Scan."
  exit 1
}

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$fullReportDir = Join-Path $repoRoot $ReportDir
if (-not (Test-Path $fullReportDir)) {
  New-Item -ItemType Directory -Path $fullReportDir -Force | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$htmlReport = "zap-baseline-$timestamp.html"
$jsonReport = "zap-baseline-$timestamp.json"
$mdReport   = "zap-baseline-$timestamp.md"

Write-Host "Running OWASP ZAP PASSIVE Baseline Scan (NO Active Scan)..." -ForegroundColor Cyan
Write-Host "  Target:  $TargetUrl"
Write-Host "  Reports: $fullReportDir"

# Mount repo root as /zap/wrk so .zap/rules.tsv is readable and reports write into reports/dast/
docker run --rm `
  --add-host=host.docker.internal:host-gateway `
  -v "${repoRoot}:/zap/wrk:rw" `
  ghcr.io/zaproxy/zaproxy:stable `
  zap-baseline.py `
  -t $TargetUrl `
  -c ".zap/rules.tsv" `
  -m $MaxMinutes `
  -r "$ReportDir/$htmlReport" `
  -J "$ReportDir/$jsonReport" `
  -w "$ReportDir/$mdReport" `
  -I

Write-Host "Passive Baseline Scan completed. Inspect reports in $fullReportDir" -ForegroundColor Green
