# nclaude Full Modernization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Comprehensively modernize and enhance the nclaude-installer project — upgrading dependencies, adding multi-provider support, enhancing dashboard UX, improving reliability/security, and expanding test coverage.

**Architecture:** Modular, provider-agnostic core with pluggable model registries. The installer probes candidates from configurable providers, builds LiteLLM router configs with ordered fallbacks, and manages a systemd service. Dashboard provides real-time monitoring via FastAPI/WebSocket and React frontend.

**Tech Stack:** Bash (installer), Python 3.10+ (core logic), FastAPI + Uvicorn (dashboard API), React 18 + TypeScript + Vite + Tailwind CSS (frontend), systemd (service management), LiteLLM (proxy), pytest (testing), ruff/bandit (linting).

**Spec:** This plan implements a comprehensive modernization based on the existing codebase in `/home/cvsz/nclaude/nclaude-installer/`.

---

## Global Constraints

- Python ≥ 3.10, Node.js ≥ 20, Bash ≥ 4.0
- Must run on Linux with systemd user manager
- Proxy binds to 127.0.0.1 only (loopback)
- Secrets stored in mode-0600 systemd EnvironmentFile
- Preserve existing LiteLLM master key on upgrades
- Rollback on health check or inference test failure
- Merge (not overwrite) Claude Code settings
- Model registry is a candidate list, not availability guarantee

---

## Review Focus

1. **Multi-provider config** — Invalid provider configs must fail fast with clear errors, not silently use wrong endpoints.
2. **Probe concurrency** — Multiple API keys probing same model must deduplicate correctly; race conditions must not lose results.
3. **Rollback atomicity** — Partial install failure must restore exact pre-install state (config, env, service, Claude settings).
4. **Dashboard WebSocket** — Connection storms on service restart must not leak memory or crash the server.
5. **Secret handling** — API keys must never appear in logs, CLI args, or config files; only in protected EnvironmentFile.

---

## File Structure Overview

### New Files
```
nclaude-installer/
├── config/
│   ├── providers.json              # Provider definitions (NIM, OpenAI, Anthropic, etc.)
│   └── models/
│       ├── nvidia-nim.json         # NVIDIA NIM models (moved from models.json)
│       ├── openai.json             # OpenAI models
│       ├── anthropic.json          # Anthropic models
│       └── local.json              # Local/OLLAMA models
├── scripts/
│   ├── provider_registry.py        # Multi-provider probing & config generation
│   ├── secrets_manager.py          # Secure secrets handling
│   ├── config_validator.py         # Config validation schemas
│   └── health_monitor.py           # Background health monitoring
├── tests/
│   ├── test_provider_registry.py
│   ├── test_secrets_manager.py
│   ├── test_config_validator.py
│   ├── test_health_monitor.py
│   └── integration/
│       ├── test_install_flow.py
│       └── test_dashboard_api.py
├── dashboard/
│   ├── api/
│   │   ├── routes/
│   │   │   ├── models.py
│   │   │   ├── providers.py
│   │   │   ├── service.py
│   │   │   ├── health.py
│   │   │   └── websocket.py
│   │   └── middleware/
│   │       ├── auth.py
│   │       └── rate_limit.py
│   ├── services/
│   │   ├── probe_scheduler.py
│   │   └── alert_manager.py
│   └── frontend/
│       ├── src/
│       │   ├── pages/
│       │   │   ├── Providers.tsx
│       │   │   ├── Alerts.tsx
│       │   │   └── Settings.tsx
│       │   ├── components/
│       │   │   ├── charts/
│       │   │   ├── forms/
│       │   │   └── widgets/
│       │   └── hooks/
│       │       └── useWebSocket.ts
├── .github/
│   └── workflows/
│       ├── ci.yml
│       └── release.yml
├── pyproject.toml                  # Modern Python packaging
├── pytest.ini
├── ruff.toml
├── Makefile                        # Enhanced with new targets
└── docs/
    ├── architecture.md
    ├── providers.md
    ├── dashboard.md
    └── troubleshooting.md
```

### Modified Files
```
nclaude-installer/
├── install.sh                      # Multi-provider support, better UX
├── uninstall.sh                    # Clean multi-provider removal
├── scripts/nim_registry.py         # Refactored to use provider_registry.py
├── config/models.json              # → config/models/nvidia-nim.json
├── dashboard/main.py               # Modularized into api/routes/
├── dashboard/frontend/src/App.tsx  # New routes for Providers, Alerts, Settings
├── dashboard/frontend/package.json # Updated deps
├── dashboard/requirements.txt      # Updated Python deps
└── README.md                       # Updated documentation
```

