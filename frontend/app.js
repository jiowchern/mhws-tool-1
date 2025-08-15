// API Communication Layer
class APIClient {
    constructor(baseURL) {
        this.baseURL = baseURL;
        this.defaultTimeout = 30000; // 30 seconds
        this.maxRetries = 3;
        this.retryDelay = 1000; // 1 second
    }

    /**
     * Create a fetch request with timeout and retry logic
     * @param {string} endpoint - API endpoint
     * @param {object} options - Fetch options
     * @param {number} attempt - Current attempt number
     * @returns {Promise<Response>} Fetch response
     */
    async fetchWithRetry(endpoint, options = {}, attempt = 1) {
        const url = `${this.baseURL}${endpoint}`;
        const timeout = options.timeout || this.defaultTimeout;
        
        // Create abort controller for timeout
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeout);
        
        // Merge options with defaults
        const fetchOptions = {
            signal: controller.signal,
            headers: {
                'Accept': 'application/json',
                ...options.headers
            },
            ...options
        };

        try {
            console.log(`API Request [${attempt}/${this.maxRetries}]: ${options.method || 'GET'} ${url}`);
            
            const response = await fetch(url, fetchOptions);
            clearTimeout(timeoutId);
            
            // Check if response is ok
            if (!response.ok) {
                const errorText = await response.text();
                let errorMessage;
                
                try {
                    const errorJson = JSON.parse(errorText);
                    errorMessage = errorJson.error?.message || errorJson.message || `HTTP ${response.status}`;
                } catch {
                    errorMessage = errorText || `HTTP ${response.status} ${response.statusText}`;
                }
                
                throw new APIError(errorMessage, response.status, errorJson?.error?.code);
            }
            
            return response;
            
        } catch (error) {
            clearTimeout(timeoutId);
            
            // Handle different error types
            if (error.name === 'AbortError') {
                throw new APIError(`請求超時 (${timeout}ms)`, 408, 'TIMEOUT');
            }
            
            if (error instanceof APIError) {
                throw error;
            }
            
            // Network or other errors
            const isNetworkError = error.message.includes('fetch') || 
                                 error.code === 'ECONNREFUSED' || 
                                 error.code === 'ENOTFOUND';
            
            if (isNetworkError && attempt < this.maxRetries) {
                console.warn(`Network error, retrying in ${this.retryDelay}ms...`);
                await this.delay(this.retryDelay * attempt);
                return this.fetchWithRetry(endpoint, options, attempt + 1);
            }
            
            throw new APIError(
                isNetworkError ? '網路連接失敗，請檢查網路連接' : error.message,
                0,
                'NETWORK_ERROR'
            );
        }
    }

    /**
     * GET request
     * @param {string} endpoint - API endpoint
     * @param {object} options - Request options
     * @returns {Promise<object>} Response data
     */
    async get(endpoint, options = {}) {
        const response = await this.fetchWithRetry(endpoint, {
            method: 'GET',
            ...options
        });
        
        return await response.json();
    }

    /**
     * POST request with JSON body
     * @param {string} endpoint - API endpoint
     * @param {object} data - Request data
     * @param {object} options - Request options
     * @returns {Promise<object>} Response data
     */
    async post(endpoint, data = null, options = {}) {
        const requestOptions = {
            method: 'POST',
            ...options
        };

        if (data && !options.body && !(data instanceof FormData)) {
            requestOptions.headers = {
                'Content-Type': 'application/json',
                ...options.headers
            };
            requestOptions.body = JSON.stringify(data);
        } else if (data instanceof FormData) {
            requestOptions.body = data;
        } else if (options.body) {
            requestOptions.body = options.body;
        }

        const response = await this.fetchWithRetry(endpoint, requestOptions);
        return await response.json();
    }

    /**
     * Upload file with progress tracking
     * @param {string} endpoint - API endpoint
     * @param {File} file - File to upload
     * @param {object} options - Upload options
     * @param {function} onProgress - Progress callback
     * @returns {Promise<object>} Response data
     */
    async uploadFile(endpoint, file, options = {}, onProgress = null) {
        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            const formData = new FormData();
            
            formData.append(options.fieldName || 'image', file);
            
            // Add additional form fields
            if (options.additionalFields) {
                Object.entries(options.additionalFields).forEach(([key, value]) => {
                    formData.append(key, value);
                });
            }

            // Progress tracking
            if (onProgress) {
                xhr.upload.addEventListener('progress', (e) => {
                    if (e.lengthComputable) {
                        const percentComplete = (e.loaded / e.total) * 100;
                        onProgress(percentComplete, e.loaded, e.total);
                    }
                });
            }

            // Handle response
            xhr.addEventListener('load', () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                    try {
                        const response = JSON.parse(xhr.responseText);
                        resolve(response);
                    } catch (error) {
                        reject(new APIError('無效的響應格式', xhr.status, 'INVALID_RESPONSE'));
                    }
                } else {
                    try {
                        const errorResponse = JSON.parse(xhr.responseText);
                        reject(new APIError(
                            errorResponse.error?.message || '上傳失敗',
                            xhr.status,
                            errorResponse.error?.code
                        ));
                    } catch {
                        reject(new APIError(`上傳失敗: HTTP ${xhr.status}`, xhr.status, 'UPLOAD_ERROR'));
                    }
                }
            });

            // Handle errors
            xhr.addEventListener('error', () => {
                reject(new APIError('網路錯誤', 0, 'NETWORK_ERROR'));
            });

            xhr.addEventListener('timeout', () => {
                reject(new APIError('上傳超時', 408, 'TIMEOUT'));
            });

            // Set timeout
            xhr.timeout = options.timeout || this.defaultTimeout;

            // Send request
            xhr.open('POST', `${this.baseURL}${endpoint}`);
            xhr.send(formData);
        });
    }

    /**
     * Delay utility for retry logic
     * @param {number} ms - Milliseconds to delay
     * @returns {Promise} Promise that resolves after delay
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Check API health
     * @returns {Promise<object>} Health status
     */
    async checkHealth() {
        return await this.get('/health');
    }

    /**
     * Get configuration
     * @returns {Promise<object>} Configuration data
     */
    async getConfig() {
        return await this.get('/config');
    }

    /**
     * Update configuration
     * @param {object} config - New configuration
     * @returns {Promise<object>} Updated configuration
     */
    async updateConfig(config) {
        return await this.post('/config', config);
    }

    /**
     * Test LM Studio connection
     * @returns {Promise<object>} Connection test result
     */
    async testConnection() {
        return await this.get('/test-connection');
    }

    /**
     * Test image processing
     * @param {File} file - Image file
     * @param {function} onProgress - Progress callback
     * @returns {Promise<object>} Processing result
     */
    async testImageProcessing(file, onProgress = null) {
        return await this.uploadFile('/test-image-processing', file, {
            fieldName: 'image'
        }, onProgress);
    }

    /**
     * Analyze image (file upload)
     * @param {File} file - Image file
     * @param {function} onProgress - Progress callback
     * @returns {Promise<object>} Analysis result
     */
    async analyzeImage(file, onProgress = null) {
        return await this.uploadFile('/analyze', file, {
            fieldName: 'image'
        }, onProgress);
    }

    /**
     * Analyze base64 image
     * @param {string} imageData - Base64 image data
     * @param {string} customPrompt - Optional custom prompt
     * @returns {Promise<object>} Analysis result
     */
    async analyzeBase64Image(imageData, customPrompt = null) {
        const data = { image: imageData };
        if (customPrompt) {
            data.customPrompt = customPrompt;
        }
        
        return await this.post('/analyze-base64', data, {
            timeout: 60000 // 60 seconds for analysis
        });
    }
}

