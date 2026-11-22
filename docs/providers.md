# Provider Adaptor System

nclaude now supports multiple AI providers through a pluggable adaptor system. This document explains how to configure, use, and extend the provider adaptors.

## Overview

The provider adaptor system allows nclaude to work with multiple AI providers beyond NVIDIA NIM. Each provider implements a common interface (`ProviderAdaptor`) for:

- Model registry management
- Health probing
- LiteLLM configuration generation

## Supported Providers

| Provider | Display Name | API Key Env Var | LiteLLM Prefix | Base URL |
|----------|--------------|-----------------|----------------|----------|
| `nvidia_nim` | NVIDIA NIM | `NVIDIA_NIM_API_KEY` | `nvidia_nim/` | `https://integrate.api.nvidia.com/v1` |
| `gemini` | Google Gemini | `GEMINI_API_KEY` | `gemini/` | `https://generativelanguage.googleapis.com/v1beta/openai/` |
| `openrouter` | OpenRouter | `OPENROUTER_API_KEY` | `openrouter/` | `https://openrouter.ai/api/v1` |
| `anthropic` | Anthropic | `ANTHROPIC_API_KEY` | `anthropic/` | `https://api.anthropic.com/v1` |
| `opencode` | OpenCode | `OPENCODE_API_KEY` | `opencode/` | `https://api.opencode.ai/v1` |
| `codex` | OpenAI Codex | `CODEX_API_KEY` | `openai/` | `https://api.openai.com/v1` |
| `kilocode` | KiloCode | `KILOCODE_API_KEY` | `kilocode/` | `https://api.kilocode.ai/v1` |

## Configuration

### API Keys

Each provider uses environment variables for API keys. The pattern is:

```bash
# Primary key (required)
export PROVIDER_API_KEY="your-api-key"

# Additional keys for rotation (optional)
export PROVIDER_API_KEY_02="second-key"
export PROVIDER_API_KEY_03="third-key"
```

Examples:
```bash
# NVIDIA NIM
export NVIDIA_NIM_API_KEY="nim-key"
export NVIDIA_NIM_API_KEY_02="nim-key-2"

# Google Gemini
export GEMINI_API_KEY="gemini-key"

# OpenRouter
export OPENROUTER_API_KEY="openrouter-key"

# Anthropic
export ANTHROPIC_API_KEY="anthropic-key"

# OpenCode
export OPENCODE_API_KEY="opencode-key"

# OpenAI Codex
export CODEX_API_KEY="codex-key"

# KiloCode
export KILOCODE_API_KEY="kilocode-key"
```

### Model Registries

Each provider has a model registry file in `config/<provider>_models.json`. The format:

```json
{
  "schema_version": 1,
  "provider": "Provider Name",
  "normalization": "Description of ID normalization",
  "models": [
    {"rank": 1, "legacy_id": "provider/model-name"},
    {"rank": 2, "legacy_id": "provider/another-model"}
  ]
}
```

The `legacy_id` format is `provider/model-name` where `provider` is the provider name (e.g., `gemini`, `openrouter`).

## Usage

### Listing Providers

```bash
# List all available providers
python scripts/probe_all.py --list-providers

# List models for a specific provider
python scripts/update_models.py --provider gemini --list
```

### Probing Models

Probe all providers:
```bash
python scripts/probe_all.py
```

Probe a specific provider:
```bash
python scripts/probe_all.py --provider gemini
```

Probe with custom settings:
```bash
python scripts/probe_all.py --provider openrouter --max-tokens 1024 --timeout 120 --interval 2.0
```

### Updating Model Registries

Update NVIDIA NIM models (updates both nclaude.py and config):
```bash
python scripts/update_models.py --provider nvidia_nim --fetch-api
```

Update other providers:
```bash
python scripts/update_models.py --provider gemini --fetch-api
python scripts/update_models.py --provider openrouter --fetch-api
```

Add/remove models manually:
```bash
python scripts/update_models.py --provider gemini --add "gemini/gemini-2.0-flash" --remove "gemini/gemini-1.5-flash-8b"
```

### Dashboard Integration

The dashboard automatically loads probe results from all providers. Models are displayed with provider prefix (e.g., `gemini/gemini-1.5-pro`, `openrouter/anthropic/claude-3.5-sonnet`).

