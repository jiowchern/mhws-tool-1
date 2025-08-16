# Docker 部署指南

## 🐉 魔物獵人荒野護石分析器 - Docker 部署

本指南將幫助你使用 Docker 部署魔物獵人荒野護石分析器到本地或遠程主機。

## 📋 前置需求

### 必要軟體
- **Docker Desktop** (Windows/Mac) 或 **Docker Engine** (Linux)
- **Docker Compose** (通常包含在 Docker Desktop 中)
- **LM Studio** (在主機上運行，用於圖片分析)

### 系統需求
- **RAM**: 最少 2GB，推薦 4GB+
- **磁盤空間**: 最少 1GB
- **網路**: 需要訪問 Docker Hub 下載基礎映像

## 🚀 快速開始

### 1. 準備環境

```bash
# 克隆專案 (如果還沒有)
git clone <repository-url>
cd mhws-tool-1

# 確保 LM Studio 正在運行
# 開發環境: http://192.168.50.4:1234
# 生產環境: http://192.168.50.171:1234
```

### 2. 開發環境部署 (LM Studio: 192.168.50.4)

```bash
# Windows PowerShell - 使用便捷腳本
.\scripts\deploy-dev.ps1

# Linux/Mac - 使用便捷腳本
./scripts/deploy-dev.sh

# 或者直接使用主腳本
# Windows PowerShell
.\scripts\deploy.ps1 -Environment dev -LMStudioHost "192.168.50.4"

# Linux/Mac
./scripts/deploy.sh --env dev --lm-studio-host "192.168.50.4"
```

### 3. 生產環境部署 (LM Studio: 192.168.50.171)

```bash
# Windows PowerShell - 使用便捷腳本
.\scripts\deploy-prod.ps1 -Build

# Linux/Mac - 使用便捷腳本
./scripts/deploy-prod.sh --build

# 或者直接使用主腳本
# Windows PowerShell
.\scripts\deploy.ps1 -Environment prod -LMStudioHost "192.168.50.171" -Build

# Linux/Mac
./scripts/deploy.sh --env prod --lm-studio-host "192.168.50.171" --build
```

## 📁 文件結構

### 部署腳本說明

本專案提供兩種類型的部署腳本：

1. **便捷腳本** (推薦使用)
   - `deploy-dev.ps1/sh`: 開發環境部署，自動使用 `192.168.50.4` 作為 LM Studio 主機
   - `deploy-prod.ps1/sh`: 生產環境部署，自動使用 `192.168.50.171` 作為 LM Studio 主機

2. **主腳本** (需要手動指定參數)
   - `deploy.ps1/sh`: 通用部署腳本，**必須**指定 LM Studio 主機地址

## 📁 文件結構

```
mhws-tool-1/
├── Dockerfile                 # Docker 映像定義
├── docker-compose.yml         # 生產環境配置
├── docker-compose.dev.yml     # 開發環境配置
├── .dockerignore              # Docker 忽略文件
├── docker/
│   └── nginx.conf             # Nginx 反向代理配置
└── scripts/
    ├── deploy.ps1             # Windows 主部署腳本 (需要 LM Studio 地址)
    ├── deploy.sh              # Linux/Mac 主部署腳本 (需要 LM Studio 地址)
    ├── deploy-dev.ps1         # Windows 開發環境便捷腳本 (192.168.50.4)
    ├── deploy-dev.sh          # Linux/Mac 開發環境便捷腳本 (192.168.50.4)
    ├── deploy-prod.ps1        # Windows 生產環境便捷腳本 (192.168.50.171)
    └── deploy-prod.sh         # Linux/Mac 生產環境便捷腳本 (192.168.50.171)
```

## ⚙️ 配置選項

### 環境變數

| 變數名 | 預設值 | 說明 |
|--------|--------|------|
| `NODE_ENV` | `production` | Node.js 環境 |
| `PORT` | `3000` | 應用端口 |
| `HOST` | `0.0.0.0` | 綁定主機 |
| `LM_STUDIO_ENDPOINT` | 動態設定 | LM Studio API 端點 (基於部署腳本參數) |