// Custom API Error class
class APIError extends Error {
    constructor(message, status = 0, code = null) {
        super(message);
        this.name = 'APIError';
        this.status = status;
        this.code = code;
    }

    toString() {
        return `${this.name}: ${this.message} (${this.status}${this.code ? `, ${this.code}` : ''})`;
    }
}

// Connection Monitor for API health
class ConnectionMonitor {
    constructor(apiClient) {
        this.apiClient = apiClient;
        this.isOnline = true;
        this.lastCheck = null;
        this.checkInterval = 30000; // 30 seconds
        this.intervalId = null;
        this.listeners = [];
    }

    /**
     * Start monitoring connection
     */
    start() {
        this.checkConnection();
        this.intervalId = setInterval(() => {
            this.checkConnection();
        }, this.checkInterval);

        // Listen to online/offline events
        window.addEventListener('online', () => {
            console.log('Network connection restored');
            this.checkConnection();
        });

        window.addEventListener('offline', () => {
            console.log('Network connection lost');
            this.setConnectionStatus(false);
        });
    }

    /**
     * Stop monitoring
     */
    stop() {
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }
    }

    /**
     * Check API connection
     */
    async checkConnection() {
        try {
            const result = await this.apiClient.checkHealth();
            this.setConnectionStatus(true);
            this.lastCheck = new Date();
            return true;
        } catch (error) {
            console.warn('Connection check failed:', error.message);
            this.setConnectionStatus(false);
            return false;
        }
    }

    /**
     * Set connection status and notify listeners
     * @param {boolean} isOnline - Connection status
     */
    setConnectionStatus(isOnline) {
        if (this.isOnline !== isOnline) {
            this.isOnline = isOnline;
            this.notifyListeners(isOnline);
        }
    }

    /**
     * Add connection status listener
     * @param {function} callback - Callback function
     */
    addListener(callback) {
        this.listeners.push(callback);
    }

    /**
     * Remove connection status listener
     * @param {function} callback - Callback function
     */
    removeListener(callback) {
        this.listeners = this.listeners.filter(listener => listener !== callback);
    }

    /**
     * Notify all listeners of connection status change
     * @param {boolean} isOnline - Connection status
     */
    notifyListeners(isOnline) {
        this.listeners.forEach(callback => {
            try {
                callback(isOnline);
            } catch (error) {
                console.error('Connection listener error:', error);
            }
        });
    }

    /**
     * Get connection status
     * @returns {object} Connection status info
     */
    getStatus() {
        return {
            isOnline: this.isOnline,
            lastCheck: this.lastCheck,
            checkInterval: this.checkInterval
        };
    }
}

