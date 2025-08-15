const ConfigService = require('./backend/services/ConfigService');
const LMStudioClient = require('./backend/services/LMStudioClient');
const fs = require('fs');

async function testLMStudioClient() {
    console.log('=== Testing LM Studio Client ===\n');

    try {
        // Initialize services
        const configService = new ConfigService();
        const lmStudioClient = new LMStudioClient(configService);

        console.log('1. Testing configuration loading...');
        const config = configService.getConfig();
        console.log('✓ Configuration loaded:', {
            endpoint: config.lmStudio.endpoint,
            model: config.lmStudio.model,
            timeout: config.lmStudio.timeout,
            maxRetries: config.lmStudio.maxRetries
        });

        console.log('\n2. Testing connection to LM Studio...');
        const connectionTest = await lmStudioClient.testConnection();
        if (connectionTest.success) {
            console.log('✓ Connection successful:', connectionTest.message);
            if (connectionTest.availableModels && connectionTest.availableModels.length > 0) {
                console.log('Available models:', connectionTest.availableModels);
            }
        } else {
            console.log('✗ Connection failed:', connectionTest.message);
            console.log('Please ensure LM Studio is running on http://localhost:1234');
            return;
        }

        console.log('\n3. Testing image encoding...');
        // Create a small test image buffer (1x1 pixel PNG)
        const testImageBuffer = Buffer.from([
            0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
            0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
            0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xDE, 0x00, 0x00, 0x00,
            0x0C, 0x49, 0x44, 0x41, 0x54, 0x08, 0xD7, 0x63, 0xF8, 0x00, 0x00, 0x00,
            0x01, 0x00, 0x01, 0x5C, 0xC2, 0x8A, 0x8B, 0x00, 0x00, 0x00, 0x00, 0x49,
            0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82
        ]);

        const encodedImage = lmStudioClient.encodeImageForLMStudio(testImageBuffer, 'image/png');
        console.log('✓ Image encoding successful');
        console.log('Encoded image length:', encodedImage.length);

        console.log('\n4. Testing request payload formatting...');
        const payload = lmStudioClient.formatRequestPayload(encodedImage);
        console.log('✓ Request payload formatted');
        console.log('Payload structure:', {
            model: payload.model,
            messagesCount: payload.messages.length,
            maxTokens: payload.max_tokens,
            temperature: payload.temperature
        });

        console.log('\n5. Testing prompt loading...');
        lmStudioClient.reloadPrompt();
        console.log('✓ Prompt reloaded successfully');

        console.log('\n=== All tests completed successfully! ===');
        console.log('\nThe LM Studio client is ready to analyze Monster Hunter Wilds talisman images.');
        console.log('You can now test with a real talisman screenshot using the /api/analyze endpoint.');

    } catch (error) {
        console.error('✗ Test failed:', error.message);
        console.error('Stack trace:', error.stack);
    }
}

// Run the test
testLMStudioClient();