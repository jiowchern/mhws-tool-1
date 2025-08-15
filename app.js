const Server = require('./backend/server');

// Initialize and start the server
const server = new Server();
const port = process.env.PORT || 3000;

server.start(port);