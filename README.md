# 魔物獵人荒野護石分析器

一個基於 LM Studio 的智能護石截圖分析工具，能夠自動識別魔物獵人荒野遊戲中的護石技能和鑲嵌槽資訊，並輸出為 CSV 格式。

## 🎮 功能特色

- **智能圖片分析**：使用 LM Studio 的視覺語言模型分析護石截圖
- **多種上傳方式**：支援拖放、文件選擇、剪貼簿貼上 (Ctrl+V)
- **圖片優化**：自動壓縮和優化圖片以提高分析準確度
- **CSV 輸出**：標準化的 CSV 格式，方便數據處理
- **分析歷史**：本地儲存最近 10 次分析結果
- **響應式設計**：支援桌面、平板、手機等各種設備
- **深色主題**：護眼的深色界面設計

## 🚀 快速開始

### 前置需求

1. **Node.js** (版本 16 或更高)
2. **LM Studio** 並運行支援視覺的模型 (如 LLaVA)

### 安裝步驟

1. 克隆專案
```bash
git clone <repository-url>
cd mhws-tool-1
```

2. 安裝依賴
```bash
npm install
```

3. 啟動 LM Studio
   - 下載並安裝 [LM Studio](https://lmstudio.ai/)
   - 載入支援視覺的模型 (推薦: llava-v1.6-mistral-7b)
   - 啟動本地服務器 (預設: http://localhost:1234)

4. 啟動應用
```bash
npm start
# 或
node start-server.js
```

5. 開啟瀏覽器訪問 `http://localhost:3000`

## 📖 使用說明

1. **確認連接**：頁面載入後會自動測試 LM Studio 連接
2. **上傳圖片**：
   - 拖放護石截圖到上傳區域
   - 點擊選擇文件
   - 使用 Win+Shift+S 截圖後按 Ctrl+V 貼上
3. **分析護石**：點擊「分析護石」按鈕開始分析
4. **複製結果**：點擊「複製 CSV」按鈕複製結果到剪貼簿
5. **查看歷史**：在歷史區域查看之前的分析結果

## 🏗️ 專案結構

```
mhws-tool-1/
├── backend/                 # 後端服務
│   ├── services/           # 服務層
│   │   ├── ConfigService.js      # 配置管理
│   │   ├── LMStudioClient.js     # LM Studio 通信
│   │   └── ImageProcessingService.js # 圖片處理
│   └── server.js           # Express 服務器
├── frontend/               # 前端界面
│   ├── index.html         # 主頁面
│   ├── styles.css         # 樣式文件
│   └── app.js             # 前端邏輯
├── config/                # 配置文件
│   └── config.json        # 應用配置
├── .kiro/                 # Kiro 規格文件
│   └── specs/
└── prompt.txt             # 分析提示詞
```

## ⚙️ 配置

應用會自動創建 `config/config.json` 配置文件，你可以修改以下設定：

```json
{
  "lmStudio": {
    "endpoint": "http://localhost:1234/v1/chat/completions",
    "model": "llava-v1.6-mistral-7b",
    "timeout": 30000,
    "maxRetries": 3,
    "maxTokens": 500,
    "temperature": 0.1
  },
  "upload": {
    "maxFileSize": "10MB",
    "allowedTypes": ["image/jpeg", "image/png", "image/gif", "image/webp"],
    "compressionQuality": 0.8
  }
}
```

## 🧪 測試

專案包含多個測試腳本：

```bash
# 測試 LM Studio 客戶端
node test-lmstudio-client.js

# 測試圖片處理服務
node test-image-processing.js

# 使用測試界面
# 開啟 test-upload.html 在瀏覽器中
```

## 📝 CSV 輸出格式

分析結果會輸出為 5 行 CSV 格式：

```
技能1名稱,技能1等級
技能2名稱,技能2等級
技能3名稱,技能3等級
護甲槽1,護甲槽2,護甲槽3
武器槽1,武器槽2,武器槽3
```

範例：
```
會心擊【屬性】,3
挑戰者,1
,0
1,2,0
0,0,0
```

## 🛠️ 開發

### 已完成的任務

- [x] 專案結構和配置系統
- [x] 後端 API 基礎架構
- [x] LM Studio 通信客戶端
- [x] 圖片上傳和處理後端
- [x] 前端 HTML 結構和樣式

### 進行中的任務

- [ ] 前端圖片上傳功能
- [ ] 剪貼簿貼上圖片功能
- [ ] 前端 API 通信層
- [ ] 結果顯示和使用者互動
- [x] Docker 部署配置
- [ ] 完整工作流程整合
- [ ] 全面錯誤處理和驗證

## 🤝 貢獻

歡迎提交 Issue 和 Pull Request！

## 📄 授權

MIT License

## 🙏 致謝

- [LM Studio](https://lmstudio.ai/) - 提供本地 LLM 運行環境
- [Sharp](https://sharp.pixelplumbing.com/) - 高效能圖片處理
- [Express.js](https://expressjs.com/) - Web 應用框架