---

## Task Breakdown

### Phase 1: Foundation & Tooling (Tasks 1-4)

### Task 1: Modernize Python Packaging & Linting

**Files:**
- Create: `nclaude-installer/pyproject.toml`
- Create: `nclaude-installer/ruff.toml`
- Create: `nclaude-installer/pytest.ini`
- Modify: `nclaude-installer/Makefile`
- Test: `nclaude-installer/tests/test_linting.py`

**Interfaces:**
- Produces: `pyproject.toml` with `[project]`, `[tool.ruff]`, `[tool.pytest.ini_options]`, `[tool.bandit]`

- [ ] **Step 1: Write failing lint test**

```python
# tests/test_linting.py
import subprocess
def test_ruff_passes():
    result = subprocess.run(["ruff", "check", "scripts", "dashboard"], capture_output=True, text=True)
    assert result.returncode == 0, f"Ruff failed: {result.stdout}\n{result.stderr}"

def test_bandit_passes():
    result = subprocess.run(["bandit", "-r", "scripts", "dashboard"], capture_output=True, text=True)
    assert result.returncode == 0, f"Bandit failed: {result.stdout}\n{result.stderr}"
```

- [ ] **Step 2: Run test to verify it fails** (no config exists yet)

- [ ] **Step 3: Create `pyproject.toml` with modern packaging**

```toml
[project]
name = "nclaude-installer"
version = "1.0.0"
description = "NVIDIA NIM + Multi-provider LiteLLM gateway for Claude Code"
requires-python = ">=3.10"
dependencies = [
    "fastapi>=0.110",
    "uvicorn[standard]>=0.29",
    "aiohttp>=3.9",
    "psutil>=5.9",
    "pyyaml>=6.0",
    "pydantic>=2.7",
    "pydantic-settings>=2.3",
]
[project.optional-dependencies]
dev = ["pytest>=8.0", "pytest-asyncio>=0.23", "pytest-cov>=4.1", "ruff>=0.5", "bandit>=1.7", "mypy>=1.10"]

[tool.ruff]
target-version = "py310"
line-length = 100
select = ["E", "F", "I", "UP", "B", "C4", "SIM", "T20", "W", "PTH"]
ignore = ["S101", "B101"]  # assert, assert in tests

[tool.pytest.ini_options]
asyncio_mode = "auto"
testpaths = ["tests"]
python_files = ["test_*.py"]
python_functions = ["test_*"]

[tool.bandit]
exclude_dirs = ["tests", "__pycache__", "frontend/node_modules"]
skips = ["B101", "B603"]  # assert, subprocess with shell=False
```

- [ ] **Step 4: Update `Makefile` with new targets**

```makefile
.PHONY: install uninstall lint test format typecheck ci-dev ci-release

lint:
	ruff check scripts dashboard
	bandit -r scripts dashboard

format:
	ruff format scripts dashboard

typecheck:
	mypy scripts dashboard

test:
	pytest -v --cov=scripts --cov=dashboard --cov-report=term-missing

ci-dev: lint typecheck test

install: ci-dev
	./install.sh

uninstall:
	./uninstall.sh
```

- [ ] **Step 5: Run tests to verify they pass**

- [ ] **Step 6: Commit**

---

### Task 2: Create Provider Registry System

**Files:**
- Create: `nclaude-installer/config/providers.json`
- Create: `nclaude-installer/config/models/nvidia-nim.json` (moved from models.json)
- Create: `nclaude-installer/config/models/openai.json`
- Create: `nclaude-installer/config/models/anthropic.json`
- Create: `nclaude-installer/config/models/local.json`
- Create: `nclaude-installer/scripts/provider_registry.py`
- Modify: `nclaude-installer/scripts/nim_registry.py` (refactor to use provider_registry)
- Test: `nclaude-installer/tests/test_provider_registry.py`

**Interfaces:**
- `provider_registry.py` exports:
  - `load_providers() -> list[ProviderConfig]`
  - `load_models(provider_id: str) -> list[ModelCandidate]`
  - `probe_provider(provider_id: str, ...) -> ProbeResult`
  - `build_config(probe_results: list[ProbeResult]) -> LiteLLMConfig`
  - `ProviderConfig`: `{id, name, base_url, api_key_env_prefix, model_path_prefix, auth_header_format}`
  - `ModelCandidate`: `{rank, legacy_id, model_id, provider_id}`

