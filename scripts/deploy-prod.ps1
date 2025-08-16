# Monster Hunter Wilds Talisman Analyzer - Production Environment Deployment
# PowerShell wrapper script for production deployment

param(
    [Parameter(Mandatory=$false)]
    [switch]$Build = $false,
    
    [Parameter(Mandatory=$false)]
    [switch]$Clean = $false
)

Write-Host "🚀 Deploying to Production Environment..." -ForegroundColor Red
Write-Host "LM Studio Host: 192.168.50.171" -ForegroundColor Cyan

# Call the main deployment script with prod environment and fixed LM Studio host
$scriptPath = Join-Path $PSScriptRoot "deploy.ps1"

if ($Build -and $Clean) {
    & $scriptPath -Environment "prod" -LMStudioHost "192.168.50.171" -Build -Clean
} elseif ($Build) {
    & $scriptPath -Environment "prod" -LMStudioHost "192.168.50.171" -Build
} elseif ($Clean) {
    & $scriptPath -Environment "prod" -LMStudioHost "192.168.50.171" -Clean
} else {
    & $scriptPath -Environment "prod" -LMStudioHost "192.168.50.171"
}