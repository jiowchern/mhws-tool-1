#!/bin/bash
# Monster Hunter Wilds Talisman Analyzer - Docker Deployment Script
# Bash script for Linux/Mac deployment

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
WHITE='\033[1;37m'
NC='\033[0m' # No Color

# Default values
ENVIRONMENT="dev"
BUILD=false
CLEAN=false
LM_STUDIO_HOST=""

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --env)
            ENVIRONMENT="$2"
            shift 2
            ;;
        --build)
            BUILD=true
            shift
            ;;
        --clean)
            CLEAN=true
            shift
            ;;
        --lm-studio-host)
            LM_STUDIO_HOST="$2"
            shift 2
            ;;
        -h|--help)
            echo "Usage: $0 [OPTIONS]"
            echo "Options:"
            echo "  --env [dev|prod]     Set environment (default: dev)"
            echo "  --build              Force rebuild of Docker image"
            echo "  --clean              Clean up existing containers and images"
            echo "  --lm-studio-host     LM Studio host address (REQUIRED)"
            echo "  -h, --help           Show this help message"
            exit 0
            ;;
        *)
            echo "Unknown option: $1"
            exit 1
            ;;
    esac
done

# Check if LM Studio host is provided
if [ -z "$LM_STUDIO_HOST" ]; then
    echo -e "${RED}❌ Error: LM Studio host address is required${NC}"
    echo -e "${YELLOW}Usage: $0 --lm-studio-host <host_address> [other options]${NC}"
    echo -e "${YELLOW}Example: $0 --lm-studio-host 192.168.50.4${NC}"
    exit 1
fi

echo -e "${CYAN}🐉 Monster Hunter Wilds Talisman Analyzer - Docker Deployment${NC}"
echo -e "${YELLOW}Environment: $ENVIRONMENT${NC}"
echo -e "${YELLOW}LM Studio Host: $LM_STUDIO_HOST${NC}"

# Set compose file based on environment
if [ "$ENVIRONMENT" = "prod" ]; then
    COMPOSE_FILE="docker-compose.yml"
else
    COMPOSE_FILE="docker-compose.dev.yml"
fi

# Clean up if requested
if [ "$CLEAN" = true ]; then
    echo -e "${YELLOW}🧹 Cleaning up existing containers and images...${NC}"
    docker-compose -f $COMPOSE_FILE down --volumes --remove-orphans || true
    docker system prune -f || true
    echo -e "${GREEN}✅ Cleanup completed${NC}"
fi

# Build if requested or if images don't exist
if [ "$BUILD" = true ] || [ -z "$(docker images -q mhws-tool-1-mhw-talisman-analyzer 2>/dev/null)" ]; then
    echo -e "${YELLOW}🔨 Building Docker image...${NC}"
    docker-compose -f $COMPOSE_FILE build --no-cache
    echo -e "${GREEN}✅ Build completed${NC}"
fi

# Check if LM Studio is accessible
echo -e "${YELLOW}🔍 Checking LM Studio connection...${NC}"
if curl -s --connect-timeout 5 "http://$LM_STUDIO_HOST:1234/v1/models" > /dev/null 2>&1; then
    echo -e "${GREEN}✅ LM Studio is accessible at http://$LM_STUDIO_HOST:1234${NC}"
else
    echo -e "${YELLOW}⚠️  Warning: LM Studio not accessible at http://$LM_STUDIO_HOST:1234${NC}"
    echo -e "${YELLOW}   Please ensure LM Studio is running before using the analyzer${NC}"
fi

# Create necessary directories
echo -e "${YELLOW}📁 Creating necessary directories...${NC}"
mkdir -p config logs

# Set LM Studio endpoint environment variable
export LM_STUDIO_ENDPOINT="http://$LM_STUDIO_HOST:1234/v1/chat/completions"

# Start services
echo -e "${YELLOW}🚀 Starting services...${NC}"
docker-compose -f $COMPOSE_FILE up -d

echo -e "${GREEN}✅ Deployment successful!${NC}"
echo ""
echo -e "${CYAN}🌐 Application URLs:${NC}"
echo -e "${WHITE}   Main App: http://localhost:3000${NC}"
echo -e "${WHITE}   Health Check: http://localhost:3000/health${NC}"

if [ "$ENVIRONMENT" = "prod" ]; then
    echo -e "${WHITE}   Nginx Proxy: http://localhost:80${NC}"
fi

echo ""
echo -e "${CYAN}📋 Useful Commands:${NC}"
echo -e "${WHITE}   View logs: docker-compose -f $COMPOSE_FILE logs -f${NC}"
echo -e "${WHITE}   Stop services: docker-compose -f $COMPOSE_FILE down${NC}"
echo -e "${WHITE}   Restart: docker-compose -f $COMPOSE_FILE restart${NC}"
echo ""
echo -e "${YELLOW}💡 Make sure LM Studio is running on the host machine for image analysis to work!${NC}"