// Main frontend application
class ImageAnalyzer {
    constructor() {
        this.config = null;
        this.selectedFile = null;
        this.analysisHistory = [];
        this.API_BASE = '/api';
        this.init();
    }

    async init() {
        try {
            await this.loadConfig();
            this.setupEventListeners();
            this.loadHistory();
            await this.testConnection();
            console.log('Image Analyzer initialized successfully');
        } catch (error) {
            console.error('Failed to initialize:', error);
            this.showStatus('初始化失敗: ' + error.message, 'error');
        }
    }

    async loadConfig() {
        try {
            const response = await fetch(`${this.API_BASE}/config`);
            const result = await response.json();
            if (result.success) {
                this.config = result.data;
                console.log('Configuration loaded:', this.config);
            } else {
                throw new Error('Failed to load configuration');
            }
        } catch (error) {
            console.warn('Using default configuration:', error.message);
            this.config = {
                lmStudio: {
                    endpoint: "http://localhost:1234/v1/chat/completions",
                    model: "llava-v1.6-mistral-7b",
                    timeout: 30000,
                    maxRetries: 3
                }
            };
        }
    }

    setupEventListeners() {
        // File input and drag-drop
        const uploadArea = document.getElementById('uploadArea');
        const fileInput = document.getElementById('fileInput');

        uploadArea.addEventListener('click', () => fileInput.click());
        uploadArea.addEventListener('dragover', this.handleDragOver.bind(this));
        uploadArea.addEventListener('dragleave', this.handleDragLeave.bind(this));
        uploadArea.addEventListener('drop', this.handleDrop.bind(this));
        fileInput.addEventListener('change', this.handleFileSelect.bind(this));

        // Clipboard paste
        document.addEventListener('paste', this.handlePaste.bind(this));
        document.addEventListener('keydown', this.handleKeyDown.bind(this));

        // Window events
        window.addEventListener('beforeunload', this.saveHistory.bind(this));
    }

    handleDragOver(e) {
        e.preventDefault();
        document.getElementById('uploadArea').classList.add('dragover');
    }

    handleDragLeave(e) {
        e.preventDefault();
        document.getElementById('uploadArea').classList.remove('dragover');
    }

