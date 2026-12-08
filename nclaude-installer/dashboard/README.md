# nclaude Dashboard

Advanced professional monitoring dashboard for multi-provider AI models and LiteLLM proxy.

## Features

- **Real-time Model Monitoring**: Track probe status, latency, and health of all models across providers (NVIDIA NIM, Gemini, OpenRouter, Anthropic, OpenCode, Codex, KiloCode)
- **Multi-Provider Support**: View models grouped by provider with provider-prefixed model IDs (e.g., `gemini/gemini-1.5-pro`, `openrouter/anthropic/claude-3.5-sonnet`)
- **Service Management**: Control systemd service (start/stop/restart/reload) with live status
- **Live Logs**: Real-time journalctl log streaming with filtering
- **Probe History**: Historical probe results with latency trends and charts
- **Configuration Viewer**: Browse LiteLLM config, router settings, and model deployments
- **Backup Management**: View and restore from installation backups
- **WebSocket Updates**: Real-time dashboard updates without polling
- **Dark/Light Mode**: Professional UI with theme support
- **Per-Provider Probing**: Trigger probes for all providers or specific providers via API

## Quick Start

### Prerequisites

- Python 3.10+
- Node.js 18+ (for frontend build)
- nclaude installation (LiteLLM proxy running)

### Installation

```bash
cd nclaude-installer/dashboard

# Make startup script executable
chmod +x start.sh

# Start dashboard (installs deps, builds frontend, starts server)
./start.sh
```

The dashboard will be available at `http://127.0.0.1:8080`

### Development Mode

```bash
# Terminal 1: Backend with auto-reload
cd nclaude-installer/dashboard
source .venv/bin/activate
uvicorn dashboard.main:app --reload --port 8080

# Terminal 2: Frontend dev server
cd nclaude-installer/dashboard/frontend
npm install
npm run dev
```

Frontend dev server runs at `http://localhost:3000` with proxy to backend.

## Configuration

Environment variables:

| Variable | Default | Description |
|----------|---------|-------------|
| `NCLAUDE_DASHBOARD_HOST` | `127.0.0.1` | Host to bind server |
| `NCLAUDE_DASHBOARD_PORT` | `8080` | Port to listen on |
| `NCLAUDE_DASHBOARD_RELOAD` | `false` | Enable auto-reload (dev) |
| `NCLAUDE_DASHBOARD_LOG_LEVEL` | `info` | Log level (debug/info/warning/error) |
| `NCLAUDE_CONFIG_DIR` | `~/.config/nclaude` | nclaude config directory |
| `NCLAUDE_STATE_DIR` | `~/.local/state/nclaude` | nclaude state directory |
| `NCLAUDE_HOST` | `127.0.0.1` | LiteLLM proxy host |
| `NCLAUDE_PORT` | `4000` | LiteLLM proxy port |

## Dashboard Pages

### Overview
- Key metrics: total models, active models, fallback count, average latency (across all providers)
- Service status (systemd): running/enabled, uptime, memory, CPU, restarts
- LiteLLM proxy health: liveliness, readiness, response time, models loaded
- System resources: CPU, memory, disk usage, load average
- Primary model details and fallback chain (multi-provider)

### Models
- Complete model registry with probe results from all providers
- Models displayed with provider prefix (e.g., `nvidia_nim/google/gemma-3-12b-it`, `gemini/gemini-1.5-pro`)
- Search and filter by model ID, provider, or state
- Sortable columns: rank, model ID, provider, state, latency, status code, key index, role
- Real-time probe trigger (all providers or specific provider)

### Service
- Service status with visual indicators
- Control buttons: Start, Stop, Restart, Reload
- Live log viewer with time range selection and filtering
- Follow mode for real-time log streaming
- Quick command reference

### History
- Probe history with latency trend charts (Recharts)
- Active models over time and average latency trends (per provider and combined)
- Detailed probe records with model-level latency breakdown
- Success rate tracking per provider

### Configuration
- Overview: model count, primary model, fallbacks, API bases (per provider)
- Models table: all deployments with aliases, upstream models, roles, provider
- Router settings: num_retries, max_fallbacks, cooldown_time, allowed_fails, fallbacks
- General settings: master_key (redacted), drop_params, etc.
- Raw YAML viewer with copy/download

### Backups
- List all available backups with timestamps and sizes
- One-click restore with confirmation
- Backup contents preview
- Storage location and retention info

## API Endpoints

### Dashboard Data
- `GET /api/dashboard` - Complete dashboard data (multi-provider)
- `GET /api/models` - All model statuses from all providers (model_id includes provider prefix)
- `GET /api/models/{model_id}` - Specific model details (supports `provider/model_id` format)
- `POST /api/probe` - Trigger new probe (`mode`: "all"|"primary", `max_tokens`: int, `provider`: "all"|provider_name)

### Service Control
- `POST /api/service/{action}` - Control service (start/stop/restart/reload/enable/disable)
- `GET /api/logs` - Get service logs (`lines`, `since`)

### Configuration
- `GET /api/config` - Parsed config preview
- `GET /api/config/raw` - Raw YAML config file

### Backups
- `GET /api/backups` - List backups
- `POST /api/backups/{name}/restore` - Restore from backup

### History
- `GET /api/history` - Probe history (`limit`)

### WebSocket
- `WS /ws` - Real-time updates

## Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   Browser       │────▶│  FastAPI Backend │────▶│  System/Files   │
│   (React)       │◀────│  (WebSocket)     │     │  (systemd,      │
└─────────────────┘     └──────────────────┘     │   LiteLLM,      │
                            ▲                      │   configs)      │
                            │                      └─────────────────┘
                     ┌──────┴──────┐
                     │  LiteLLM    │
                     │  Proxy      │
                     │  (HTTP)     │
                     └──────┬──────┘
                            │
              ┌─────────────┼─────────────┐
              ▼             ▼             ▼
        ┌──────────┐ ┌──────────┐ ┌──────────┐
        │ NVIDIA   │ │ Gemini   │ │OpenRouter│
        │    NIM   │ │          │ │          │
        └──────────┘ └──────────┘ └──────────┘
              ▲             ▲             ▲
              │             │             │
        ┌──────────┐ ┌──────────┐ ┌──────────┐
        │Anthropic │ │ OpenCode │ │  Codex   │
        └──────────┘ └──────────┘ └──────────┘
              ▲             ▲
              │             │
        ┌──────────┐
        │ KiloCode │
        └──────────┘
```

## Security

- Dashboard binds to `127.0.0.1` by default (loopback only)
- No authentication built-in - deploy behind VPN/SSH tunnel for remote access
- Reads nclaude config files (mode 0600) and systemd status
- Executes `systemctl` commands for service control

## Troubleshooting

### Dashboard won't start
```bash
# Check Python version
python3 --version

# Check if nclaude is installed
systemctl --user status nclaude.service

# Check LiteLLM health
curl http://127.0.0.1:4000/health/liveliness
```

### Frontend build fails
```bash
cd frontend
rm -rf node_modules package-lock.json
npm install
npm run build
```

### WebSocket connection issues
- Ensure no proxy stripping WebSocket headers
- Check browser console for connection errors
- Verify `ws://` or `wss://` matches page protocol

## License

Part of nclaude-installer project. See root LICENSE.