- [ ] **Step 1: Write failing tests for provider registry**

```python
# tests/test_provider_registry.py
import json
from pathlib import Path
from scripts.provider_registry import load_providers, load_models, ProviderConfig, ModelCandidate

def test_load_providers():
    providers = load_providers()
    assert len(providers) >= 1
    nim = next(p for p in providers if p.id == "nvidia-nim")
    assert nim.base_url == "https://integrate.api.nvidia.com/v1"
    assert nim.api_key_env_prefix == "NVIDIA_NIM_API_KEY"

def test_load_nvidia_models():
    models = load_models("nvidia-nim")
    assert len(models) >= 14
    assert all(m.provider_id == "nvidia-nim" for m in models)

def test_load_openai_models():
    models = load_models("openai")
    assert len(models) >= 3
    assert all(m.provider_id == "openai" for m in models)

def test_provider_config_validation():
    # Invalid provider should raise
    import pytest
    with pytest.raises(ValueError):
        ProviderConfig(id="", name="", base_url="", api_key_env_prefix="", model_path_prefix="")
```

- [ ] **Step 2: Run test to verify it fails**

- [ ] **Step 3: Create `providers.json`**

```json
{
  "schema_version": 1,
  "providers": [
    {
      "id": "nvidia-nim",
      "name": "NVIDIA NIM",
      "base_url": "https://integrate.api.nvidia.com/v1",
      "api_key_env_prefix": "NVIDIA_NIM_API_KEY",
      "model_path_prefix": "nvidia_nim/",
      "auth_header_format": "Bearer {key}",
      "probe_endpoint": "/chat/completions",
      "health_endpoints": ["/health/liveliness", "/health/readiness"],
      "supported_modalities": ["text", "vision"],
      "rate_limit_rpm": 60
    },
    {
      "id": "openai",
      "name": "OpenAI",
      "base_url": "https://api.openai.com/v1",
      "api_key_env_prefix": "OPENAI_API_KEY",
      "model_path_prefix": "openai/",
      "auth_header_format": "Bearer {key}",
      "probe_endpoint": "/chat/completions",
      "health_endpoints": ["/models"],
      "supported_modalities": ["text", "vision", "audio"],
      "rate_limit_rpm": 3000
    },
    {
      "id": "anthropic",
      "name": "Anthropic",
      "base_url": "https://api.anthropic.com/v1",
      "api_key_env_prefix": "ANTHROPIC_API_KEY",
      "model_path_prefix": "anthropic/",
      "auth_header_format": "x-api-key: {key}",
      "probe_endpoint": "/messages",
      "health_endpoints": ["/health"],
      "supported_modalities": ["text", "vision"],
      "rate_limit_rpm": 1000
    },
    {
      "id": "local",
      "name": "Local (Ollama/vLLM)",
      "base_url": "http://127.0.0.1:11434/v1",
      "api_key_env_prefix": "LOCAL_API_KEY",
      "model_path_prefix": "local/",
      "auth_header_format": "Bearer {key}",
      "probe_endpoint": "/chat/completions",
      "health_endpoints": ["/health", "/api/tags"],
      "supported_modalities": ["text"],
      "rate_limit_rpm": 0
    }
  ]
}
```

- [ ] **Step 4: Create model registry files** (nvidia-nim.json from existing models.json, plus openai.json, anthropic.json, local.json with example models)

- [ ] **Step 5: Implement `provider_registry.py`** with:
  - `ProviderConfig` and `ModelCandidate` dataclasses
  - `load_providers()` with validation
  - `load_models(provider_id)` with normalization per provider
  - `probe_provider()` with multi-key support
  - `build_config()` generating LiteLLM router config with fallbacks
  - Provider-specific model ID normalization (NIM: strip one `nvidia/`, OpenAI: passthrough, etc.)

- [ ] **Step 6: Refactor `nim_registry.py`** to import and use `provider_registry`; keep CLI interface for backward compatibility

- [ ] **Step 7: Run tests to verify they pass**

- [ ] **Step 8: Commit**

---

### Task 3: Secrets Manager & Secure Config Handling

**Files:**
- Create: `nclaude-installer/scripts/secrets_manager.py`
- Create: `nclaude-installer/scripts/config_validator.py`
- Modify: `nclaude-installer/install.sh` (use secrets_manager)
- Test: `nclaude-installer/tests/test_secrets_manager.py`
- Test: `nclaude-installer/tests/test_config_validator.py`