// Main frontend application
class ImageAnalyzer {
    constructor() {
        this.config = null;
        this.selectedFile = null;
        this.analysisHistory = [];
        this.API_BASE = '/api';
        this.apiClient = new APIClient(this.API_BASE);
        this.connectionMonitor = new ConnectionMonitor(this.apiClient);
        this.init();
    }

    async init() {
        try {
            await this.loadConfig();
            this.setupEventListeners();
            this.loadHistory();
            await this.checkClipboardPermissions();
            await this.testConnection();
            this.setupConnectionMonitoring();
            console.log('Image Analyzer initialized successfully');
        } catch (error) {
            console.error('Failed to initialize:', error);
            this.showStatus('初始化失敗: ' + error.message, 'error');
        }
    }

    async checkClipboardPermissions() {
        try {
            // Check if clipboard API is available
            if (!navigator.clipboard) {
                console.warn('Clipboard API not available');
                return;
            }

            // Try to query clipboard permissions
            if (navigator.permissions && navigator.permissions.query) {
                try {
                    const permission = await navigator.permissions.query({ name: 'clipboard-read' });
                    console.log('Clipboard permission status:', permission.state);
                    
                    if (permission.state === 'denied') {
                        this.showClipboardPermissionHint('剪貼簿權限被拒絕，請在瀏覽器設定中允許剪貼簿存取');
                    }
                } catch (permError) {
                    // Permission query not supported, that's okay
                    console.log('Clipboard permission query not supported');
                }
            }

            // Show helpful hint about clipboard usage
            this.showClipboardUsageHint();

        } catch (error) {
            console.warn('Clipboard permission check failed:', error);
        }
    }

    showClipboardPermissionHint(message) {
        const hint = document.createElement('div');
        hint.className = 'clipboard-hint error';
        hint.innerHTML = `
            <div style="display: flex; align-items: center; gap: 8px;">
                <span>⚠️</span>
                <span>${message}</span>
            </div>
        `;
        
        document.body.appendChild(hint);
        
        setTimeout(() => hint.classList.add('show'), 100);
        setTimeout(() => {
            hint.classList.remove('show');
            setTimeout(() => document.body.removeChild(hint), 300);
        }, 5000);
    }

