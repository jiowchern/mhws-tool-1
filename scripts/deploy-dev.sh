#!/bin/bash
# Monster Hunter Wilds Talisman Analyzer - Development Environment Deployment
# Bash wrapper script for development deployment

set -e

# Colors for output
GREEN='\033[0;32m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Default values
BUILD=false
CLEAN=false

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        --build)
            BUILD=true
            shift
            ;;
        --clean)
            CLEAN=true
            shift
            ;;
        -h|--help)
            echo "Usage: $0 [OPTIONS]"
            echo "Options:"
            echo "  --build              Force rebuild of Docker image"
            echo "  --clean              Clean up existing containers and images"
            echo "  -h, --help           Show this help message"
            echo ""
            echo "This script deploys to development environment with LM Studio at 192.168.50.4"
            exit 0
            ;;
        *)
            echo "Unknown option: $1"
            exit 1
            ;;
    esac
done

echo -e "${GREEN}🚀 Deploying to Development Environment...${NC}"
echo -e "${CYAN}LM Studio Host: 192.168.50.4${NC}"

# Get the directory where this script is located
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Build arguments for the main deployment script
ARGS="--env dev --lm-studio-host 192.168.50.4"

if [ "$BUILD" = true ]; then
    ARGS="$ARGS --build"
fi

if [ "$CLEAN" = true ]; then
    ARGS="$ARGS --clean"
fi

# Call the main deployment script
"$SCRIPT_DIR/deploy.sh" $ARGS