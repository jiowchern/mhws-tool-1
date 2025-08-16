# Monster Hunter Wilds Talisman Analyzer - Docker Deployment Script
# PowerShell script for Windows deployment

param(
    [Parameter(Mandatory=$false)]
    [ValidateSet("dev", "prod")]
    [string]$Environment = "dev",
    
    [Parameter(Mandatory=$false)]
    [switch]$Build = $false,
    
    [Parameter(Mandatory=$false)]
    [switch]$Clean = $false,
    
    [Parameter(Mandatory=$true)]
    [string]$LMStudioHost
)

Write-Host "🐉 Monster Hunter Wilds Talisman Analyzer - Docker Deployment" -ForegroundColor Cyan
Write-Host "Environment: $Environment" -ForegroundColor Yellow
Write-Host "LM Studio Host: $LMStudioHost" -ForegroundColor Yellow

# Set compose file based on environment
$ComposeFile = if ($Environment -eq "prod") { "docker-compose.yml" } else { "docker-compose.dev.yml" }

# Clean up if requested
if ($Clean) {
    Write-Host "🧹 Cleaning up existing containers and images..." -ForegroundColor Yellow
    docker-compose -f $ComposeFile down --volumes --remove-orphans
    docker system prune -f
    Write-Host "✅ Cleanup completed" -ForegroundColor Green
}

# Build if requested or if images don't exist
if ($Build -or -not (docker images -q "mhws-tool-1-mhw-talisman-analyzer" 2>$null)) {
    Write-Host "🔨 Building Docker image..." -ForegroundColor Yellow
    docker-compose -f $ComposeFile build --no-cache
    if ($LASTEXITCODE -ne 0) {
        Write-Host "❌ Build failed!" -ForegroundColor Red
        exit 1
    }
    Write-Host "✅ Build completed" -ForegroundColor Green
}

# Check if LM Studio is accessible
Write-Host "🔍 Checking LM Studio connection..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "http://$LMStudioHost:1234/v1/models" -TimeoutSec 5 -ErrorAction Stop
    Write-Host "✅ LM Studio is accessible at http://$LMStudioHost:1234" -ForegroundColor Green
} catch {
    Write-Host "⚠️  Warning: LM Studio not accessible at http://$LMStudioHost`:1234" -ForegroundColor Yellow
    Write-Host "   Please ensure LM Studio is running before using the analyzer" -ForegroundColor Yellow
}

# Create necessary directories
Write-Host "📁 Creating necessary directories..." -ForegroundColor Yellow
if (-not (Test-Path "config")) { New-Item -ItemType Directory -Path "config" }
if (-not (Test-Path "logs")) { New-Item -ItemType Directory -Path "logs" }

# Set LM Studio endpoint environment variable
$env:LM_STUDIO_ENDPOINT = "http://$LMStudioHost:1234/v1/chat/completions"

# Start services
Write-Host "🚀 Starting services..." -ForegroundColor Yellow
docker-compose -f $ComposeFile up -d

if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Deployment successful!" -ForegroundColor Green
    Write-Host ""
    Write-Host "🌐 Application URLs:" -ForegroundColor Cyan
    Write-Host "   Main App: http://localhost:3000" -ForegroundColor White
    Write-Host "   Health Check: http://localhost:3000/health" -ForegroundColor White
    
    if ($Environment -eq "prod") {
        Write-Host "   Nginx Proxy: http://localhost:80" -ForegroundColor White
    }
    
    Write-Host ""
    Write-Host "📋 Useful Commands:" -ForegroundColor Cyan
    Write-Host "   View logs: docker-compose -f $ComposeFile logs -f" -ForegroundColor White
    Write-Host "   Stop services: docker-compose -f $ComposeFile down" -ForegroundColor White
    Write-Host "   Restart: docker-compose -f $ComposeFile restart" -ForegroundColor White
    Write-Host ""
    Write-Host "💡 Make sure LM Studio is running on the host machine for image analysis to work!" -ForegroundColor Yellow
} else {
    Write-Host "❌ Deployment failed!" -ForegroundColor Red
    Write-Host "Check logs with: docker-compose -f $ComposeFile logs" -ForegroundColor Yellow
    exit 1
}