### LM Studio 主機配置

| 環境 | LM Studio 主機 | 完整端點 |
|------|----------------|----------|
| 開發環境 | `192.168.50.4` | `http://192.168.50.4:1234/v1/chat/completions` |
| 生產環境 | `192.168.50.171` | `http://192.168.50.171:1234/v1/chat/completions` |

### Docker Compose 配置

#### 開發環境 (`docker-compose.dev.yml`)
- 單一容器部署
- 直接暴露端口 3000
- 簡化配置，適合開發和測試

#### 生產環境 (`docker-compose.yml`)
- 多容器部署 (應用 + Nginx)
- Nginx 反向代理
- 負載均衡和快取
- SSL 支援 (需要配置證書)

## 🔧 部署腳本選項

### 便捷部署腳本 (推薦)

#### 開發環境 (192.168.50.4)

```powershell
# Windows PowerShell
.\scripts\deploy-dev.ps1                    # 基本部署
.\scripts\deploy-dev.ps1 -Build             # 強制重建
.\scripts\deploy-dev.ps1 -Clean -Build      # 清理後重建
```

```bash
# Linux/Mac
./scripts/deploy-dev.sh                     # 基本部署
./scripts/deploy-dev.sh --build             # 強制重建
./scripts/deploy-dev.sh --clean --build     # 清理後重建
```

#### 生產環境 (192.168.50.171)

```powershell
# Windows PowerShell
.\scripts\deploy-prod.ps1                   # 基本部署
.\scripts\deploy-prod.ps1 -Build            # 強制重建
.\scripts\deploy-prod.ps1 -Clean -Build     # 清理後重建
```

```bash
# Linux/Mac
./scripts/deploy-prod.sh                    # 基本部署
./scripts/deploy-prod.sh --build            # 強制重建
./scripts/deploy-prod.sh --clean --build    # 清理後重建
```

### 主部署腳本 (需要指定 LM Studio 地址)

#### Windows PowerShell (`deploy.ps1`)

```powershell
# 必須指定 LM Studio 主機地址
.\scripts\deploy.ps1 -LMStudioHost "192.168.50.4" -Environment dev
.\scripts\deploy.ps1 -LMStudioHost "192.168.50.171" -Environment prod -Build
.\scripts\deploy.ps1 -LMStudioHost "192.168.50.4" -Clean -Build

# 自定義 LM Studio 主機
.\scripts\deploy.ps1 -LMStudioHost "192.168.1.100" -Environment dev
```

#### Linux/Mac Bash (`deploy.sh`)

```bash
# 必須指定 LM Studio 主機地址
./scripts/deploy.sh --lm-studio-host "192.168.50.4" --env dev
./scripts/deploy.sh --lm-studio-host "192.168.50.171" --env prod --build
./scripts/deploy.sh --lm-studio-host "192.168.50.4" --clean --build

# 自定義 LM Studio 主機
./scripts/deploy.sh --lm-studio-host "192.168.1.100" --env dev

# 查看幫助
./scripts/deploy.sh --help
```

## 🌐 訪問應用

部署成功後，你可以通過以下 URL 訪問應用：

### 開發環境
- **主應用**: http://localhost:3000
- **健康檢查**: http://localhost:3000/health
- **API**: http://localhost:3000/api/

### 生產環境
- **主應用**: http://localhost (Nginx 代理)
- **直接訪問**: http://localhost:3000
- **健康檢查**: http://localhost:3000/health

## 🔍 故障排除

### 常見問題

#### 1. LM Studio 連接失敗
```bash
# 檢查開發環境 LM Studio 是否運行
curl http://192.168.50.4:1234/v1/models

# 檢查生產環境 LM Studio 是否運行
curl http://192.168.50.171:1234/v1/models

# 檢查 Docker 網路連接 (開發環境)
docker exec mhw-talisman-analyzer-dev curl http://192.168.50.4:1234/v1/models

# 檢查 Docker 網路連接 (生產環境)
docker exec mhw-talisman-analyzer curl http://192.168.50.171:1234/v1/models
```