**Interfaces:**
- `secrets_manager.py`:
  - `load_keys(prefix: str) -> list[str]` — from env vars only
  - `write_env_file(path: Path, keys: dict[str, str]) -> None` — atomic, mode 0600
  - `read_env_file(path: Path) -> dict[str, str]` — safe parsing, no shell eval
  - `generate_master_key() -> str`
  - `mask_key(key: str) -> str` — for logging

- `config_validator.py`:
  - `validate_litellm_config(config: dict) -> ValidationResult`
  - `validate_probe_results(results: dict) -> ValidationResult`
  - `ValidationResult`: `{valid: bool, errors: list[str], warnings: list[str]}`

- [ ] **Step 1: Write failing tests**

```python
# tests/test_secrets_manager.py
import tempfile
from pathlib import Path
from scripts.secrets_manager import load_keys, write_env_file, read_env_file, generate_master_key, mask_key

def test_load_keys_from_env(monkeypatch):
    monkeypatch.setenv("TEST_API_KEY", "sk-primary")
    monkeypatch.setenv("TEST_API_KEY_02", "sk-secondary")
    keys = load_keys("TEST_API_KEY")
    assert keys == ["sk-primary", "sk-secondary"]

def test_write_read_env_file():
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "env"
        write_env_file(path, {"KEY1": "val1", "KEY2": "val2"})
        assert path.stat().st_mode & 0o777 == 0o600
        data = read_env_file(path)
        assert data == {"KEY1": "val1", "KEY2": "val2"}

def test_mask_key():
    assert mask_key("sk-abcdefghijklmnop") == "sk-abc...nop"
    assert mask_key("short") == "****"

# tests/test_config_validator.py
from scripts.config_validator import validate_litellm_config, validate_probe_results

def test_validate_litellm_config():
    config = {"model_list": [], "router_settings": {}, "general_settings": {}}
    result = validate_litellm_config(config)
    assert result.valid is False
    assert "model_list must not be empty" in result.errors

def test_validate_probe_results():
    results = {"schema_version": 1, "results": [], "active_model_ids": []}
    result = validate_probe_results(results)
    assert result.valid is False
    assert "no active models" in str(result.errors).lower()
```

- [ ] **Step 2: Run test to verify it fails**

- [ ] **Step 3: Implement `secrets_manager.py`** with secure file operations, no shell eval, key masking

- [ ] **Step 4: Implement `config_validator.py`** with comprehensive schema validation

- [ ] **Step 5: Update `install.sh`** to use `secrets_manager` functions via Python subprocess

- [ ] **Step 6: Run tests to verify they pass**

- [ ] **Step 7: Commit**

---

### Task 4: Health Monitor & Background Probe Scheduler

**Files:**
- Create: `nclaude-installer/scripts/health_monitor.py`
- Create: `nclaude-installer/dashboard/services/probe_scheduler.py`
- Create: `nclaude-installer/dashboard/services/alert_manager.py`
- Test: `nclaude-installer/tests/test_health_monitor.py`

**Interfaces:**
- `health_monitor.py`:
  - `check_service_health(host: str, port: int) -> HealthStatus`
  - `check_model_health(base_url: str, model: str, master_key: str) -> ModelHealth`
  - `HealthStatus`: `{healthy: bool, liveliness: bool, readiness: bool, latency_ms: float, error: str|None}`
  - `ModelHealth`: `{model: str, reachable: bool, latency_ms: float, error: str|None}`

- `probe_scheduler.py`:
  - `ProbeScheduler` class with `start()`, `stop()`, `schedule_probe(provider_id, interval_hours)`
  - Runs probes in background, stores history, triggers alerts

- `alert_manager.py`:
  - `AlertManager` with `check_alerts(health_data)`, `send_alert(alert)`
  - Alert types: `SERVICE_DOWN`, `MODEL_UNHEALTHY`, `HIGH_LATENCY`, `RATE_LIMITED`, `NO_ACTIVE_MODELS`

- [ ] **Step 1: Write failing tests**

- [ ] **Step 2: Implement `health_monitor.py`** with async HTTP checks, timeout handling

- [ ] **Step 3: Implement `probe_scheduler.py`** with asyncio background tasks, persistent schedule

- [ ] **Step 4: Implement `alert_manager.py`** with configurable thresholds, webhook/email stubs

- [ ] **Step 5: Run tests to verify they pass**

- [ ] **Step 6: Commit**