Trigger probes from dashboard:
```bash
# Via API
curl -X POST http://localhost:8080/api/probe \
  -H "Content-Type: application/json" \
  -d '{"provider": "all", "max_tokens": 512}'

# Probe specific provider
curl -X POST http://localhost:8080/api/probe \
  -H "Content-Type: application/json" \
  -d '{"provider": "gemini", "max_tokens": 512}'
```

## Adding a New Provider

### 1. Create Provider Adaptor

Create a new file `scripts/providers/<provider>.py`:

```python
#!/usr/bin/env python3
"""<Provider Name> provider adaptor for nclaude."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any
from scripts.providers.base import ProviderAdaptor, ModelInfo, ProbeResult


class <ProviderName>Adaptor(ProviderAdaptor):
    """<Provider Name> provider adaptor."""

    provider_name = "<provider>"  # Unique identifier
    display_name = "<Provider Name>"
    default_base_url = "https://api.provider.com/v1"
    env_key_prefix = "PROVIDER"  # For PROVIDER_API_KEY env var
    litellm_provider_prefix = "provider/"  # LiteLLM prefix

    def load_models(self, registry_path: Path) -> list[ModelInfo]:
        """Load model registry from file."""
        data = json.loads(registry_path.read_text(encoding="utf-8"))
        rows = data.get("models")
        if not isinstance(rows, list) or not rows:
            raise ValueError("Model registry must contain a non-empty 'models' array.")

        result = []
        for row in rows:
            legacy = row.get("legacy_id")
            if not isinstance(legacy, str):
                raise TypeError("Every registry entry requires a string legacy_id.")
            model_id = self.normalize_model_id(legacy)
            result.append(ModelInfo(
                rank=int(row.get("rank", len(result) + 1)),
                legacy_id=legacy,
                model_id=model_id,
                metadata=row.get("metadata"),
            ))
        return result

    def normalize_model_id(self, legacy_id: str) -> str:
        """Convert legacy registry ID to provider API model ID."""
        value = legacy_id.strip()
        value = value.removeprefix("<provider>/")
        if not value or any(c.isspace() for c in value):
            raise ValueError(f"Invalid <Provider> model ID: {legacy_id!r}")
        return value

    def get_probe_endpoint(self, base_url: str) -> str:
        """Return the probe endpoint URL for this provider."""
        return base_url.rstrip("/") + "/chat/completions"  # Or provider-specific endpoint

    def build_probe_payload(self, model_id: str, max_tokens: int) -> dict[str, Any]:
        """Build provider-specific probe request payload."""
        return {
            "model": model_id,
            "messages": [{
                "role": "user",
                "content": "Reply with exactly PROVIDER_OK. Do not include analysis or explanation."
            }],
            "max_tokens": max_tokens,
            "stream": False,
        }

    def parse_probe_response(
        self, model_id: str, legacy_id: str, status: int, body: Any, latency: float, key_index: str
    ) -> ProbeResult:
        """Parse provider-specific probe response into standard ProbeResult."""
        # Implement provider-specific response parsing
        ...

    def get_litellm_model_name(self, model_id: str) -> str:
        """Convert provider model ID to LiteLLM model name."""
        return f"{self.litellm_provider_prefix}{model_id}"
```

### 2. Create Model Registry

Create `config/<provider>_models.json`:

```json
{
  "schema_version": 1,
  "provider": "<Provider Name>",
  "normalization": "Remove exactly one leading legacy '<provider>/' prefix.",
  "models": [
    {"rank": 1, "legacy_id": "<provider>/model-1"},
    {"rank": 2, "legacy_id": "<provider>/model-2"}
  ]
}
```

### 3. Write Tests

Create `tests/test_<provider>_adaptor.py`:

```python
#!/usr/bin/env python3
"""Tests for <ProviderName>Adaptor."""
from scripts.providers.<provider> import <ProviderName>Adaptor

def test_<provider>_adaptor_attributes():
    adaptor = <ProviderName>Adaptor()
    assert adaptor.provider_name == "<provider>"
    assert adaptor.display_name == "<Provider Name>"
    assert adaptor.env_key_prefix == "PROVIDER"
    assert adaptor.litellm_provider_prefix == "provider/"

# Add more tests for normalize_model_id, load_models, etc.
```

