#!/usr/bin/env bash
# nclaude Dashboard Startup Script
set -Eeuo pipefail

DASHBOARD_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
FRONTEND_DIR="$DASHBOARD_DIR/frontend"
BACKEND_DIR="$DASHBOARD_DIR"

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

log() { printf "${GREEN}[%s]${NC} %s\n" "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*"; }
warn() { printf "${YELLOW}[%s]${NC} %s\n" "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*"; }
die() { printf "${RED}[%s] ERROR:${NC} %s\n" "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*"; exit 1; }

# Check Python
command -v python3 >/dev/null 2>&1 || die "Python 3 is required but not installed"

# Check Node.js for frontend build
command -v node >/dev/null 2>&1 || warn "Node.js not found - frontend will not be built (using API-only mode)"

# Setup Python virtual environment
VENV_DIR="$DASHBOARD_DIR/.venv"
if [[ ! -d "$VENV_DIR" ]]; then
    log "Creating Python virtual environment..."
    python3 -m venv "$VENV_DIR"
fi

log "Activating virtual environment..."
source "$VENV_DIR/bin/activate"

log "Installing Python dependencies..."
pip install --upgrade pip >/dev/null 2>&1
pip install -r "$BACKEND_DIR/requirements.txt"

# Build frontend if Node.js is available
if command -v node >/dev/null 2>&1 && [[ -d "$FRONTEND_DIR" ]]; then
    log "Building frontend..."
    cd "$FRONTEND_DIR"
    
    if [[ ! -d "node_modules" ]]; then
        log "Installing frontend dependencies..."
        npm ci 2>/dev/null || npm install
    fi
    
    log "Building production frontend..."
    npm run build
    
    cd "$DASHBOARD_DIR"
else
    warn "Skipping frontend build (Node.js not available)"
fi

# Parse command line arguments
HOST="${NCLAUDE_DASHBOARD_HOST:-127.0.0.1}"
PORT="${NCLAUDE_DASHBOARD_PORT:-8080}"
RELOAD="${NCLAUDE_DASHBOARD_RELOAD:-false}"
LOG_LEVEL="${NCLAUDE_DASHBOARD_LOG_LEVEL:-info}"

while [[ $# -gt 0 ]]; do
    case $1 in
        --host)
            HOST="$2"
            shift 2
            ;;
        --port)
            PORT="$2"
            shift 2
            ;;
        --reload)
            RELOAD="true"
            shift
            ;;
        --log-level)
            LOG_LEVEL="$2"
            shift 2
            ;;
        *)
            die "Unknown option: $1"
            ;;
    esac
done

log "Starting nclaude Dashboard on http://${HOST}:${PORT}"
log "Press Ctrl+C to stop"

# Start the server
exec python3 -m uvicorn dashboard.main:app \
    --host "$HOST" \
    --port "$PORT" \
    --log-level "$LOG_LEVEL" \
    $([[ "$RELOAD" == "true" ]] && echo "--reload")