---

### Phase 2: Installer Enhancement (Tasks 5-7)

### Task 5: Multi-Provider Installer Flow

**Files:**
- Modify: `nclaude-installer/install.sh` (major rewrite)
- Modify: `nclaude-installer/uninstall.sh`
- Test: `nclaude-installer/tests/integration/test_install_flow.py`

**Interfaces:**
- `install.sh` new behavior:
  - Interactive provider selection (checkbox menu)
  - Per-provider API key collection
  - Probe mode per provider (all/primary)
  - Combined fallback chain across providers
  - Preserves all provider keys on upgrade

- [ ] **Step 1: Write integration test skeleton** (mock providers, test install→probe→build→service→smoke→rollback)

- [ ] **Step 2: Rewrite `install.sh`** with:
  - Provider selection UI (gum or custom bash menu)
  - Load providers from `config/providers.json`
  - Collect API keys per provider (support `_02`, `_03` suffixes)
  - Run probes in parallel per provider
  - Merge results, sort by latency (optional), build unified fallback chain
  - Generate combined LiteLLM config with all providers
  - Single systemd service, single master key
  - Rollback restores all provider configs

- [ ] **Step 3: Update `uninstall.sh`** to clean up all provider data

- [ ] **Step 4: Run integration tests**

- [ ] **Step 5: Commit**

---

### Task 6: Installer UX & Reliability Improvements

**Files:**
- Modify: `nclaude-installer/install.sh`
- Modify: `nclaude-installer/scripts/provider_registry.py` (add progress reporting)
- Test: `nclaude-installer/tests/integration/test_install_ux.py`

**Features:**
- Progress bars for probing (tqdm or custom)
- Dry-run mode (`--dry-run`) showing what would change
- Verbose/quiet flags
- Pre-flight checks (disk space, port availability, systemd)
- Better error messages with remediation hints
- Colored output with `--color=auto|always|never`
- Configurable timeouts per provider

- [ ] **Step 1: Write tests for new flags and behaviors**

- [ ] **Step 2: Implement dry-run, progress, color, pre-flight**

- [ ] **Step 3: Run tests**

- [ ] **Step 4: Commit**

---

### Task 7: Configuration Migration & Upgrade Path

**Files:**
- Create: `nclaude-installer/scripts/migrate_config.py`
- Modify: `nclaude-installer/install.sh` (auto-migrate on upgrade)
- Test: `nclaude-installer/tests/test_migration.py`

**Features:**
- Detect legacy `models.json` and migrate to `config/models/nvidia-nim.json`
- Preserve existing master key and API keys
- Migrate probe history to new format
- Backup before migration
- Rollback migration on failure

- [ ] **Step 1: Write migration tests with legacy fixtures**

- [ ] **Step 2: Implement `migrate_config.py`**

- [ ] **Step 3: Integrate into `install.sh` upgrade path**

- [ ] **Step 4: Run tests**

- [ ] **Step 5: Commit**

---

### Phase 3: Dashboard API Modernization (Tasks 8-11)

### Task 8: Modularize Dashboard API Routes

**Files:**
- Create: `nclaude-installer/dashboard/api/routes/models.py`
- Create: `nclaude-installer/dashboard/api/routes/providers.py`
- Create: `nclaude-installer/dashboard/api/routes/service.py`
- Create: `nclaude-installer/dashboard/api/routes/health.py`
- Create: `nclaude-installer/dashboard/api/routes/websocket.py`
- Create: `nclaude-installer/dashboard/api/routes/alerts.py`
- Create: `nclaude-installer/dashboard/api/middleware/auth.py`
- Create: `nclaude-installer/dashboard/api/middleware/rate_limit.py`
- Modify: `nclaude-installer/dashboard/main.py` (wire up routes)
- Test: `nclaude-installer/tests/integration/test_dashboard_api.py`

**Interfaces:**
- Each route module exports `router: APIRouter`
- `main.py` includes all routers with prefixes: `/api/models`, `/api/providers`, `/api/service`, `/api/health`, `/api/alerts`, `/ws`
- Auth middleware: optional API key auth for mutating endpoints
- Rate limit: 60 req/min default, configurable

- [ ] **Step 1: Write API contract tests**

- [ ] **Step 2: Create route modules** with full CRUD for each resource

- [ ] **Step 3: Implement auth & rate limit middleware**

- [ ] **Step 4: Refactor `main.py`** to compose routers, remove inline logic

- [ ] **Step 5: Run tests**

