const express = require('express');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const ConfigService = require('./services/ConfigService');
const LMStudioClient = require('./services/LMStudioClient');
const ImageProcessingService = require('./services/ImageProcessingService');

class Server {
    constructor() {
        this.app = express();
        this.configService = new ConfigService();
        this.lmStudioClient = new LMStudioClient(this.configService);
        this.imageProcessingService = new ImageProcessingService(this.configService);
        this.setupMiddleware();
        this.setupRoutes();
        this.setupErrorHandling();
    }

    setupMiddleware() {
        // CORS configuration
        this.app.use(cors({
            origin: process.env.NODE_ENV === 'production' ? false : true,
            credentials: true
        }));

        // Security middleware
        this.app.use((req, res, next) => {
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('X-Frame-Options', 'DENY');
            res.setHeader('X-XSS-Protection', '1; mode=block');
            next();
        });

        // Body parsing middleware with size limits
        this.app.use(express.json({ limit: '10mb' }));
        this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

        // Request logging middleware
        this.app.use((req, res, next) => {
            console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
            next();
        });

        // Static file serving
        this.app.use(express.static(path.join(__dirname, '../frontend')));
        this.app.use('/assets', express.static(path.join(__dirname, '../assets')));

        // Multer configuration for file uploads
        this.upload = multer({
            storage: multer.memoryStorage(),
            limits: {
                fileSize: 10 * 1024 * 1024, // 10MB limit
                files: 1
            },
            fileFilter: (req, file, cb) => {
                const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
                if (allowedTypes.includes(file.mimetype)) {
                    cb(null, true);
                } else {
                    cb(new Error('Invalid file type. Only JPEG, PNG, GIF, and WebP images are allowed.'));
                }
            }
        });
    }

    setupRoutes() {
        // API routes
        this.app.use('/api', this.createApiRoutes());

        // Health check endpoint
        this.app.get('/health', (req, res) => {
            res.json({ 
                success: true, 
                data: { 
                    status: 'healthy', 
                    timestamp: new Date().toISOString(),
                    version: '1.0.0'
                } 
            });
        });

        // Serve frontend for all non-API routes
        this.app.get('*', (req, res) => {
            res.sendFile(path.join(__dirname, '../frontend/index.html'));
        });
    }

    createApiRoutes() {
        const router = express.Router();

        // Request validation middleware for API routes
        router.use((req, res, next) => {
            // Add request ID for tracking
            req.requestId = Date.now().toString(36) + Math.random().toString(36).substr(2);
            res.setHeader('X-Request-ID', req.requestId);
            next();
        });

        // Configuration endpoints
        router.get('/config', this.handleGetConfig.bind(this));
        router.post('/config', this.validateConfigUpdate.bind(this), this.handleUpdateConfig.bind(this));

        // Image analysis endpoint (structure ready for implementation)
        router.post('/analyze', 
            this.upload.single('image'),
            this.validateAnalysisRequest.bind(this),
            this.handleImageAnalysis.bind(this)
        );

        // Analysis endpoint for base64 images (for clipboard paste)
        router.post('/analyze-base64',
            this.validateBase64AnalysisRequest.bind(this),
            this.handleBase64ImageAnalysis.bind(this)
        );

        // LM Studio connection test endpoint
        router.get('/test-connection', this.handleTestConnection.bind(this));

        // Image processing test endpoint
        router.post('/test-image-processing',
            this.upload.single('image'),
            this.validateAnalysisRequest.bind(this),
            this.handleTestImageProcessing.bind(this)
        );

        return router;
    }

    // Configuration handlers
    handleGetConfig(req, res) {
        try {
            const config = this.configService.getConfig();
            res.json({ 
                success: true, 
                data: config,
                requestId: req.requestId
            });
        } catch (error) {
            console.error(`Config retrieval error [${req.requestId}]:`, error);
            res.status(500).json({ 
                success: false, 
                error: { 
                    code: 'CONFIG_ERROR',
                    message: 'Failed to retrieve configuration',
                    details: error.message 
                },
                requestId: req.requestId
            });
        }
    }

    handleUpdateConfig(req, res) {
        try {
            const updateSuccess = this.configService.updateConfig(req.body);
            if (updateSuccess) {
                const updatedConfig = this.configService.getConfig();
                res.json({ 
                    success: true, 
                    data: updatedConfig,
                    requestId: req.requestId
                });
            } else {
                res.status(400).json({ 
                    success: false, 
                    error: { 
                        code: 'CONFIG_UPDATE_FAILED',
                        message: 'Failed to update configuration',
                        details: 'Configuration validation or file write failed'
                    },
                    requestId: req.requestId
                });
            }
        } catch (error) {
            console.error(`Config update error [${req.requestId}]:`, error);
            res.status(400).json({ 
                success: false, 
                error: { 
                    code: 'CONFIG_UPDATE_ERROR',
                    message: 'Failed to update configuration',
                    details: error.message 
                },
                requestId: req.requestId
            });
        }
    }

