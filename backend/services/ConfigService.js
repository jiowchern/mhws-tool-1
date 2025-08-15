const fs = require('fs');
const path = require('path');

class ConfigService {
    constructor() {
        this.configPath = path.join(__dirname, '../../config/config.json');
        this.defaultConfig = {
            lmStudio: {
                endpoint: "http://localhost:1234/v1/chat/completions",
                model: "llava-v1.6-mistral-7b",
                timeout: 30000,
                maxRetries: 3,
                maxTokens: 500,
                temperature: 0.1
            },
            upload: {
                maxFileSize: "10MB",
                allowedTypes: ["image/jpeg", "image/png", "image/gif", "image/webp"],
                compressionQuality: 0.8
            },
            ui: {
                theme: "light",
                language: "zh-TW",
                showHistory: true,
                maxHistoryItems: 10
            }
        };
        this.config = null;
        this.loadConfig();
    }

    loadConfig() {
        try {
            // Check if config file exists
            if (!fs.existsSync(this.configPath)) {
                console.log('Configuration file not found, creating default configuration');
                this.createDefaultConfig();
                return;
            }

            // Load existing config
            const configData = fs.readFileSync(this.configPath, 'utf8');
            const parsedConfig = JSON.parse(configData);
            
            // Validate and merge with defaults
            this.config = this.validateAndMergeConfig(parsedConfig);
            console.log('Configuration loaded successfully');
            
        } catch (error) {
            console.error('Error loading configuration:', error.message);
            console.log('Using default configuration');
            this.config = { ...this.defaultConfig };
        }
    }

    createDefaultConfig() {
        try {
            // Ensure config directory exists
            const configDir = path.dirname(this.configPath);
            if (!fs.existsSync(configDir)) {
                fs.mkdirSync(configDir, { recursive: true });
            }

            // Write default config
            fs.writeFileSync(this.configPath, JSON.stringify(this.defaultConfig, null, 2));
            this.config = { ...this.defaultConfig };
            console.log('Default configuration file created');
            
        } catch (error) {
            console.error('Error creating default configuration:', error.message);
            this.config = { ...this.defaultConfig };
        }
    }

    validateAndMergeConfig(userConfig) {
        const mergedConfig = { ...this.defaultConfig };
        
        try {
            // Validate and merge lmStudio settings
            if (userConfig.lmStudio) {
                if (typeof userConfig.lmStudio.endpoint === 'string') {
                    mergedConfig.lmStudio.endpoint = userConfig.lmStudio.endpoint;
                }
                if (typeof userConfig.lmStudio.model === 'string') {
                    mergedConfig.lmStudio.model = userConfig.lmStudio.model;
                }
                if (typeof userConfig.lmStudio.timeout === 'number' && userConfig.lmStudio.timeout > 0) {
                    mergedConfig.lmStudio.timeout = userConfig.lmStudio.timeout;
                }
                if (typeof userConfig.lmStudio.maxRetries === 'number' && userConfig.lmStudio.maxRetries >= 0) {
                    mergedConfig.lmStudio.maxRetries = userConfig.lmStudio.maxRetries;
                }
                if (typeof userConfig.lmStudio.maxTokens === 'number' && userConfig.lmStudio.maxTokens > 0) {
                    mergedConfig.lmStudio.maxTokens = userConfig.lmStudio.maxTokens;
                }
                if (typeof userConfig.lmStudio.temperature === 'number' && 
                    userConfig.lmStudio.temperature >= 0 && 
                    userConfig.lmStudio.temperature <= 2) {
                    mergedConfig.lmStudio.temperature = userConfig.lmStudio.temperature;
                }
            }

            // Validate and merge upload settings
            if (userConfig.upload) {
                if (typeof userConfig.upload.maxFileSize === 'string') {
                    mergedConfig.upload.maxFileSize = userConfig.upload.maxFileSize;
                }
                if (Array.isArray(userConfig.upload.allowedTypes)) {
                    mergedConfig.upload.allowedTypes = userConfig.upload.allowedTypes;
                }
                if (typeof userConfig.upload.compressionQuality === 'number' && 
                    userConfig.upload.compressionQuality > 0 && 
                    userConfig.upload.compressionQuality <= 1) {
                    mergedConfig.upload.compressionQuality = userConfig.upload.compressionQuality;
                }
            }

            // Validate and merge UI settings
            if (userConfig.ui) {
                if (typeof userConfig.ui.theme === 'string') {
                    mergedConfig.ui.theme = userConfig.ui.theme;
                }
                if (typeof userConfig.ui.language === 'string') {
                    mergedConfig.ui.language = userConfig.ui.language;
                }
                if (typeof userConfig.ui.showHistory === 'boolean') {
                    mergedConfig.ui.showHistory = userConfig.ui.showHistory;
                }
                if (typeof userConfig.ui.maxHistoryItems === 'number' && userConfig.ui.maxHistoryItems > 0) {
                    mergedConfig.ui.maxHistoryItems = userConfig.ui.maxHistoryItems;
                }
            }

        } catch (error) {
            console.warn('Error validating configuration, using defaults:', error.message);
        }

        return mergedConfig;
    }

    getConfig() {
        return this.config;
    }

    updateConfig(newConfig) {
        try {
            const validatedConfig = this.validateAndMergeConfig(newConfig);
            fs.writeFileSync(this.configPath, JSON.stringify(validatedConfig, null, 2));
            this.config = validatedConfig;
            console.log('Configuration updated successfully');
            return true;
        } catch (error) {
            console.error('Error updating configuration:', error.message);
            return false;
        }
    }

    reloadConfig() {
        this.loadConfig();
        return this.config;
    }
}

module.exports = ConfigService;