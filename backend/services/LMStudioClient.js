const fs = require('fs');
const path = require('path');

class LMStudioClient {
    constructor(configService) {
        this.configService = configService;
        this.promptCache = null;
        this.loadPrompt();
    }

    /**
     * Load the Monster Hunter Wilds prompt from prompt.txt
     */
    loadPrompt() {
        try {
            const promptPath = path.join(__dirname, '../../prompt.txt');
            this.promptCache = fs.readFileSync(promptPath, 'utf8').trim();
            console.log('Prompt loaded successfully from prompt.txt');
        } catch (error) {
            console.error('Failed to load prompt.txt:', error.message);
            // Fallback prompt if file is missing
            this.promptCache = `You will receive a screenshot from the "Monster Hunter Wilds" talisman screen.
Parse it and output EXACTLY 5 lines of CSV with no extra text.
Please analyze the image and provide the talisman data in CSV format.`;
        }
    }

    /**
     * Encode image buffer to base64 format for LM Studio
     * @param {Buffer} imageBuffer - The image buffer
     * @param {string} mimeType - The MIME type of the image
     * @returns {string} Base64 encoded image with data URL prefix
     */
    encodeImageForLMStudio(imageBuffer, mimeType = 'image/jpeg') {
        if (!Buffer.isBuffer(imageBuffer)) {
            throw new Error('Invalid image buffer provided');
        }

        const base64Data = imageBuffer.toString('base64');
        return `data:${mimeType};base64,${base64Data}`;
    }

    /**
     * Format the request payload for LM Studio API
     * @param {string} imageData - Base64 encoded image data
     * @param {string} customPrompt - Optional custom prompt (defaults to loaded prompt)
     * @returns {object} Formatted request payload
     */
    formatRequestPayload(imageData, customPrompt = null) {
        const config = this.configService.getConfig();
        const prompt = customPrompt || this.promptCache;

        return {
            model: config.lmStudio.model,
            messages: [
                {
                    role: "user",
                    content: [
                        {
                            type: "text",
                            text: prompt
                        },
                        {
                            type: "image_url",
                            image_url: {
                                url: imageData
                            }
                        }
                    ]
                }
            ],
            max_tokens: config.lmStudio.maxTokens || 500,
            temperature: config.lmStudio.temperature || 0.1,
            stream: false
        };
    }

    /**
     * Send HTTP request to LM Studio with retry logic
     * @param {object} payload - The request payload
     * @param {number} attempt - Current attempt number (for retry logic)
     * @returns {Promise<object>} LM Studio response
     */
    async sendRequest(payload, attempt = 1) {
        const config = this.configService.getConfig();
        const maxRetries = config.lmStudio.maxRetries || 3;
        const timeout = config.lmStudio.timeout || 30000;

        try {
            console.log(`Sending request to LM Studio (attempt ${attempt}/${maxRetries})`);
            
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), timeout);

