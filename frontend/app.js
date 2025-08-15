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

        // Make upload area focusable for accessibility
        uploadArea.setAttribute('tabindex', '0');
        uploadArea.setAttribute('role', 'button');
        uploadArea.setAttribute('aria-label', '點擊或拖放圖片文件到這裡上傳');

        uploadArea.addEventListener('click', () => fileInput.click());
        uploadArea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInput.click();
            }
        });
        
        uploadArea.addEventListener('dragover', this.handleDragOver.bind(this));
        uploadArea.addEventListener('dragleave', this.handleDragLeave.bind(this));
        uploadArea.addEventListener('drop', this.handleDrop.bind(this));
        fileInput.addEventListener('change', this.handleFileSelect.bind(this));

        // Global keyboard shortcuts
        document.addEventListener('keydown', this.handleGlobalKeyDown.bind(this));
        
        // Clipboard paste
        document.addEventListener('paste', this.handlePaste.bind(this));

        // Window events
        window.addEventListener('beforeunload', this.saveHistory.bind(this));
        
        // Prevent default drag behaviors on document
        document.addEventListener('dragover', (e) => e.preventDefault());
        document.addEventListener('drop', (e) => e.preventDefault());
    }

    handleGlobalKeyDown(e) {
        // Ctrl/Cmd + O: Open file dialog
        if ((e.ctrlKey || e.metaKey) && e.key === 'o') {
            e.preventDefault();
            document.getElementById('fileInput').click();
        }
        
        // Ctrl/Cmd + V: Paste from clipboard (handled in handlePaste)
        if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
            const uploadArea = document.getElementById('uploadArea');
            uploadArea.style.borderColor = '#63b3ed';
            uploadArea.style.backgroundColor = '#1a202c';
            
            setTimeout(() => {
                uploadArea.style.borderColor = '';
                uploadArea.style.backgroundColor = '';
            }, 200);
        }
        
        // Escape: Clear current selection
        if (e.key === 'Escape') {
            this.clearResult();
        }
    }

    handleDragOver(e) {
        e.preventDefault();
        e.stopPropagation();
        
        const uploadArea = document.getElementById('uploadArea');
        uploadArea.classList.add('dragover');
        
        // Show drag feedback
        const dragTypes = Array.from(e.dataTransfer.types);
        if (dragTypes.includes('Files')) {
            e.dataTransfer.dropEffect = 'copy';
            this.updateDragFeedback('拖放圖片到這裡', 'success');
        } else {
            e.dataTransfer.dropEffect = 'none';
            this.updateDragFeedback('只支援圖片文件', 'error');
        }
    }

    handleDragLeave(e) {
        e.preventDefault();
        e.stopPropagation();
        
        // Only remove dragover if leaving the upload area completely
        const uploadArea = document.getElementById('uploadArea');
        const rect = uploadArea.getBoundingClientRect();
        const x = e.clientX;
        const y = e.clientY;
        
        if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
            uploadArea.classList.remove('dragover');
            this.resetDragFeedback();
        }
    }

    handleDrop(e) {
        e.preventDefault();
        e.stopPropagation();
        
        const uploadArea = document.getElementById('uploadArea');
        uploadArea.classList.remove('dragover');
        this.resetDragFeedback();
        
        const files = e.dataTransfer.files;
        
        if (files.length === 0) {
            this.showResult('❌ 沒有檢測到文件', 'error');
            return;
        }
        
        if (files.length > 1) {
            this.showResult('❌ 一次只能上傳一個圖片文件', 'error');
            return;
        }
        
        this.processFile(files[0]);
    }

    updateDragFeedback(message, type) {
        const uploadArea = document.getElementById('uploadArea');
        const titleElement = uploadArea.querySelector('.upload-title');
        const descElement = uploadArea.querySelector('.upload-description');
        
        if (titleElement && descElement) {
            titleElement.textContent = message;
            descElement.style.display = 'none';
            
            if (type === 'error') {
                uploadArea.style.borderColor = '#f56565';
                uploadArea.style.backgroundColor = '#2d1b1b';
            } else {
                uploadArea.style.borderColor = '#48bb78';
                uploadArea.style.backgroundColor = '#1a2e1a';
            }
        }
    }

    resetDragFeedback() {
        const uploadArea = document.getElementById('uploadArea');
        const titleElement = uploadArea.querySelector('.upload-title');
        const descElement = uploadArea.querySelector('.upload-description');
        
        if (titleElement && descElement) {
            titleElement.textContent = '上傳護石截圖';
            descElement.style.display = 'block';
            uploadArea.style.borderColor = '';
            uploadArea.style.backgroundColor = '';
        }
    }

    handleFileSelect(e) {
        const files = e.target.files;
        
        if (files.length === 0) {
            return;
        }
        
        if (files.length > 1) {
            this.showResult('❌ 一次只能選擇一個圖片文件，已選擇第一個文件', 'error');
        }
        
        this.processFile(files[0]);
        
        // Clear the input so the same file can be selected again
        e.target.value = '';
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



    processFile(file, source = null) {
        // Enhanced file validation
        const validation = this.validateFile(file);
        if (!validation.valid) {
            this.showResult(`❌ ${validation.error}`, 'error');
            return;
        }

        this.selectedFile = file;
        this.enableButtons();
        this.updateUploadAreaWithFile(file, source);
        this.showPreview(file);

        const fileName = source || file.name;
        const fileSize = (file.size / 1024 / 1024).toFixed(2);
        this.showResult(`✅ 已選擇文件: ${fileName} (${fileSize} MB)`, 'success');
    }

    validateFile(file) {
        // Check if file exists
        if (!file) {
            return { valid: false, error: '沒有選擇文件' };
        }

        // Check file type
        const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
        if (!allowedTypes.includes(file.type.toLowerCase())) {
            return { 
                valid: false, 
                error: `不支援的文件格式: ${file.type}。支援格式: JPEG, PNG, GIF, WebP` 
            };
        }

        // Check file size (10MB limit)
        const maxSize = 10 * 1024 * 1024; // 10MB
        if (file.size > maxSize) {
            const fileSize = (file.size / 1024 / 1024).toFixed(2);
            return { 
                valid: false, 
                error: `文件太大: ${fileSize} MB。最大支援 10 MB` 
            };
        }

        // Check minimum file size (avoid empty files)
        if (file.size < 100) {
            return { 
                valid: false, 
                error: '文件太小，可能是空文件或損壞的圖片' 
            };
        }

        // Check file name
        if (file.name && file.name.length > 255) {
            return { 
                valid: false, 
                error: '文件名太長，請重新命名文件' 
            };
        }

        return { valid: true };
    }

    updateUploadAreaWithFile(file, source = null) {
        const uploadArea = document.getElementById('uploadArea');
        const fileName = source || file.name;
        const fileSize = (file.size / 1024 / 1024).toFixed(2);
        
        // Update upload area to show selected file
        uploadArea.innerHTML = `
            <div class="upload-icon">✅</div>
            <h3 class="upload-title">已選擇文件</h3>
            <div class="selected-file-info">
                <div class="file-name">${fileName}</div>
                <div class="file-details">
                    <span class="file-size">${fileSize} MB</span>
                    <span class="file-type">${file.type}</span>
                </div>
            </div>
            <p class="upload-hint">點擊選擇其他文件或拖放新文件替換</p>
        `;
        
        // Add selected state styling
        uploadArea.classList.add('file-selected');
    }

    resetUploadArea() {
        const uploadArea = document.getElementById('uploadArea');
        uploadArea.classList.remove('file-selected');
        
        uploadArea.innerHTML = `
            <div class="upload-icon">📸</div>
            <h3 class="upload-title">上傳護石截圖</h3>
            <p class="upload-description">拖放護石截圖到這裡，或點擊選擇文件</p>
            <p class="upload-hint">💡 或者按 <kbd>Ctrl+V</kbd> 貼上剪貼簿中的截圖</p>
            <div class="upload-formats">支援格式：JPEG, PNG, GIF, WebP</div>
        `;
    }

    showPreview(file) {
        const reader = new FileReader();
        // Show loading state
        const previewSection = document.getElementById('previewSection');
        const imagePreview = document.getElementById('imagePreview');
        
        imagePreview.innerHTML = `
            <div class="preview-loading">
                <div class="loading-spinner"></div>
                <div class="loading-text">正在載入圖片預覽...</div>
            </div>
        `;
        previewSection.style.display = 'block';

        reader.onload = (e) => {
            // Create image element to get dimensions
            const img = new Image();
            img.onload = () => {
                const dimensions = `${img.width} x ${img.height}`;
                const aspectRatio = (img.width / img.height).toFixed(2);
                
                // Create enhanced preview with metadata
                imagePreview.innerHTML = `
                    <div class="preview-container">
                        <img src="${e.target.result}" class="preview-image" alt="預覽圖片" 
                             style="max-width: 100%; max-height: 400px; object-fit: contain;">
                        <div class="preview-metadata">
                            <div class="metadata-item">
                                <span class="metadata-label">尺寸:</span>
                                <span class="metadata-value">${dimensions} 像素</span>
                            </div>
                            <div class="metadata-item">
                                <span class="metadata-label">長寬比:</span>
                                <span class="metadata-value">${aspectRatio}:1</span>
                            </div>
                            <div class="metadata-item">
                                <span class="metadata-label">文件大小:</span>
                                <span class="metadata-value">${(file.size / 1024).toFixed(1)} KB</span>
                            </div>
                            <div class="metadata-item">
                                <span class="metadata-label">格式:</span>
                                <span class="metadata-value">${file.type}</span>
                            </div>
                        </div>
                    </div>
                `;
                
                // Update validation result with dimensions
                if (this.selectedFile === file) {
                    const fileName = file.name;
                    const fileSize = (file.size / 1024 / 1024).toFixed(2);
                    this.showResult(`✅ 已選擇文件: ${fileName} (${fileSize} MB, ${dimensions})`, 'success');
                }
            };
            
            img.onerror = () => {
                imagePreview.innerHTML = `
                    <div class="preview-error">
                        <div class="error-icon">⚠️</div>
                        <div class="error-message">無法預覽圖片</div>
                        <div class="error-details">圖片可能已損壞或格式不正確</div>
                    </div>
                `;
            };
            
            img.src = e.target.result;
            previewSection.style.display = 'block';
        };
        
        reader.onerror = () => {
            this.showResult('❌ 無法讀取文件，請檢查文件是否損壞', 'error');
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
        this.resetUploadArea();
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