### 4. Run Tests

```bash
python -m pytest tests/test_<provider>_adaptor.py -v
```

### 5. Special Cases

#### Non-OpenAI-Compatible APIs

If the provider doesn't use OpenAI-compatible API (e.g., Anthropic Messages API):

1. Override `get_probe_endpoint()` to return the correct endpoint (e.g., `/messages`)
2. Override `build_probe_payload()` to use provider-specific request format
3. Override `parse_probe_response()` to parse provider-specific response format

Example (Anthropic):
```python
def get_probe_endpoint(self, base_url: str) -> str:
    return base_url.rstrip("/") + "/messages"

def build_probe_payload(self, model_id: str, max_tokens: int) -> dict[str, Any]:
    return {
        "model": model_id,
        "max_tokens": max_tokens,
        "messages": [{
            "role": "user",
            "content": "Reply with exactly ANTHROPIC_OK."
        }],
    }

def parse_probe_response(self, model_id: str, legacy_id: str, status: int, body: Any, latency: float, key_index: str) -> ProbeResult:
    # Parse Anthropic Messages API response format
    if status == 200 and isinstance(body, dict):
        content_list = body.get("content")
        if isinstance(content_list, list) and content_list:
            first_content = content_list[0]
            if first_content.get("type") == "text" and first_content.get("text", "").strip():
                return ProbeResult(..., state="ACTIVE", ...)
    # ... handle other status codes
```

#### Different LiteLLM Prefix

If the provider uses a different LiteLLM prefix than the provider name (e.g., Codex uses `openai/`):

```python
litellm_provider_prefix = "openai/"  # Not "codex/"
```

## LiteLLM Configuration Generation

When probes complete successfully, the `build` command generates a LiteLLM config with models from all active providers. Each model entry includes:

```yaml
model_list:
  - model_name: "nclaude"  # Primary model
    litellm_params:
      model: "nvidia_nim/google/gemma-3-12b-it"
      api_base: "https://integrate.api.nvidia.com/v1"
      api_key: "os.environ/NVIDIA_NIM_API_KEY,os.environ/NVIDIA_NIM_API_KEY_02"
      drop_params: true
      timeout: 120
  - model_name: "nclaude-fallback-02"
    litellm_params:
      model: "gemini/gemini-1.5-pro"
      api_base: "https://generativelanguage.googleapis.com/v1beta/openai/"
      api_key: "os.environ/GEMINI_API_KEY"
      drop_params: true
      timeout: 120
```

The router automatically falls back through models in order of probe latency (fastest first).

## Troubleshooting

### Provider Not Discovered

Ensure:
1. The adaptor file is in `scripts/providers/<provider>.py`
2. The class name follows the pattern `<ProviderName>Adaptor`
3. The class inherits from `ProviderAdaptor`
4. All abstract methods are implemented

### Probe Failures

Check:
1. API key is set correctly: `echo $PROVIDER_API_KEY`
2. Base URL is correct for the provider
3. Network connectivity to the provider API
4. Model IDs in registry match provider's available models

### LiteLLM Config Issues

1. Verify `api_base` matches provider's OpenAI-compatible endpoint
2. Check `litellm_provider_prefix` matches LiteLLM's expected format
3. Ensure model names in config match what LiteLLM expects

## Architecture

```
scripts/
├── providers/
│   ├── __init__.py          # Exports base classes and registry
│   ├── base.py              # ProviderAdaptor abstract base class
│   ├── registry.py          # ProviderRegistry for auto-discovery
│   ├── nvidia_nim.py        # NVIDIA NIM adaptor
│   ├── gemini.py            # Google Gemini adaptor
│   ├── openrouter.py        # OpenRouter adaptor
│   ├── anthropic.py         # Anthropic adaptor
│   ├── opencode.py          # OpenCode adaptor
│   ├── codex.py             # OpenAI Codex adaptor
│   └── kilocode.py          # KiloCode adaptor
├── probe_all.py             # Unified multi-provider probe script
├── nim_registry.py          # NVIDIA NIM specific probe/build (legacy CLI)
├── update_models.py         # Model registry update script
└── ...

dashboard/
└── main.py                  # FastAPI dashboard with multi-provider support
```