            const response = await fetch(config.lmStudio.endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify(payload),
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`LM Studio API error: ${response.status} ${response.statusText} - ${errorText}`);
            }

            const responseData = await response.json();
            console.log('LM Studio request successful');
            return responseData;

        } catch (error) {
            console.error(`LM Studio request failed (attempt ${attempt}):`, error.message);

            // Handle specific error types
            if (error.name === 'AbortError') {
                throw new Error(`Request timeout after ${timeout}ms`);
            }

            if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
                throw new Error(`Cannot connect to LM Studio at ${config.lmStudio.endpoint}. Please ensure LM Studio is running.`);
            }

            // Retry logic
            if (attempt < maxRetries) {
                const retryDelay = Math.min(1000 * Math.pow(2, attempt - 1), 5000); // Exponential backoff, max 5s
                console.log(`Retrying in ${retryDelay}ms...`);
                await new Promise(resolve => setTimeout(resolve, retryDelay));
                return this.sendRequest(payload, attempt + 1);
            }

            // Max retries exceeded
            throw new Error(`Failed after ${maxRetries} attempts: ${error.message}`);
        }
    }

    /**
     * Parse and validate LM Studio response
     * @param {object} response - Raw LM Studio response
     * @returns {object} Parsed and validated response
     */
    parseResponse(response) {
        try {
            // Validate response structure
            if (!response || typeof response !== 'object') {
                throw new Error('Invalid response format: not an object');
            }

            if (!response.choices || !Array.isArray(response.choices) || response.choices.length === 0) {
                throw new Error('Invalid response format: no choices array');
            }

            const choice = response.choices[0];
            if (!choice.message || !choice.message.content) {
                throw new Error('Invalid response format: no message content');
            }

            const content = choice.message.content.trim();
            
            // Validate CSV format (should have exactly 5 lines)
            const lines = content.split('\n').filter(line => line.trim() !== '');
            if (lines.length !== 5) {
                console.warn(`Expected 5 CSV lines, got ${lines.length}. Content: ${content}`);
            }

            // Basic CSV validation - each line should have comma-separated values
            const invalidLines = lines.filter((line, index) => {
                // Lines 1-3 should have format: skill_name,level or ,0
                if (index < 3) {
                    return !line.match(/^[^,]*,\d+$/);
                }
                // Lines 4-5 should have format: slot1,slot2,slot3 (numbers 0-3)
                return !line.match(/^\d+,\d+,\d+$/);
            });

            if (invalidLines.length > 0) {
                console.warn('Some CSV lines have unexpected format:', invalidLines);
            }

            return {
                success: true,
                csvOutput: content,
                rawResponse: response,
                processingTime: response.usage ? response.usage.total_time : null,
                timestamp: new Date().toISOString(),
                metadata: {
                    model: response.model,
                    tokensUsed: response.usage ? response.usage.total_tokens : null,
                    linesCount: lines.length
                }
            };

        } catch (error) {
            console.error('Response parsing error:', error.message);
            return {
                success: false,
                error: {
                    code: 'RESPONSE_PARSE_ERROR',
                    message: 'Failed to parse LM Studio response',
                    details: error.message
                },
                rawResponse: response
            };
        }
    }

    /**
     * Main method to analyze image using LM Studio
     * @param {Buffer|string} imageData - Image buffer or base64 string
     * @param {string} mimeType - MIME type of the image (if imageData is Buffer)
     * @param {string} customPrompt - Optional custom prompt
     * @returns {Promise<object>} Analysis result
     */
    async analyzeImage(imageData, mimeType = 'image/jpeg', customPrompt = null) {
        try {
            console.log('Starting image analysis with LM Studio');

            // Handle different input formats
            let encodedImage;
            if (Buffer.isBuffer(imageData)) {
                encodedImage = this.encodeImageForLMStudio(imageData, mimeType);
            } else if (typeof imageData === 'string' && imageData.startsWith('data:image/')) {
                encodedImage = imageData;
            } else {
                throw new Error('Invalid image data format. Expected Buffer or base64 data URL string.');
            }

            // Format request payload
            const payload = this.formatRequestPayload(encodedImage, customPrompt);

            // Send request to LM Studio
            const startTime = Date.now();
            const response = await this.sendRequest(payload);
            const endTime = Date.now();

            // Parse and validate response
            const result = this.parseResponse(response);
            
            if (result.success) {
                result.processingTime = (endTime - startTime) / 1000; // Convert to seconds
                console.log(`Image analysis completed in ${result.processingTime}s`);
            }

            return result;

        } catch (error) {
            console.error('Image analysis error:', error.message);
            return {
                success: false,
                error: {
                    code: 'ANALYSIS_ERROR',
                    message: 'Failed to analyze image',
                    details: error.message
                },
                timestamp: new Date().toISOString()
            };
        }
    }

    /**
     * Test connection to LM Studio
     * @returns {Promise<object>} Connection test result
     */
    async testConnection() {
        try {
            const config = this.configService.getConfig();
            console.log(`Testing connection to LM Studio at ${config.lmStudio.endpoint}`);

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout for test

            const response = await fetch(config.lmStudio.endpoint.replace('/chat/completions', '/models'), {
                method: 'GET',
                headers: {
                    'Accept': 'application/json'
                },
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            if (response.ok) {
                const data = await response.json();
                return {
                    success: true,
                    message: 'Connection to LM Studio successful',
                    availableModels: data.data ? data.data.map(model => model.id) : []
                };
            } else {
                return {
                    success: false,
                    message: `Connection failed: ${response.status} ${response.statusText}`
                };
            }

        } catch (error) {
            return {
                success: false,
                message: `Connection test failed: ${error.message}`
            };
        }
    }

    /**
     * Reload prompt from file (useful for configuration updates)
     */
    reloadPrompt() {
        this.loadPrompt();
    }
}

module.exports = LMStudioClient;