    showClipboardUsageHint() {
        // Show hint only once per session
        if (sessionStorage.getItem('clipboard-hint-shown')) {
            return;
        }

        const hint = document.createElement('div');
        hint.className = 'clipboard-hint';
        hint.innerHTML = `
            <div style="display: flex; align-items: center; gap: 8px;">
                <span>💡</span>
                <span>使用 Win+Shift+S 截圖後按 Ctrl+V 快速貼上</span>
            </div>
        `;
        
        document.body.appendChild(hint);
        
        setTimeout(() => hint.classList.add('show'), 2000);
        setTimeout(() => {
            hint.classList.remove('show');
            setTimeout(() => document.body.removeChild(hint), 300);
        }, 8000);

        sessionStorage.setItem('clipboard-hint-shown', 'true');
    }

    setupConnectionMonitoring() {
        // Add connection status listener
        this.connectionMonitor.addListener((isOnline) => {
            if (isOnline) {
                this.showStatus('✅ 服務器連接正常', 'success');
            } else {
                this.showStatus('❌ 服務器連接中斷，請檢查網路連接', 'error');
            }
        });

        // Start monitoring
        this.connectionMonitor.start();
    }

    setupClipboardMonitoring() {
        // Monitor focus events to potentially check clipboard
        let lastFocusTime = Date.now();
        
        window.addEventListener('focus', async () => {
            const now = Date.now();
            // Only check if window was unfocused for more than 2 seconds
            if (now - lastFocusTime > 2000) {
                await this.checkClipboardContent();
            }
            lastFocusTime = now;
        });

        window.addEventListener('blur', () => {
            lastFocusTime = Date.now();
        });
    }

    async checkClipboardContent() {
        try {
            if (!navigator.clipboard || !navigator.clipboard.read) {
                return;
            }

            // Try to read clipboard content
            const clipboardItems = await navigator.clipboard.read();
            let hasImage = false;

            for (const item of clipboardItems) {
                if (item.types.some(type => type.startsWith('image/'))) {
                    hasImage = true;
                    break;
                }
            }

            if (hasImage && !this.selectedFile) {
                this.showClipboardImageAvailable();
            }

        } catch (error) {
            // Clipboard access denied or not supported, ignore silently
            console.log('Clipboard content check failed:', error.message);
        }
    }

    showClipboardImageAvailable() {
        const hint = document.createElement('div');
        hint.className = 'clipboard-hint success';
        hint.innerHTML = `
            <div style="display: flex; align-items: center; gap: 8px; cursor: pointer;" onclick="document.dispatchEvent(new KeyboardEvent('keydown', {key: 'v', ctrlKey: true}))">
                <span>📋</span>
                <span>檢測到剪貼簿中有圖片，按 Ctrl+V 貼上</span>
            </div>
        `;
        
        document.body.appendChild(hint);
        
        setTimeout(() => hint.classList.add('show'), 100);
        setTimeout(() => {
            hint.classList.remove('show');
            setTimeout(() => {
                if (document.body.contains(hint)) {
                    document.body.removeChild(hint);
                }
            }, 300);
        }, 4000);
    }