    handleDrop(e) {
        e.preventDefault();
        document.getElementById('uploadArea').classList.remove('dragover');
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            this.processFile(files[0]);
        }
    }

    handleFileSelect(e) {
        if (e.target.files.length > 0) {
            this.processFile(e.target.files[0]);
        }
    }

    async handlePaste(e) {
        e.preventDefault();
        const items = e.clipboardData.items;
        let imageFile = null;

        for (let i = 0; i < items.length; i++) {
            if (items[i].type.indexOf('image') !== -1) {
                imageFile = items[i].getAsFile();
                break;
            }
        }

        if (imageFile) {
            this.showResult('正在處理剪貼簿圖片...', 'loading');
            this.processFile(imageFile, '剪貼簿圖片');
        } else {
            this.showResult('剪貼簿中沒有找到圖片，請先用 Win+Shift+S 截圖', 'error');
        }
    }

    handleKeyDown(e) {
        if (e.ctrlKey && e.key === 'v') {
            const uploadArea = document.getElementById('uploadArea');
            uploadArea.style.borderColor = '#007bff';
            uploadArea.style.backgroundColor = '#f8f9ff';
            
            setTimeout(() => {
                uploadArea.style.borderColor = '';
                uploadArea.style.backgroundColor = '';
            }, 200);
        }
    }

    processFile(file, source = null) {
        if (!file.type.startsWith('image/')) {
            this.showResult('請選擇圖片文件', 'error');
            return;
        }

        this.selectedFile = file;
        this.enableButtons();
        this.showPreview(file);

        const fileName = source || file.name;
        const fileSize = (file.size / 1024 / 1024).toFixed(2);
        this.showResult(`✅ 已選擇文件: ${fileName} (${fileSize} MB)`, 'success');
    }

    showPreview(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const previewSection = document.getElementById('previewSection');
            const imagePreview = document.getElementById('imagePreview');
            
            imagePreview.innerHTML = `<img src="${e.target.result}" class="preview-image" alt="預覽圖片">`;
            previewSection.style.display = 'block';
        };
        reader.readAsDataURL(file);
    }

    enableButtons() {
        document.getElementById('analyzeBtn').disabled = false;
        document.getElementById('testProcessingBtn').disabled = false;
    }

    disableButtons() {
        document.getElementById('analyzeBtn').disabled = true;
        document.getElementById('testProcessingBtn').disabled = true;
    }

    showStatus(message, type = 'loading') {
        const statusCard = document.getElementById('connectionStatus');
        const statusIcon = statusCard.querySelector('.status-icon');
        const statusText = statusCard.querySelector('.status-text');

        statusCard.className = `status-card status ${type}`;
        statusText.textContent = message;

        const icons = {
            success: '✅',
            error: '❌',
            loading: '🔄'
        };

        statusIcon.textContent = icons[type] || '🔄';
    }

    showResult(message, type = 'loading') {
        const resultsSection = document.getElementById('resultsSection');
        const result = document.getElementById('result');
        const copyBtn = document.getElementById('copyBtn');

        result.textContent = message;
        result.className = `result-content ${type}`;
        resultsSection.style.display = 'block';

        // Show copy button for successful CSV results
        if (type === 'success' && message.includes('CSV 輸出:')) {
            copyBtn.style.display = 'inline-flex';
        } else {
            copyBtn.style.display = 'none';
        }
    }

    showLoading(show = true) {
        const overlay = document.getElementById('loadingOverlay');
        overlay.style.display = show ? 'flex' : 'none';
    }

    async testConnection() {
        this.showStatus('檢查 LM Studio 連接中...', 'loading');

        try {
            const response = await fetch(`${this.API_BASE}/test-connection`);
            const result = await response.json();

            if (result.success) {
                let message = `✅ LM Studio 連接成功 - ${result.data.message}`;
                if (result.data.availableModels && result.data.availableModels.length > 0) {
                    message += `\n可用模型: ${result.data.availableModels.slice(0, 3).join(', ')}`;
                    if (result.data.availableModels.length > 3) {
                        message += ` 等 ${result.data.availableModels.length} 個模型`;
                    }
                }
                this.showStatus(message, 'success');
            } else {
                this.showStatus(`❌ LM Studio 連接失敗: ${result.error.message}`, 'error');
            }
        } catch (error) {
            this.showStatus(`❌ 連接錯誤: ${error.message}`, 'error');
        }
    }

    async testImageProcessing() {
        if (!this.selectedFile) {
            this.showResult('請先選擇圖片文件或使用 Ctrl+V 貼上截圖', 'error');
            return;
        }

        const testBtn = document.getElementById('testProcessingBtn');
        const originalText = testBtn.innerHTML;
        testBtn.innerHTML = '<span class="btn-icon">⏳</span>處理中...';
        testBtn.disabled = true;

        this.showResult('🔧 正在測試圖片處理功能...', 'loading');

        try {
            const formData = new FormData();
            formData.append('image', this.selectedFile);

            const response = await fetch(`${this.API_BASE}/test-image-processing`, {
                method: 'POST',
                body: formData
            });

            const result = await response.json();

            if (result.success) {
                const processing = result.data.processing;
                const output = `✅ 圖片處理測試成功！

📊 處理結果:
- 是否優化: ${processing.optimized ? '是' : '否'}
- 原始大小: ${(processing.originalSize / 1024).toFixed(2)} KB
- 處理後大小: ${(processing.processedSize / 1024).toFixed(2)} KB
- 壓縮比例: ${processing.compressionRatio.toFixed(2)}

📐 圖片尺寸:
- 原始: ${processing.dimensions.original.width} x ${processing.dimensions.original.height}
- 處理後: ${processing.dimensions.processed.width} x ${processing.dimensions.processed.height}

💡 圖片處理功能正常，可以進行完整分析`;

                this.showResult(output, 'success');
            } else {
                this.showResult(`❌ 圖片處理測試失敗: ${result.error.message}\n詳細: ${result.error.details}`, 'error');
            }
        } catch (error) {
            this.showResult(`❌ 請求錯誤: ${error.message}`, 'error');
        } finally {
            testBtn.innerHTML = originalText;
            testBtn.disabled = false;
        }
    }

    async analyzeImage() {
        if (!this.selectedFile) {
            this.showResult('請先選擇圖片文件或使用 Ctrl+V 貼上截圖', 'error');
            return;
        }

        const analyzeBtn = document.getElementById('analyzeBtn');
        const originalText = analyzeBtn.innerHTML;
        analyzeBtn.innerHTML = '<span class="btn-icon">⏳</span>分析中...';
        this.disableButtons();
        this.showLoading(true);

        try {
            // Use base64 method for better compatibility
            const reader = new FileReader();
            reader.onload = async (e) => {
                try {
                    const response = await fetch(`${this.API_BASE}/analyze-base64`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            image: e.target.result
                        })
                    });

                    const result = await response.json();

                    if (result.success) {
                        const output = `✅ 分析成功！

📊 CSV 輸出:
${result.data.csvOutput}

⏱️ 處理時間: ${result.data.processingTime}秒
🕐 時間戳: ${result.data.timestamp}

🤖 模型資訊:
- 模型: ${result.data.metadata?.model || 'N/A'}
- 使用 Token: ${result.data.metadata?.tokensUsed || 'N/A'}
- CSV 行數: ${result.data.metadata?.linesCount || 'N/A'}

💡 提示: 你可以點擊「複製 CSV」按鈕複製結果`;

                        this.showResult(output, 'success');
                        this.addToHistory(result.data.csvOutput, result.data.timestamp);
                    } else {
                        this.showResult(`❌ 分析失敗: ${result.error.message}\n詳細: ${result.error.details}`, 'error');
                    }
                } catch (error) {
                    this.showResult(`❌ 請求錯誤: ${error.message}`, 'error');
                } finally {
                    analyzeBtn.innerHTML = originalText;
                    this.enableButtons();
                    this.showLoading(false);
                }
            };
            reader.readAsDataURL(this.selectedFile);

        } catch (error) {
            this.showResult(`❌ 文件讀取錯誤: ${error.message}`, 'error');
            analyzeBtn.innerHTML = originalText;
            this.enableButtons();
            this.showLoading(false);
        }
    }

    copyToClipboard() {
        const result = document.getElementById('result');
        const text = result.textContent;
        
        // Extract CSV data from the result
        const csvMatch = text.match(/CSV 輸出:\n([\s\S]*?)\n\n/);
        if (csvMatch) {
            const csvData = csvMatch[1];
            navigator.clipboard.writeText(csvData).then(() => {
                const copyBtn = document.getElementById('copyBtn');
                const originalText = copyBtn.innerHTML;
                copyBtn.innerHTML = '<span class="btn-icon">✅</span>已複製';
                setTimeout(() => {
                    copyBtn.innerHTML = originalText;
                }, 2000);
            }).catch(err => {
                console.error('Failed to copy:', err);
                alert('複製失敗，請手動選擇文字複製');
            });
        }
    }

    clearResult() {
        document.getElementById('result').innerHTML = '';
        document.getElementById('imagePreview').innerHTML = '';
        document.getElementById('fileInput').value = '';
        document.getElementById('previewSection').style.display = 'none';
        document.getElementById('resultsSection').style.display = 'none';
        this.selectedFile = null;
        this.disableButtons();
    }

    addToHistory(csvOutput, timestamp) {
        const historyItem = {
            id: Date.now(),
            csvOutput,
            timestamp,
            date: new Date(timestamp).toLocaleString('zh-TW')
        };

        this.analysisHistory.unshift(historyItem);
        
        // Keep only last 10 items
        if (this.analysisHistory.length > 10) {
            this.analysisHistory = this.analysisHistory.slice(0, 10);
        }

        this.updateHistoryDisplay();
        this.saveHistory();
    }

    updateHistoryDisplay() {
        const historySection = document.getElementById('historySection');
        const historyList = document.getElementById('historyList');

        if (this.analysisHistory.length === 0) {
            historySection.style.display = 'none';
            return;
        }

        historySection.style.display = 'block';
        historyList.innerHTML = this.analysisHistory.map(item => `
            <div class="history-item" onclick="app.selectHistoryItem('${item.id}')">
                <div class="history-item-header">
                    <strong>分析結果 #${item.id}</strong>
                    <span class="history-item-time">${item.date}</span>
                </div>
                <div class="history-item-content">${item.csvOutput}</div>
            </div>
        `).join('');
    }

    selectHistoryItem(id) {
        const item = this.analysisHistory.find(h => h.id == id);
        if (item) {
            const output = `📋 歷史記錄 #${id}

📊 CSV 輸出:
${item.csvOutput}

🕐 分析時間: ${item.date}

💡 提示: 你可以點擊「複製 CSV」按鈕複製結果`;

            this.showResult(output, 'success');
        }
    }

    clearHistory() {
        if (confirm('確定要清除所有分析歷史嗎？')) {
            this.analysisHistory = [];
            this.updateHistoryDisplay();
            this.saveHistory();
        }
    }

    loadHistory() {
        try {
            const saved = localStorage.getItem('mhw-talisman-history');
            if (saved) {
                this.analysisHistory = JSON.parse(saved);
                this.updateHistoryDisplay();
            }
        } catch (error) {
            console.warn('Failed to load history:', error);
        }
    }

    saveHistory() {
        try {
            localStorage.setItem('mhw-talisman-history', JSON.stringify(this.analysisHistory));
        } catch (error) {
            console.warn('Failed to save history:', error);
        }
    }
}