    // Image analysis handlers
    async handleImageAnalysis(req, res) {
        try {
            console.log(`Processing image analysis request [${req.requestId}]`);
            
            const imageBuffer = req.file.buffer;
            const mimeType = req.file.mimetype;
            
            // Step 1: Process and optimize image
            const processingResult = await this.imageProcessingService.processImageForAnalysis(
                imageBuffer, 
                mimeType
            );
            
            if (!processingResult.success) {
                return res.status(400).json({
                    success: false,
                    error: processingResult.error,
                    requestId: req.requestId
                });
            }
            
            // Step 2: Analyze image using LM Studio
            const analysisResult = await this.lmStudioClient.analyzeImage(
                processingResult.processed.dataUrl,
                null, // mimeType not needed for data URL
                null  // use default prompt
            );
            
            if (analysisResult.success) {
                res.json({
                    success: true,
                    data: {
                        csvOutput: analysisResult.csvOutput,
                        processingTime: analysisResult.processingTime,
                        timestamp: analysisResult.timestamp,
                        metadata: {
                            ...analysisResult.metadata,
                            imageProcessing: {
                                optimized: processingResult.processed.optimized,
                                originalSize: processingResult.processed.originalSize,
                                processedSize: processingResult.processed.processedSize,
                                compressionRatio: processingResult.processed.compressionRatio,
                                dimensions: processingResult.processed.dimensions
                            }
                        }
                    },
                    requestId: req.requestId
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: analysisResult.error,
                    requestId: req.requestId
                });
            }
            
        } catch (error) {
            console.error(`Image analysis error [${req.requestId}]:`, error);
            res.status(500).json({
                success: false,
                error: {
                    code: 'ANALYSIS_ERROR',
                    message: 'Failed to analyze image',
                    details: error.message
                },
                requestId: req.requestId
            });
        }
    }

    async handleBase64ImageAnalysis(req, res) {
        try {
            console.log(`Processing base64 image analysis request [${req.requestId}]`);
            
            const { image, customPrompt } = req.body;
            
            // Step 1: Extract and process image from base64
            const extractionResult = this.imageProcessingService.base64ToBuffer(image);
            if (!extractionResult.success) {
                return res.status(400).json({
                    success: false,
                    error: extractionResult.error,
                    requestId: req.requestId
                });
            }
            
            // Step 2: Process and optimize the extracted image
            const processingResult = await this.imageProcessingService.processImageForAnalysis(
                extractionResult.buffer,
                extractionResult.mimeType
            );
            
            if (!processingResult.success) {
                return res.status(400).json({
                    success: false,
                    error: processingResult.error,
                    requestId: req.requestId
                });
            }
            
            // Step 3: Analyze image using LM Studio
            const analysisResult = await this.lmStudioClient.analyzeImage(
                processingResult.processed.dataUrl,
                null, // mimeType not needed for data URL
                customPrompt
            );
            
            if (analysisResult.success) {
                res.json({
                    success: true,
                    data: {
                        csvOutput: analysisResult.csvOutput,
                        processingTime: analysisResult.processingTime,
                        timestamp: analysisResult.timestamp,
                        metadata: {
                            ...analysisResult.metadata,
                            imageProcessing: {
                                optimized: processingResult.processed.optimized,
                                originalSize: processingResult.processed.originalSize,
                                processedSize: processingResult.processed.processedSize,
                                compressionRatio: processingResult.processed.compressionRatio,
                                dimensions: processingResult.processed.dimensions
                            }
                        }
                    },
                    requestId: req.requestId
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: analysisResult.error,
                    requestId: req.requestId
                });
            }
            
        } catch (error) {
            console.error(`Base64 image analysis error [${req.requestId}]:`, error);
            res.status(500).json({
                success: false,
                error: {
                    code: 'ANALYSIS_ERROR',
                    message: 'Failed to analyze base64 image',
                    details: error.message
                },
                requestId: req.requestId
            });
        }
    }

    // LM Studio connection test handler
    async handleTestConnection(req, res) {
        try {
            console.log(`Testing LM Studio connection [${req.requestId}]`);
            
            const result = await this.lmStudioClient.testConnection();
            
            if (result.success) {
                res.json({
                    success: true,
                    data: {
                        message: result.message,
                        availableModels: result.availableModels,
                        timestamp: new Date().toISOString()
                    },
                    requestId: req.requestId
                });
            } else {
                res.status(503).json({
                    success: false,
                    error: {
                        code: 'CONNECTION_FAILED',
                        message: result.message,
                        details: 'Please ensure LM Studio is running and accessible'
                    },
                    requestId: req.requestId
                });
            }
            
        } catch (error) {
            console.error(`Connection test error [${req.requestId}]:`, error);
            res.status(500).json({
                success: false,
                error: {
                    code: 'CONNECTION_TEST_ERROR',
                    message: 'Failed to test LM Studio connection',
                    details: error.message
                },
                requestId: req.requestId
            });
        }
    }

