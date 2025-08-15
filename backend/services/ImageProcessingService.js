const sharp = require('sharp');

class ImageProcessingService {
    constructor(configService) {
        this.configService = configService;
    }

    /**
     * Validate image buffer and get metadata
     * @param {Buffer} imageBuffer - The image buffer to validate
     * @returns {Promise<object>} Validation result with metadata
     */
    async validateImage(imageBuffer) {
        try {
            if (!Buffer.isBuffer(imageBuffer)) {
                throw new Error('Invalid input: not a buffer');
            }

            if (imageBuffer.length === 0) {
                throw new Error('Empty image buffer');
            }

            // Use sharp to get image metadata and validate
            const metadata = await sharp(imageBuffer).metadata();
            
            if (!metadata.width || !metadata.height) {
                throw new Error('Invalid image: unable to determine dimensions');
            }

            // Check for reasonable image dimensions
            if (metadata.width > 10000 || metadata.height > 10000) {
                throw new Error('Image dimensions too large (max 10000x10000)');
            }

            if (metadata.width < 1 || metadata.height < 1) {
                throw new Error('Image dimensions too small (min 1x1)');
            }

            return {
                valid: true,
                metadata: {
                    width: metadata.width,
                    height: metadata.height,
                    format: metadata.format,
                    size: imageBuffer.length,
                    channels: metadata.channels,
                    hasAlpha: metadata.hasAlpha,
                    density: metadata.density
                }
            };

        } catch (error) {
            return {
                valid: false,
                error: {
                    code: 'IMAGE_VALIDATION_ERROR',
                    message: 'Invalid or corrupted image',
                    details: error.message
                }
            };
        }
    }

    /**
     * Optimize image for analysis (compress and resize if needed)
     * @param {Buffer} imageBuffer - Original image buffer
     * @param {object} options - Processing options
     * @returns {Promise<object>} Processing result
     */
    async optimizeImage(imageBuffer, options = {}) {
        try {
            const config = this.configService.getConfig();
            const {
                maxWidth = 2048,
                maxHeight = 2048,
                quality = config.upload.compressionQuality || 0.8,
                format = 'jpeg'
            } = options;

            // First validate the image
            const validation = await this.validateImage(imageBuffer);
            if (!validation.valid) {
                return validation;
            }

            const originalMetadata = validation.metadata;
            let processedBuffer = imageBuffer;
            let needsProcessing = false;

            // Check if image needs resizing
            if (originalMetadata.width > maxWidth || originalMetadata.height > maxHeight) {
                needsProcessing = true;
            }

            // Check if image needs format conversion or compression
            if (originalMetadata.format !== format || originalMetadata.size > 5 * 1024 * 1024) {
                needsProcessing = true;
            }

            if (needsProcessing) {
                console.log(`Optimizing image: ${originalMetadata.width}x${originalMetadata.height} (${(originalMetadata.size/1024/1024).toFixed(2)}MB)`);

                let sharpInstance = sharp(imageBuffer);

                // Resize if needed (maintain aspect ratio)
                if (originalMetadata.width > maxWidth || originalMetadata.height > maxHeight) {
                    sharpInstance = sharpInstance.resize(maxWidth, maxHeight, {
                        fit: 'inside',
                        withoutEnlargement: true
                    });
                }

                // Convert format and compress
                if (format === 'jpeg') {
                    sharpInstance = sharpInstance.jpeg({ 
                        quality: Math.round(quality * 100),
                        progressive: true,
                        mozjpeg: true
                    });
                } else if (format === 'png') {
                    sharpInstance = sharpInstance.png({ 
                        quality: Math.round(quality * 100),
                        progressive: true
                    });
                } else if (format === 'webp') {
                    sharpInstance = sharpInstance.webp({ 
                        quality: Math.round(quality * 100)
                    });
                }

                processedBuffer = await sharpInstance.toBuffer();
                
                // Get new metadata
                const newMetadata = await sharp(processedBuffer).metadata();
                
                console.log(`Image optimized: ${newMetadata.width}x${newMetadata.height} (${(processedBuffer.length/1024/1024).toFixed(2)}MB)`);
                
                return {
                    success: true,
                    optimized: true,
                    buffer: processedBuffer,
                    originalMetadata,
                    optimizedMetadata: {
                        width: newMetadata.width,
                        height: newMetadata.height,
                        format: newMetadata.format,
                        size: processedBuffer.length,
                        channels: newMetadata.channels
                    },
                    compressionRatio: originalMetadata.size / processedBuffer.length
                };
            } else {
                return {
                    success: true,
                    optimized: false,
                    buffer: processedBuffer,
                    originalMetadata,
                    optimizedMetadata: originalMetadata,
                    compressionRatio: 1
                };
            }

        } catch (error) {
            console.error('Image optimization error:', error.message);
            return {
                success: false,
                error: {
                    code: 'IMAGE_OPTIMIZATION_ERROR',
                    message: 'Failed to optimize image',
                    details: error.message
                }
            };
        }
    }