// Global functions for HTML onclick handlers
let app;

function testConnection() {
    app.testConnection();
}

function testImageProcessing() {
    app.testImageProcessing();
}

function analyzeImage() {
    app.analyzeImage();
}

function copyToClipboard() {
    app.copyToClipboard();
}

function clearResult() {
    app.clearResult();
}

function clearHistory() {
    app.clearHistory();
}

function showAbout() {
    alert('魔物獵人荒野護石分析器 v1.0\n\n使用 LM Studio 技術智能分析護石截圖\n自動提取技能和鑲嵌槽資訊為 CSV 格式');
}

function showHelp() {
    alert('使用說明：\n\n1. 確保 LM Studio 正在運行\n2. 拖放護石截圖或按 Ctrl+V 貼上\n3. 點擊「分析護石」開始分析\n4. 複製 CSV 結果使用\n\n支援格式：JPEG, PNG, GIF, WebP');
}

function toggleTheme() {
    // 目前只有深色主題，未來可以擴展
    const themeToggle = document.getElementById('themeToggle');
    themeToggle.textContent = '🌙 深色主題 (當前)';
    
    // 可以在這裡添加淺色主題切換邏輯
    setTimeout(() => {
        themeToggle.textContent = '🌙 深色主題';
    }, 2000);
}

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    app = new ImageAnalyzer();
});