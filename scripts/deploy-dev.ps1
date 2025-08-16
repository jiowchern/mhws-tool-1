# Monster Hunter Wilds Talisman Analyzer - Development Environment Deployment
# PowerShell wrapper script for development deployment

param(
    [Parameter(Mandatory=$false)]
    [switch]$Build = $false,
    
    [Parameter(Mandatory=$false)]
    [switch]$Clean = $false
)

Write-Host "🚀 Deploying to Development Environment..." -ForegroundColor Green
Write-Host "LM Studio Host: 192.168.50.4" -ForegroundColor Cyan

# Call the main deployment script with dev environment and fixed LM Studio host
$scriptPath = Join-Path $PSScriptRoot "deploy.ps1"

if ($Build -and $Clean) {
    & $scriptPath -Environment "dev" -LMStudioHost "192.168.50.4" -Build -Clean
} elseif ($Build) {
    & $scriptPath -Environment "dev" -LMStudioHost "192.168.50.4" -Build
} elseif ($Clean) {
    & $scriptPath -Environment "dev" -LMStudioHost "192.168.50.4" -Clean
} else {
    & $scriptPath -Environment "dev" -LMStudioHost "192.168.50.4"
}