    /**
     * Convert image buffer to base64 data URL
     * @param {Buffer} imageBuffer - Image buffer
     * @param {string} mimeType - MIME type (optional, will be detected)
     * @returns {Promise<object>} Conversion result
     */
    async bufferToBase64(imageBuffer, mimeType = null) {
        try {
            let detectedMimeType = mimeType;
            
            if (!detectedMimeType) {
                // Detect MIME type from buffer
                const metadata = await sharp(imageBuffer).metadata();
                switch (metadata.format) {
                    case 'jpeg':
                        detectedMimeType = 'image/jpeg';
                        break;
                    case 'png':
                        detectedMimeType = 'image/png';
                        break;
                    case 'webp':
                        detectedMimeType = 'image/webp';
                        break;
                    case 'gif':
                        detectedMimeType = 'image/gif';
                        break;
                    default:
                        detectedMimeType = 'image/jpeg'; // fallback
                }
            }

            const base64Data = imageBuffer.toString('base64');
            const dataUrl = `data:${detectedMimeType};base64,${base64Data}`;

            return {
                success: true,
                dataUrl,
                mimeType: detectedMimeType,
                size: base64Data.length
            };

        } catch (error) {
            return {
                success: false,
                error: {
                    code: 'BASE64_CONVERSION_ERROR',
                    message: 'Failed to convert image to base64',
                    details: error.message
                }
            };
        }
    }

    /**
     * Extract image from base64 data URL
     * @param {string} dataUrl - Base64 data URL
     * @returns {object} Extraction result
     */
    base64ToBuffer(dataUrl) {
        try {
            if (typeof dataUrl !== 'string') {
                throw new Error('Invalid data URL: not a string');
            }

            // Validate data URL format
            const dataUrlRegex = /^data:image\/(jpeg|jpg|png|gif|webp);base64,(.+)$/;
            const match = dataUrl.match(dataUrlRegex);

            if (!match) {
                throw new Error('Invalid data URL format');
            }

            const mimeType = `image/${match[1]}`;
            const base64Data = match[2];

            // Convert base64 to buffer
            const buffer = Buffer.from(base64Data, 'base64');

            if (buffer.length === 0) {
                throw new Error('Empty image data');
            }

            return {
                success: true,
                buffer,
                mimeType,
                size: buffer.length
            };

        } catch (error) {
            return {
                success: false,
                error: {
                    code: 'BASE64_EXTRACTION_ERROR',
                    message: 'Failed to extract image from base64',
                    details: error.message
                }
            };
        }
    }

    /**
     * Process uploaded image for analysis
     * @param {Buffer} imageBuffer - Original image buffer
     * @param {string} originalMimeType - Original MIME type
     * @param {object} options - Processing options
     * @returns {Promise<object>} Complete processing result
     */
    async processImageForAnalysis(imageBuffer, originalMimeType, options = {}) {
        try {
            console.log('Starting image processing for analysis');

            // Step 1: Validate image
            const validation = await this.validateImage(imageBuffer);
            if (!validation.valid) {
                return validation;
            }

            // Step 2: Optimize image
            const optimization = await this.optimizeImage(imageBuffer, options);
            if (!optimization.success) {
                return optimization;
            }

            // Step 3: Convert to base64 for LM Studio
            const base64Conversion = await this.bufferToBase64(
                optimization.buffer, 
                originalMimeType
            );
            if (!base64Conversion.success) {
                return base64Conversion;
            }

            return {
                success: true,
                processed: {
                    dataUrl: base64Conversion.dataUrl,
                    mimeType: base64Conversion.mimeType,
                    optimized: optimization.optimized,
                    originalSize: validation.metadata.size,
                    processedSize: optimization.optimizedMetadata.size,
                    compressionRatio: optimization.compressionRatio,
                    dimensions: {
                        original: {
                            width: validation.metadata.width,
                            height: validation.metadata.height
                        },
                        processed: {
                            width: optimization.optimizedMetadata.width,
                            height: optimization.optimizedMetadata.height
                        }
                    }
                }
            };

        } catch (error) {
            console.error('Image processing error:', error.message);
            return {
                success: false,
                error: {
                    code: 'IMAGE_PROCESSING_ERROR',
                    message: 'Failed to process image for analysis',
                    details: error.message
                }
            };
        }
    }
}

module.exports = ImageProcessingService;