- [ ] **Step 6: Commit**

---

### Task 9: Real-time WebSocket Enhancements

**Files:**
- Modify: `nclaude-installer/dashboard/api/routes/websocket.py`
- Create: `nclaude-installer/dashboard/services/websocket_manager.py`
- Test: `nclaude-installer/tests/test_websocket.py`

**Features:**
- Connection pooling with heartbeat
- Subscription model (clients subscribe to topics: `models`, `service`, `health`, `alerts`)
- Automatic reconnection with exponential backoff (client-side)
- Message acknowledgment for critical updates
- Broadcast optimization (only send changed fields)

- [ ] **Step 1: Write WebSocket tests**

- [ ] **Step 2: Implement subscription-based manager**

- [ ] **Step 3: Add heartbeat and connection health**

- [ ] **Step 4: Run tests**

- [ ] **Step 5: Commit**

---

### Task 10: Background Services Integration

**Files:**
- Modify: `nclaude-installer/dashboard/main.py` (lifespan)
- Modify: `nclaude-installer/dashboard/services/probe_scheduler.py`
- Modify: `nclaude-installer/dashboard/services/alert_manager.py`
- Test: `nclaude-installer/tests/test_background_services.py`

**Features:**
- Probe scheduler starts on dashboard startup
- Alert manager evaluates health on each probe result
- Configurable probe intervals per provider
- Alert history persisted to `~/.local/state/nclaude/alerts/`
- WebSocket broadcasts for alerts

- [ ] **Step 1: Write tests**

- [ ] **Step 2: Integrate scheduler and alert manager into lifespan**

- [ ] **Step 3: Add configuration via environment variables**

- [ ] **Step 4: Run tests**

- [ ] **Step 5: Commit**

---

### Task 11: Dashboard API Documentation & OpenAPI

**Files:**
- Modify: `nclaude-installer/dashboard/main.py` (OpenAPI config)
- Create: `nclaude-installer/docs/dashboard.md`

**Features:**
- Comprehensive OpenAPI schemas for all endpoints
- Example requests/responses
- Authentication documentation
- WebSocket message format documentation
- Auto-generated docs at `/docs` and `/redoc`

- [ ] **Step 1: Add Pydantic models with examples**

- [ ] **Step 2: Configure FastAPI OpenAPI metadata**

- [ ] **Step 3: Write dashboard.md documentation**

- [ ] **Step 4: Verify `/docs` renders correctly**

- [ ] **Step 5: Commit**

---

### Phase 4: Dashboard Frontend Enhancement (Tasks 12-15)

### Task 12: Update Frontend Dependencies & Tooling

**Files:**
- Modify: `nclaude-installer/dashboard/frontend/package.json`
- Create: `nclaude-installer/dashboard/frontend/eslint.config.js`
- Create: `nclaude-installer/dashboard/frontend/.prettierrc`
- Test: `nclaude-installer/dashboard/frontend/tests/`

**Updates:**
- React 18.3, TypeScript 5.5, Vite 5.4
- Tailwind CSS 3.4, shadcn/ui latest
- React Router 6.26, TanStack Query 5.5
- ESLint 9 flat config, Prettier 3.3
- Vitest for unit tests, Playwright for e2e

- [ ] **Step 1: Update package.json with latest versions**

- [ ] **Step 2: Configure ESLint + Prettier**

- [ ] **Step 3: Run `npm install` and `npm run lint`**

- [ ] **Step 4: Commit**

---

### Task 13: New Frontend Pages & Components

**Files:**
- Create: `nclaude-installer/dashboard/frontend/src/pages/Providers.tsx`
- Create: `nclaude-installer/dashboard/frontend/src/pages/Alerts.tsx`
- Create: `nclaude-installer/dashboard/frontend/src/pages/Settings.tsx`
- Create: `nclaude-installer/dashboard/frontend/src/components/charts/LatencyChart.tsx`
- Create: `nclaude-installer/dashboard/frontend/src/components/charts/HealthTimeline.tsx`
- Create: `nclaude-installer/dashboard/frontend/src/components/forms/ProviderForm.tsx`
- Create: `nclaude-installer/dashboard/frontend/src/components/widgets/MetricCard.tsx`
- Create: `nclaude-installer/dashboard/frontend/src/components/widgets/StatusBadge.tsx`
- Modify: `nclaude-installer/dashboard/frontend/src/App.tsx` (add routes)
- Modify: `nclaude-installer/dashboard/frontend/src/components/layout/Sidebar.tsx` (add nav items)
- Test: `nclaude-installer/dashboard/frontend/tests/pages/`

