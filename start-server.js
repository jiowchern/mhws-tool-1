const Server = require('./backend/server');

console.log('Starting Monster Hunter Wilds Talisman Analyzer Server...');
console.log('='.repeat(50));

const server = new Server();
const port = process.env.PORT || 3000;

server.start(port);

console.log('\nServer endpoints:');
console.log(`- Health check: http://localhost:${port}/health`);
console.log(`- Configuration: http://localhost:${port}/api/config`);
console.log(`- Test LM Studio: http://localhost:${port}/api/test-connection`);
console.log(`- Analyze image: http://localhost:${port}/api/analyze (POST with image file)`);
console.log(`- Analyze base64: http://localhost:${port}/api/analyze-base64 (POST with base64 data)`);
console.log('\nPress Ctrl+C to stop the server');