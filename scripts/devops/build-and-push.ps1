<# 
  檔名：build-and-push.ps1
  位置：開發機(4) 專案根目錄
  用法：
    # 自動產生版本號並同時推送 :latest
    .\build-and-push.ps1

    # 自訂版本號
    .\build-and-push.ps1 -ImageName mhw-talisman-analyzer -Registry 192.168.50.171:5000 -Version 2025-08-16.1 -PushLatest
#>

param(
  [string]$ImageName = "mhw-talisman-analyzer",
  [string]$Registry  = "192.168.50.171:5000",
  [string]$Version   = "$((Get-Date).ToString('yyyy-MM-dd.HHmm'))",
  [switch]$PushLatest
)

$ErrorActionPreference = 'Stop'

function Say($msg) { Write-Host ("[{0}] {1}" -f (Get-Date -Format "HH:mm:ss"), $msg) }

# 確認 registry 可用
try {
  $pong = Invoke-WebRequest -Uri "http://$Registry/v2/" -UseBasicParsing -TimeoutSec 5
  if ($pong.StatusCode -ne 200) { throw "Registry ping 非 200" }
  Say "Registry OK: http://$Registry/v2/"
} catch {
  Write-Error "Registry 無法連線：http://$Registry/v2/  ($_)"
  exit 1
}

$localTag   = "${ImageName}:build-tmp"
$versionTag = "${Registry}/${ImageName}:${Version}"

if ($PushLatest) { $latestTag = "${Registry}/${ImageName}:latest" }

# Build
Say "開始 build -> $localTag"
docker build -t $localTag .
if ($LASTEXITCODE -ne 0) {
  Write-Error "Docker build 失敗"
  exit 1
}

# Tag （版本化）
Say "打標籤 -> $versionTag"
docker tag $localTag $versionTag
if ($LASTEXITCODE -ne 0) {
  Write-Error "Docker tag 失敗"
  exit 1
}

if ($PushLatest) {
  Say "同步打標籤 -> $latestTag"
  docker tag $localTag $latestTag
  if ($LASTEXITCODE -ne 0) {
    Write-Error "Docker tag (latest) 失敗"
    exit 1
  }
}

# Push（帶簡易重試）
function Push-Image($tag) {
  for ($i=1; $i -le 3; $i++) {
    Say "推送 ($i/3) -> $tag"
    docker push $tag
    if ($LASTEXITCODE -eq 0) {
      return
    }
    
    if ($i -lt 3) {
      $waitTime = [Math]::Pow(2, $i)
      Say "推送失敗，等待 $waitTime 秒後重試..."
      Start-Sleep -Seconds $waitTime
    } else {
      Write-Error "推送失敗，已重試 3 次：$tag"
      exit 1
    }
  }
}

Push-Image $versionTag
if ($PushLatest) { Push-Image $latestTag }

# 清理臨時映像
Say "清理臨時映像：$localTag"
docker rmi $localTag -f 2>$null

Say "完成：$versionTag"
if ($PushLatest) { Say "同時推送：$latestTag" }