**Features:**
- **Providers page**: List providers, show models, trigger per-provider probes, add/remove providers
- **Alerts page**: Alert history, filter by severity, acknowledge, webhook config
- **Settings page**: Dashboard config (poll interval, theme, notifications), probe scheduler config
- **Charts**: Latency trends (Recharts), health timeline, fallback chain visualization
- **Components**: Reusable MetricCard, StatusBadge, ProviderForm with validation

- [ ] **Step 1: Write component tests (Vitest + React Testing Library)**

- [ ] **Step 2: Implement Providers page** with provider cards, model tables, probe trigger

- [ ] **Step 3: Implement Alerts page** with timeline, filters, acknowledgment

- [ ] **Step 4: Implement Settings page** with form validation, persistence

- [ ] **Step 5: Create chart components** using Recharts

- [ ] **Step 6: Update App.tsx and Sidebar**

- [ ] **Step 7: Run `npm run test` and `npm run build`**

- [ ] **Step 8: Commit**

---

### Task 14: Real-time Frontend with WebSocket

**Files:**
- Create: `nclaude-installer/dashboard/frontend/src/hooks/useWebSocket.ts`
- Create: `nclaude-installer/dashboard/frontend/src/hooks/useDashboardRealtime.ts`
- Modify: `nclaude-installer/dashboard/frontend/src/hooks/useDashboard.ts`
- Modify: All pages to use real-time data
- Test: `nclaude-installer/dashboard/frontend/tests/hooks/`

**Features:**
- `useWebSocket`: Auto-reconnect, subscription management, message parsing
- `useDashboardRealtime`: Subscribes to topics, merges with REST data
- Optimistic UI updates for service control
- Toast notifications for alerts
- Connection status indicator in header

- [ ] **Step 1: Write hook tests**

- [ ] **Step 2: Implement useWebSocket with reconnection logic**

- [ ] **Step 3: Implement useDashboardRealtime**

- [ ] **Step 4: Integrate into all pages**

- [ ] **Step 5: Add toast notifications (sonner)**

- [ ] **Step 6: Run tests**

- [ ] **Step 7: Commit**

---

### Task 15: Frontend Polish & Accessibility

**Files:**
- Modify: Multiple frontend files
- Test: `nclaude-installer/dashboard/frontend/tests/a11y/`

**Features:**
- Full keyboard navigation
- ARIA labels on all interactive elements
- Color contrast compliance (WCAG AA)
- Dark/light theme with system preference detection
- Responsive design (mobile/tablet/desktop)
- Loading skeletons for all async data
- Error boundaries with retry
- Internationalization (i18n) for all new pages

- [ ] **Step 1: Run accessibility audit (axe-core)**

- [ ] **Step 2: Fix all violations**

- [ ] **Step 3: Add theme context and toggle**

- [ ] **Step 4: Implement responsive breakpoints**

- [ ] **Step 5: Add error boundaries**

- [ ] **Step 6: Extend i18n for new pages**

- [ ] **Step 7: Commit**

---

### Phase 5: Testing, CI/CD & Documentation (Tasks 16-18)

### Task 16: Comprehensive Test Suite

**Files:**
- Create: `nclaude-installer/tests/integration/test_install_flow.py`
- Create: `nclaude-installer/tests/integration/test_dashboard_api.py`
- Create: `nclaude-installer/tests/integration/test_multi_provider.py`
- Create: `nclaude-installer/tests/integration/test_rollback.py`
- Create: `nclaude-installer/tests/conftest.py` (fixtures)
- Modify: `nclaude-installer/pytest.ini` (if needed)

**Coverage Targets:**
- Unit tests: >90% for `scripts/`, `dashboard/api/`, `dashboard/services/`
- Integration tests: Full install→probe→service→smoke→uninstall flow
- Contract tests: API schemas, WebSocket messages
- Property tests: Config validation, probe deduplication

- [ ] **Step 1: Create conftest.py with fixtures** (temp dirs, mock providers, test keys)

- [ ] **Step 2: Write integration test for install flow** (with mocked NVIDIA API)

- [ ] **Step 3: Write integration test for multi-provider probe + config**

- [ ] **Step 4: Write integration test for rollback on failure**

- [ ] **Step 4: Write integration test for dashboard API endpoints**

- [ ] **Step 5: Run full test suite with coverage**