    async loadConfig() {
        try {
            const result = await this.apiClient.getConfig();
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
        
        // Clipboard change detection (if supported)
        if ('clipboard' in navigator) {
            this.setupClipboardMonitoring();
        }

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
        try {
            // Check if clipboard API is available
            if (!e.clipboardData && !navigator.clipboard) {
                this.showResult('❌ 瀏覽器不支援剪貼簿功能', 'error');
                return;
            }

            e.preventDefault();
            
            // Show immediate feedback
            this.showClipboardFeedback('檢查剪貼簿內容...', 'loading');

            // Try to get clipboard data
            let clipboardData = null;
            let imageFile = null;
            let imageData = null;

            // Method 1: Use clipboardData from paste event (most reliable)
            if (e.clipboardData) {
                clipboardData = e.clipboardData;
                const result = await this.extractImageFromClipboardData(clipboardData);
                if (result.success) {
                    imageFile = result.file;
                    imageData = result.data;
                }
            }

            // Method 2: Use modern Clipboard API as fallback
            if (!imageFile && navigator.clipboard && navigator.clipboard.read) {
                try {
                    const clipboardItems = await navigator.clipboard.read();
                    const result = await this.extractImageFromClipboardItems(clipboardItems);
                    if (result.success) {
                        imageFile = result.file;
                        imageData = result.data;
                    }
                } catch (clipboardError) {
                    console.warn('Clipboard API failed:', clipboardError);
                    // Continue with the original method
                }
            }

            if (imageFile) {
                this.showClipboardFeedback('✅ 找到剪貼簿圖片', 'success');
                
                // Add clipboard-specific metadata
                const clipboardInfo = {
                    source: '剪貼簿圖片',
                    timestamp: new Date().toLocaleString('zh-TW'),
                    method: clipboardData ? 'paste-event' : 'clipboard-api'
                };

                // Process the image with enhanced validation
                await this.processClipboardImage(imageFile, clipboardInfo);
            } else {
                this.handleClipboardNoImage(e.clipboardData);
            }

        } catch (error) {
            console.error('Clipboard paste error:', error);
            this.showResult(`❌ 剪貼簿處理失敗: ${error.message}`, 'error');
        }
    }

    async extractImageFromClipboardData(clipboardData) {
        try {
            const items = clipboardData.items;
            
            // Look for image items
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                
                if (item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    if (file && file.size > 0) {
                        return {
                            success: true,
                            file: file,
                            data: {
                                type: item.type,
                                kind: item.kind,
                                size: file.size
                            }
                        };
                    }
                }
            }

            return { success: false, error: 'No valid image found' };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    async extractImageFromClipboardItems(clipboardItems) {
        try {
            for (const clipboardItem of clipboardItems) {
                for (const type of clipboardItem.types) {
                    if (type.startsWith('image/')) {
                        const blob = await clipboardItem.getType(type);
                        if (blob && blob.size > 0) {
                            // Convert blob to file
                            const file = new File([blob], `clipboard-image.${type.split('/')[1]}`, {
                                type: type,
                                lastModified: Date.now()
                            });

                            return {
                                success: true,
                                file: file,
                                data: {
                                    type: type,
                                    size: blob.size,
                                    method: 'clipboard-api'
                                }
                            };
                        }
                    }
                }
            }

            return { success: false, error: 'No image found in clipboard items' };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    async processClipboardImage(imageFile, clipboardInfo) {
        try {
            // Enhanced validation for clipboard images
            const validation = this.validateClipboardImage(imageFile);
            if (!validation.valid) {
                this.showResult(`❌ 剪貼簿圖片驗證失敗: ${validation.error}`, 'error');
                return;
            }

            // Process the image
            this.selectedFile = imageFile;
            this.enableButtons();
            this.updateUploadAreaWithClipboardFile(imageFile, clipboardInfo);
            this.showPreview(imageFile);

            const fileSize = (imageFile.size / 1024 / 1024).toFixed(2);
            this.showResult(`✅ 已貼上剪貼簿圖片 (${fileSize} MB) - ${clipboardInfo.timestamp}`, 'success');

        } catch (error) {
            this.showResult(`❌ 處理剪貼簿圖片失敗: ${error.message}`, 'error');
        }
    }

    validateClipboardImage(file) {
        // Basic validation first
        const basicValidation = this.validateFile(file);
        if (!basicValidation.valid) {
            return basicValidation;
        }

        // Additional clipboard-specific validation
        if (!file.type) {
            return { 
                valid: false, 
                error: '無法確定剪貼簿圖片格式' 
            };
        }

        // Check for suspicious file sizes (too small might be corrupted)
        if (file.size < 50) {
            return { 
                valid: false, 
                error: '剪貼簿圖片太小，可能已損壞' 
            };
        }

        return { valid: true };
    }

    handleClipboardNoImage(clipboardData) {
        let message = '❌ 剪貼簿中沒有找到圖片';
        let suggestions = [];

        if (clipboardData) {
            const items = clipboardData.items;
            const types = [];
            
            for (let i = 0; i < items.length; i++) {
                types.push(items[i].type);
            }

            if (types.length === 0) {
                suggestions.push('剪貼簿是空的');
            } else if (types.some(type => type.startsWith('text/'))) {
                suggestions.push('剪貼簿包含文字內容');
            } else {
                suggestions.push(`剪貼簿包含: ${types.join(', ')}`);
            }
        }

        suggestions.push('請使用 Win+Shift+S 截圖後再貼上');
        suggestions.push('或者直接拖放圖片文件');

        const fullMessage = message + '\n\n💡 建議:\n' + suggestions.map(s => `• ${s}`).join('\n');
        this.showResult(fullMessage, 'error');
    }

    showClipboardFeedback(message, type) {
        // Show temporary feedback in the upload area
        const uploadArea = document.getElementById('uploadArea');
        const originalContent = uploadArea.innerHTML;
        
        const icons = {
            loading: '🔄',
            success: '✅',
            error: '❌'
        };

        uploadArea.innerHTML = `
            <div class="clipboard-feedback ${type}">
                <div class="feedback-icon">${icons[type]}</div>
                <div class="feedback-message">${message}</div>
            </div>
        `;

        // Reset after a short delay if it's not a success
        if (type !== 'success') {
            setTimeout(() => {
                if (uploadArea.innerHTML.includes('clipboard-feedback')) {
                    uploadArea.innerHTML = originalContent;
                }
            }, 2000);
        }
    }

    updateUploadAreaWithClipboardFile(file, clipboardInfo) {
        const uploadArea = document.getElementById('uploadArea');
        const fileSize = (file.size / 1024 / 1024).toFixed(2);
        
        uploadArea.innerHTML = `
            <div class="upload-icon">📋</div>
            <h3 class="upload-title">已貼上剪貼簿圖片</h3>
            <div class="selected-file-info">
                <div class="file-name">剪貼簿圖片 - ${clipboardInfo.timestamp}</div>
                <div class="file-details">
                    <span class="file-size">${fileSize} MB</span>
                    <span class="file-type">${file.type}</span>
                    <span class="file-method">${clipboardInfo.method}</span>
                </div>
            </div>
            <p class="upload-hint">點擊選擇其他文件或按 Ctrl+V 貼上新圖片</p>
        `;
        
        uploadArea.classList.add('file-selected', 'clipboard-source');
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
            const result = await this.apiClient.testConnection();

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
            if (error instanceof APIError) {
                this.showStatus(`❌ 連接錯誤: ${error.message}`, 'error');
            } else {
                this.showStatus(`❌ 未知錯誤: ${error.message}`, 'error');
            }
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
            const result = await this.apiClient.testImageProcessing(
                this.selectedFile,
                (progress, loaded, total) => {
                    const percent = Math.round(progress);
                    testBtn.innerHTML = `<span class="btn-icon">📤</span>上傳中 ${percent}%`;
                }
            );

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
            if (error instanceof APIError) {
                this.showResult(`❌ API 錯誤: ${error.message}`, 'error');
            } else {
                this.showResult(`❌ 未知錯誤: ${error.message}`, 'error');
            }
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
                    const result = await this.apiClient.analyzeBase64Image(e.target.result);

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
                    if (error instanceof APIError) {
                        let errorMessage = `❌ API 錯誤: ${error.message}`;
                        
                        // Provide specific guidance based on error type
                        if (error.code === 'TIMEOUT') {
                            errorMessage += '\n\n💡 建議: 圖片分析超時，請嘗試:\n• 使用較小的圖片\n• 檢查 LM Studio 是否正常運行\n• 稍後再試';
                        } else if (error.code === 'NETWORK_ERROR') {
                            errorMessage += '\n\n💡 建議: 網路連接問題，請檢查:\n• 網路連接是否正常\n• LM Studio 服務是否啟動\n• 防火牆設定';
                        }
                        
                        this.showResult(errorMessage, 'error');
                    } else {
                        this.showResult(`❌ 未知錯誤: ${error.message}`, 'error');
                    }
                } finally {
                    analyzeBtn.innerHTML = originalText;
                    this.enableButtons();
                    this.showLoading(false);
                }
            };
            
            reader.onerror = () => {
                this.showResult('❌ 文件讀取失敗，請檢查文件是否損壞', 'error');
                analyzeBtn.innerHTML = originalText;
                this.enableButtons();
                this.showLoading(false);
            };
            
            reader.readAsDataURL(this.selectedFile);

        } catch (error) {
            this.showResult(`❌ 文件處理錯誤: ${error.message}`, 'error');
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