    // Image processing test handler
    async handleTestImageProcessing(req, res) {
        try {
            console.log(`Testing image processing [${req.requestId}]`);
            
            const imageBuffer = req.file.buffer;
            const mimeType = req.file.mimetype;
            
            // Test image processing
            const result = await this.imageProcessingService.processImageForAnalysis(
                imageBuffer,
                mimeType
            );
            
            if (result.success) {
                res.json({
                    success: true,
                    data: {
                        message: 'Image processing successful',
                        processing: result.processed,
                        timestamp: new Date().toISOString()
                    },
                    requestId: req.requestId
                });
            } else {
                res.status(400).json({
                    success: false,
                    error: result.error,
                    requestId: req.requestId
                });
            }
            
        } catch (error) {
            console.error(`Image processing test error [${req.requestId}]:`, error);
            res.status(500).json({
                success: false,
                error: {
                    code: 'IMAGE_PROCESSING_TEST_ERROR',
                    message: 'Failed to test image processing',
                    details: error.message
                },
                requestId: req.requestId
            });
        }
    }

    // Validation middleware
    validateConfigUpdate(req, res, next) {
        const { body } = req;
        
        if (!body || typeof body !== 'object') {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'INVALID_REQUEST_BODY',
                    message: 'Request body must be a valid JSON object',
                    details: 'Configuration update requires a JSON object'
                },
                requestId: req.requestId
            });
        }

        next();
    }

    validateAnalysisRequest(req, res, next) {
        // Check if file was uploaded
        if (!req.file) {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'NO_IMAGE_PROVIDED',
                    message: 'No image file provided',
                    details: 'Please upload an image file for analysis'
                },
                requestId: req.requestId
            });
        }

        // Validate file size
        if (req.file.size > 10 * 1024 * 1024) {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'FILE_TOO_LARGE',
                    message: 'Image file is too large',
                    details: 'Maximum file size is 10MB'
                },
                requestId: req.requestId
            });
        }

        next();
    }

    validateBase64AnalysisRequest(req, res, next) {
        const { image } = req.body;

        if (!image) {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'NO_IMAGE_DATA',
                    message: 'No image data provided',
                    details: 'Please provide base64 encoded image data'
                },
                requestId: req.requestId
            });
        }

        // Basic base64 validation
        if (typeof image !== 'string' || !image.match(/^data:image\/(jpeg|jpg|png|gif|webp);base64,/)) {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'INVALID_IMAGE_FORMAT',
                    message: 'Invalid image format',
                    details: 'Image must be base64 encoded with proper data URL format'
                },
                requestId: req.requestId
            });
        }

        next();
    }

    // Error handling middleware
    setupErrorHandling() {
        // Handle multer errors
        this.app.use((error, req, res, next) => {
            if (error instanceof multer.MulterError) {
                let errorMessage = 'File upload error';
                let errorCode = 'UPLOAD_ERROR';

                switch (error.code) {
                    case 'LIMIT_FILE_SIZE':
                        errorMessage = 'File too large';
                        errorCode = 'FILE_TOO_LARGE';
                        break;
                    case 'LIMIT_FILE_COUNT':
                        errorMessage = 'Too many files';
                        errorCode = 'TOO_MANY_FILES';
                        break;
                    case 'LIMIT_UNEXPECTED_FILE':
                        errorMessage = 'Unexpected file field';
                        errorCode = 'UNEXPECTED_FILE';
                        break;
                }

                return res.status(400).json({
                    success: false,
                    error: {
                        code: errorCode,
                        message: errorMessage,
                        details: error.message
                    },
                    requestId: req.requestId || 'unknown'
                });
            }

            next(error);
        });

        // General error handler
        this.app.use((error, req, res, next) => {
            console.error(`Unhandled error [${req.requestId || 'unknown'}]:`, error);
            
            res.status(500).json({
                success: false,
                error: {
                    code: 'INTERNAL_SERVER_ERROR',
                    message: 'An unexpected error occurred',
                    details: process.env.NODE_ENV === 'development' ? error.message : 'Please try again later'
                },
                requestId: req.requestId || 'unknown'
            });
        });

        // 404 handler for API routes
        this.app.use('/api/*', (req, res) => {
            res.status(404).json({
                success: false,
                error: {
                    code: 'ENDPOINT_NOT_FOUND',
                    message: 'API endpoint not found',
                    details: `The requested endpoint ${req.path} does not exist`
                },
                requestId: req.requestId || 'unknown'
            });
        });
    }

    start(port = 3000) {
        this.app.listen(port, () => {
            console.log(`Server running on port ${port}`);
            console.log(`Health check available at http://localhost:${port}/health`);
            console.log(`API endpoints available at http://localhost:${port}/api/`);
        });
    }
}

module.exports = Server;