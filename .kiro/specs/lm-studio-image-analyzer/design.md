# Design Document

## Overview

The LM Studio Image Analyzer is a web application that provides a user-friendly interface for uploading Monster Hunter Wilds talisman screenshots and analyzing them using LM Studio's vision capabilities. The application consists of a frontend web interface and a backend API that communicates with LM Studio's local server.

The system is designed to be containerized using Docker for consistent deployment across environments and includes a configuration system for easy deployment and customization. The application processes images through drag-and-drop, file upload, or clipboard paste, then sends them to LM Studio with a specialized prompt for structured CSV output parsing.

## Architecture

### System Architecture

```mermaid
graph TB
    A[Web Browser] --> B[Frontend HTML/JS]
    B --> C[Backend API]
    C --> D[LM Studio Server]
    C --> E[Configuration File]
    B --> F[Image Upload Handler]
    F --> G[Clipboard Handler]
    F --> H[File Upload Handler]
```

### Technology Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript
- **Backend**: Node.js with Express.js
- **Web Server**: Nginx reverse proxy (production) or direct Node.js (development)
- **Containerization**: Docker with multi-stage builds
- **Image Processing**: Browser-native File API and Canvas API, Sharp for server-side processing
- **HTTP Client**: Fetch API for LM Studio communication
- **Configuration**: JSON-based configuration file

### Deployment Architecture

The application will be structured as a single-page application with the following components:
- Static frontend files (HTML, CSS, JS) served by Node.js/Express or Nginx
- Backend API endpoints for LM Studio communication
- Configuration file for customizable settings
- Docker containers for consistent deployment and scaling
- Nginx reverse proxy for production load balancing and caching

## Components and Interfaces

### Frontend Components

#### 1. Image Upload Component
- **Purpose**: Handle image uploads via drag-and-drop, file selection, and clipboard paste
- **Interface**: 
  - `uploadImage(file)`: Process uploaded file
  - `pasteImage(clipboardData)`: Handle clipboard paste events
  - `previewImage(imageData)`: Display image preview
- **Dependencies**: File API, Canvas API

#### 2. Analysis Display Component
- **Purpose**: Show analysis results and loading states
- **Interface**:
  - `displayResults(csvData)`: Show formatted CSV results
  - `showLoading()`: Display loading indicator
  - `showError(message)`: Display error messages
  - `copyToClipboard()`: Copy results to clipboard with user feedback
  - `showCopyConfirmation()`: Display copy success message

#### 3. Sample Image Component
- **Purpose**: Provide example images for demonstration
- **Interface**:
  - `loadSampleImage(imagePath)`: Load sample image from assets
  - `displaySampleImages()`: Show available sample images
  - `selectSampleImage(index)`: Select specific sample for analysis

#### 4. Configuration Manager
- **Purpose**: Load and apply frontend configuration settings
- **Interface**:
  - `loadConfig()`: Load configuration from backend
  - `applyConfig(config)`: Apply settings to UI

### Backend Components

#### 1. API Controller
- **Purpose**: Handle HTTP requests and coordinate between frontend and LM Studio
- **Endpoints**:
  - `POST /api/analyze`: Accept image and return analysis
  - `GET /api/config`: Return current configuration
  - `POST /api/config`: Update configuration (admin only)

#### 2. LM Studio Client
- **Purpose**: Communicate with LM Studio server
- **Interface**:
  - `sendImageAnalysis(imageData, prompt)`: Send image to LM Studio
  - `formatRequest(image, prompt)`: Format request for LM Studio API
  - `parseResponse(response)`: Parse LM Studio response

#### 3. Configuration Service
- **Purpose**: Manage application configuration
- **Interface**:
  - `loadConfig()`: Load configuration from file
  - `saveConfig(config)`: Save configuration to file
  - `validateConfig(config)`: Validate configuration values

## Data Models

### Configuration Model
```json
{
  "lmStudio": {
    "endpoint": "http://localhost:1234/v1/chat/completions",
    "model": "llava-v1.6-mistral-7b",
    "timeout": 30000,
    "maxRetries": 3
  },
  "upload": {
    "maxFileSize": "10MB",
    "allowedTypes": ["image/jpeg", "image/png", "image/gif", "image/webp"],
    "compressionQuality": 0.8
  },
  "ui": {
    "theme": "light",
    "language": "zh-TW",
    "showHistory": true,
    "maxHistoryItems": 10
  }
}
```

### Analysis Request Model
```json
{
  "image": "base64_encoded_image_data",
  "prompt": "full_prompt_text_from_prompt.txt",
  "model": "llava-v1.6-mistral-7b",
  "max_tokens": 500,
  "temperature": 0.1
}
```

### Analysis Response Model
```json
{
  "success": true,
  "data": {
    "csvOutput": "防禦強化,3\n防禦,4\n,0\n1,0,0\n1,0,0",
    "processingTime": 2.5,
    "timestamp": "2025-01-15T10:30:00Z"
  },
  "error": null
}
```

## Error Handling

### Frontend Error Handling
- **File Upload Errors**: Invalid file types, size limits, corrupted files
- **Network Errors**: Connection timeouts, server unavailable, request failures
- **Clipboard Errors**: No image data, permission denied, unsupported formats
- **Display Errors**: Invalid response format, rendering failures

### Backend Error Handling
- **LM Studio Communication**: Connection failures, timeout errors, invalid responses
- **Configuration Errors**: Missing config file, invalid values, permission issues
- **Image Processing**: Invalid image data, encoding failures, size validation

### Error Response Format
```json
{
  "success": false,
  "error": {
    "code": "LM_STUDIO_TIMEOUT",
    "message": "LM Studio request timed out after 30 seconds",
    "details": "Connection to http://localhost:1234 failed"
  },
  "data": null
}
```

## Testing Strategy

### Unit Testing
- **Frontend**: Test image upload handlers, clipboard functionality, UI components
- **Backend**: Test API endpoints, LM Studio client, configuration service
- **Configuration**: Test config loading, validation, and error handling

### Integration Testing
- **End-to-End**: Test complete workflow from image upload to result display
- **LM Studio Integration**: Test communication with actual LM Studio instance
- **Docker Deployment**: Test application behavior when deployed in Docker containers
- **Container Networking**: Test communication between containers and host LM Studio

### Performance Testing
- **Image Processing**: Test with various image sizes and formats
- **Response Times**: Measure LM Studio communication latency
- **Concurrent Users**: Test multiple simultaneous analysis requests

### Browser Compatibility Testing
- **Modern Browsers**: Chrome, Firefox, Edge, Safari
- **File API Support**: Drag-and-drop, clipboard paste functionality
- **Mobile Browsers**: Touch-friendly interface testing

## Docker Configuration Requirements

### Dockerfile Setup
```dockerfile
FROM node:18-alpine AS production
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["node", "start-server.js"]
```

### Docker Compose Configuration
- **Development**: Single container with direct port exposure
- **Production**: Multi-container setup with Nginx reverse proxy
- **Networking**: Bridge network for container communication
- **Volumes**: Persistent storage for logs and configuration

### Container Networking
- **Host Communication**: Access to LM Studio on host via `host.docker.internal`
- **Port Mapping**: Container port 3000 mapped to host
- **Reverse Proxy**: Nginx for load balancing and SSL termination
- **Health Checks**: Built-in container health monitoring

### Environment Configuration
- **Environment Variables**: NODE_ENV, PORT, LM_STUDIO_ENDPOINT
- **Configuration Files**: Mounted volumes for persistent config
- **Secrets Management**: Docker secrets for sensitive data