# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 專案概述

魔物獵人荒野護石分析器 - 一個使用 LM Studio 視覺語言模型分析遊戲護石截圖的 Web 應用程式。應用採用 Node.js/Express 後端配合前端 JavaScript，將護石技能和鑲嵌槽資訊轉換為 CSV 格式。

## 常用開發命令

### 基礎開發
```bash
# 安裝依賴
npm install

# 啟動開發伺服器（使用 nodemon 熱重載）
npm run dev

# 啟動生產伺服器
npm start
# 或
node start-server.js

# 測試 LM Studio 客戶端
node test-lmstudio-client.js

# 測試圖片處理服務
node test-image-processing.js
```

### Docker 部署
```bash
# Windows - 開發環境部署
.\scripts\deploy.ps1 -Environment dev

# Windows - 生產環境部署
.\scripts\deploy.ps1 -Environment prod -Build

# Linux/Mac - 開發環境部署
./scripts/deploy.sh --env dev

# Linux/Mac - 生產環境部署
./scripts/deploy.sh --env prod --build
```

## 核心架構

### 後端架構（三層服務模式）

1. **Server 層** (`backend/server.js`)
   - Express 應用主體，管理中介軟體、路由和錯誤處理
   - 整合所有服務層元件
   - 提供 RESTful API 端點

2. **服務層** (`backend/services/`)
   - `ConfigService.js`: 配置管理，自動生成預設配置
   - `LMStudioClient.js`: LM Studio API 通訊，處理重試和錯誤
   - `ImageProcessingService.js`: 圖片壓縮和優化（使用 Sharp）

3. **API 端點**
   - `/health`: 健康檢查
   - `/api/config`: 獲取應用配置
   - `/api/test-connection`: 測試 LM Studio 連接
   - `/api/analyze`: 分析上傳的圖片檔案
   - `/api/analyze-base64`: 分析 base64 格式圖片

### 前端架構

1. **APIClient 類** (`frontend/app.js`)
   - 封裝所有 API 通訊邏輯
   - 實現重試機制和超時處理
   - 錯誤處理和狀態管理

2. **ConnectionMonitor 類**
   - 定期檢查 LM Studio 連接狀態
   - 視覺化連接狀態指示器
   - 自動重連機制

3. **UI 元件**
   - 拖放上傳區域
   - 剪貼簿貼上支援 (Ctrl+V)
   - 結果顯示和 CSV 複製功能
   - 分析歷史記錄（localStorage）

### 關鍵整合點

1. **LM Studio 通訊**
   - 端點: `http://localhost:1234/v1/chat/completions`（可配置）
   - 使用視覺語言模型分析圖片
   - 包含提示詞模板 (`prompt.txt`)

2. **圖片處理流程**
   - 接收多種格式（JPEG, PNG, GIF, WebP）
   - Sharp 自動壓縮和優化
   - Base64 編碼傳輸至 LM Studio

3. **CSV 輸出格式**
   - 固定 5 行格式：3 行技能 + 2 行鑲嵌槽
   - 自動解析 LM Studio 回應並格式化

## Docker 環境特性

- **開發環境**: 單容器，直接暴露端口 3000
- **生產環境**: 雙容器（應用 + Nginx），反向代理配置
- **LM Studio 連接**: 使用 `host.docker.internal` 訪問主機服務

## 重要配置

配置文件位於 `config/config.json`，包含：
- LM Studio 連接設定（端點、模型、超時、重試）
- 上傳限制（檔案大小、類型）
- 圖片壓縮品質設定

## 測試策略

- 單元測試：`test-lmstudio-client.js`、`test-image-processing.js`
- 整合測試：HTML 測試頁面（`test-*.html`）
- 健康檢查：`scripts/health-check.js`

## 注意事項

1. **必須先啟動 LM Studio** 並載入支援視覺的模型
2. **前端使用原生 JavaScript**，無框架依賴
3. **配置自動生成**：首次運行會自動創建預設配置
4. **日誌目錄**：`logs/` 用於存儲應用日誌
- 開發環境與佈署環境皆為windows