#### 2. 端口衝突
```bash
# 檢查端口使用情況
netstat -an | findstr :3000  # Windows
lsof -i :3000                # Linux/Mac

# 停止衝突的服務
docker-compose -f docker-compose.dev.yml down
```

#### 3. 映像建置失敗
```bash
# 清理 Docker 快取
docker system prune -a

# 重新建置
docker-compose -f docker-compose.dev.yml build --no-cache
```

### 查看日誌

```bash
# 查看所有服務日誌
docker-compose -f docker-compose.dev.yml logs -f

# 查看特定服務日誌
docker-compose -f docker-compose.dev.yml logs -f mhw-talisman-analyzer

# 查看最近的日誌
docker-compose -f docker-compose.dev.yml logs --tail=50 -f
```

### 進入容器除錯

```bash
# 進入應用容器
docker exec -it mhw-talisman-analyzer-dev sh

# 檢查文件系統
docker exec mhw-talisman-analyzer-dev ls -la /app

# 檢查進程
docker exec mhw-talisman-analyzer-dev ps aux
```

## 🔒 安全考量

### 生產環境建議

1. **使用 HTTPS**
   - 配置 SSL 證書
   - 啟用 Nginx HTTPS 配置

2. **網路安全**
   - 使用防火牆限制訪問
   - 配置適當的 CORS 設定

3. **容器安全**
   - 定期更新基礎映像
   - 使用非 root 用戶運行

4. **資料保護**
   - 定期備份配置和日誌
   - 使用 Docker secrets 管理敏感資料

## 📊 監控和維護

### 健康檢查

```bash
# 檢查容器狀態
docker ps

# 檢查健康狀態
curl http://localhost:3000/health

# 檢查資源使用
docker stats
```

### 更新部署

```bash
# 拉取最新代碼
git pull

# 重新部署
./scripts/deploy.sh --build

# 或者手動更新
docker-compose -f docker-compose.dev.yml down
docker-compose -f docker-compose.dev.yml up -d --build
```

## 🌍 遠程部署

### 部署到另一台主機

1. **準備目標主機**
   ```bash
   # 安裝 Docker 和 Docker Compose
   # 克隆專案代碼
   ```

2. **配置 LM Studio 地址**
   ```bash
   # 如果需要使用不同的 LM Studio 主機地址
   # 可以直接使用主部署腳本並指定地址
   ```

3. **部署**
   ```bash
   # 使用預設的開發/生產環境
   ./scripts/deploy-dev.sh --build      # 開發環境 (192.168.50.4)
   ./scripts/deploy-prod.sh --build     # 生產環境 (192.168.50.171)
   
   # 或使用自定義 LM Studio 地址
   ./scripts/deploy.sh --env prod --lm-studio-host "192.168.1.100" --build
   ```

### Docker Swarm 部署 (可選)

如果需要多主機部署，可以考慮使用 Docker Swarm：

```bash
# 初始化 Swarm
docker swarm init

# 部署 Stack
docker stack deploy -c docker-compose.yml mhw-analyzer
```

## 💡 最佳實踐

1. **開發流程**
   - 使用開發環境進行測試
   - 確認功能正常後再部署到生產環境

2. **資源管理**
   - 定期清理未使用的映像和容器
   - 監控磁盤空間使用

3. **備份策略**
   - 定期備份配置文件
   - 保存重要的分析歷史資料

4. **版本控制**
   - 為 Docker 映像打標籤
   - 保留穩定版本以便回滾

## 🆘 支援

如果遇到問題，請檢查：

1. **Docker 日誌**: `docker-compose logs -f`
2. **LM Studio 狀態**: 
   - 開發環境: 確認 `http://192.168.50.4:1234` 可訪問
   - 生產環境: 確認 `http://192.168.50.171:1234` 可訪問
3. **網路連接**: 檢查防火牆和端口設定，確保可以訪問 LM Studio 主機
4. **資源使用**: 確認有足夠的 RAM 和磁盤空間
5. **腳本權限**: Linux/Mac 系統確保腳本有執行權限 (`chmod +x scripts/*.sh`)

---

🎮 享受使用魔物獵人荒野護石分析器！