- [ ] **Step 6: Commit**

---

### Task 17: CI/CD Pipeline

**Files:**
- Create: `nclaude-installer/.github/workflows/ci.yml`
- Create: `nclaude-installer/.github/workflows/release.yml`
- Create: `nclaude-installer/.github/dependabot.yml`

**CI Pipeline:**
- Lint (ruff, bandit, eslint)
- Typecheck (mypy, tsc)
- Unit tests (pytest, vitest)
- Integration tests (with mocked providers)
- Build frontend
- Security scan (trivy, npm audit)
- Docker build test (if applicable)

**Release Pipeline:**
- Tag-based trigger
- Run full CI
- Build release artifacts (zip, sha256)
- Generate changelog from conventional commits
- Create GitHub Release
- Publish to package registry (optional)

- [ ] **Step 1: Create ci.yml with matrix testing (Python 3.10, 3.11, 3.12)**

- [ ] **Step 2: Create release.yml**

- [ ] **Step 3: Create dependabot.yml**

- [ ] **Step 4: Test CI locally with act or push to fork**

- [ ] **Step 5: Commit**

---

### Task 18: Documentation Overhaul

**Files:**
- Modify: `nclaude-installer/README.md`
- Create: `nclaude-installer/docs/architecture.md`
- Create: `nclaude-installer/docs/providers.md`
- Create: `nclaude-installer/docs/dashboard.md`
- Create: `nclaude-installer/docs/troubleshooting.md`
- Create: `nclaude-installer/docs/configuration.md`
- Create: `nclaude-installer/docs/development.md`

**Content:**
- **README.md**: Quick start, architecture diagram, feature highlights, links to docs
- **architecture.md**: Component diagram, data flow, security model
- **providers.md**: Adding custom providers, provider config schema, model registry format
- **dashboard.md**: API reference, WebSocket protocol, deployment, customization
- **troubleshooting.md**: Common issues, debug commands, log analysis
- **configuration.md**: All environment variables, config files, systemd overrides
- **development.md**: Local dev setup, testing, contributing, release process

- [ ] **Step 1: Write architecture.md with Mermaid diagrams**

- [ ] **Step 2: Write providers.md with examples**

- [ ] **Step 3: Write dashboard.md with API examples**

- [ ] **Step 4: Write troubleshooting.md from common issues**

- [ ] **Step 5: Write configuration.md with complete env var table**

- [ ] **Step 6: Write development.md**

- [ ] **Step 7: Update README.md to link all docs**

- [ ] **Step 8: Commit**

---

## Execution Order & Dependencies

```
Phase 1 (Foundation)          Phase 2 (Installer)         Phase 3 (Dashboard API)
├── Task 1: Packaging         ├── Task 5: Multi-provider  ├── Task 8: Modular routes
├── Task 2: Provider registry ├── Task 6: UX improvements ├── Task 9: WebSocket
├── Task 3: Secrets/Config    ├── Task 7: Migration       ├── Task 10: Background svcs
└── Task 4: Health monitor    └── (depends on 1-4)        └── Task 11: OpenAPI
         │                            │                          │
         └──────────────┬─────────────┴──────────────────────┘
                        ▼
              Phase 4 (Dashboard Frontend)
         ├── Task 12: Deps & tooling
         ├── Task 13: New pages (depends on 8,12)
         ├── Task 14: WebSocket (depends on 9,13)
         └── Task 15: Polish (depends on 13,14)
                        │
                        ▼
              Phase 5 (Testing, CI, Docs)
         ├── Task 16: Tests (depends on all)
         ├── Task 17: CI/CD (depends on 16)
         └── Task 18: Docs (depends on all)
```

---

## Self-Review Checklist

- [ ] **Spec coverage**: All existing features preserved + multi-provider, dashboard enhancements, reliability improvements
- [ ] **Step granularity**: Each step is one actionable task with checkable result
- [ ] **Type consistency**: Interfaces defined in Tasks 2,3,4 used consistently in later tasks
- [ ] **Review Focus addressed**: 
  - Multi-provider config validation → Task 3 tests
  - Probe concurrency/deduplication → Task 2 implementation + Task 16 tests
  - Rollback atomicity → Task 5 implementation + Task 16 rollback test
  - WebSocket connection storms → Task 9 heartbeat/pooling + Task 16 load test
  - Secret handling → Task 3 implementation + Task 16 security test
- [ ] **Proportion**: Plan is detailed but not a transcript; code bodies only for algorithms not determined by signatures