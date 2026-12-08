# Provider Adaptors Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a provider adaptor system to nclaude that supports multiple AI providers (gemini, agy, opencode, openrouter, codex, kilocode) alongside the existing NVIDIA NIM provider, with a unified interface for model registry, probing, and LiteLLM config generation.

**Architecture:** Create a base `ProviderAdaptor` abstract class with provider-specific implementations. Each adaptor handles model registry loading, health probing, and LiteLLM config generation for its provider. A `ProviderRegistry` manages all adaptors and provides a unified API. The existing NVIDIA NIM logic is refactored into a `NvidiaNimAdaptor` for consistency.

**Tech Stack:** Python 3.11+, FastAPI, Pydantic, aiohttp, LiteLLM, existing nclaude patterns

**Spec:** This plan implements the provider adaptor feature based on the existing nclaude codebase patterns.

## Global Constraints

- All new code follows existing nclaude patterns (type hints, error handling, atomic writes)
- Provider adaptors must be pluggable - adding a new provider requires only creating a new adaptor class
- Existing NVIDIA NIM functionality must remain unchanged for backward compatibility
- Configuration uses environment variables for API keys (consistent with NVIDIA_NIM_API_KEY pattern)
- Probe results stored in the same state directory structure

## Review Focus

1. **Provider API key handling** - Each provider may have different auth patterns (single key, multiple keys, OAuth). Adaptors must handle gracefully.
2. **Model ID normalization** - Each provider has different model ID formats. Normalization must be provider-specific but consistent.
3. **Probe compatibility** - Not all providers support OpenAI-compatible `/chat/completions`. Adaptors must handle provider-specific probe endpoints.
4. **LiteLLM config generation** - Each provider maps to different LiteLLM provider prefixes (e.g., `gemini/`, `openrouter/`, `anthropic/`).
5. **Backward compatibility** - Existing `nim_registry.py` CLI and dashboard must continue working without modification.

---

### Task 1: Create Base Provider Adaptor Interface

**Files:**
- Create: `nclaude-installer/scripts/providers/__init__.py`
- Create: `nclaude-installer/scripts/providers/base.py`
- Create: `nclaude-installer/scripts/providers/registry.py`

**Interfaces:**
- Consumes: None (foundational)
- Produces: `ProviderAdaptor` abstract base class, `ProviderRegistry` class, provider discovery mechanism

- [ ] **Step 1: Write failing tests for base adaptor**

```python
# tests/test_providers_base.py
import pytest
from scripts.providers.base import ProviderAdaptor, ModelInfo, ProbeResult
from scripts.providers.registry import ProviderRegistry

def test_provider_adaptor_is_abstract():
    with pytest.raises(TypeError):
        ProviderAdaptor()  # Cannot instantiate abstract class

def test_provider_registry_discovers_adaptors():
    registry = ProviderRegistry()
    # Should at least have nvidia_nim after refactoring
    assert "nvidia_nim" in registry.list_providers()
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_providers_base.py -v`
Expected: FAIL with "No module named 'scripts.providers'"

- [ ] **Step 3: Implement `ProviderAdaptor` base class in `scripts/providers/base.py`**

```python
from __future__ import annotations
import abc
from dataclasses import dataclass
from pathlib import Path
from typing import Any

@dataclass
class ModelInfo:
    rank: int
    legacy_id: str
    model_id: str  # Normalized ID for API calls
    metadata: dict[str, Any] | None = None

@dataclass
class ProbeResult:
    model_id: str
    legacy_id: str
    state: str  # ACTIVE, UNAVAILABLE, AUTH_ERROR, etc.
    status_code: int | None
    latency_seconds: float | None
    reason: str | None
    key_index: str | None = None
    rank: int = 0

class ProviderAdaptor(abc.ABC):
    # Class attributes each subclass must define
    provider_name: str
    display_name: str
    default_base_url: str
    env_key_prefix: str  # e.g., "NVIDIA_NIM" for NVIDIA_NIM_API_KEY
    litellm_provider_prefix: str  # e.g., "nvidia_nim/"

    @abc.abstractmethod
    def load_models(self, registry_path: Path) -> list[ModelInfo]:
        """Load model registry from file."""
        pass

    @abc.abstractmethod
    def normalize_model_id(self, legacy_id: str) -> str:
        """Convert legacy registry ID to provider API model ID."""
        pass

    @abc.abstractmethod
    def get_probe_endpoint(self, base_url: str) -> str:
        """Return the probe endpoint URL for this provider."""
        pass

    @abc.abstractmethod
    def build_probe_payload(self, model_id: str, max_tokens: int) -> dict[str, Any]:
        """Build provider-specific probe request payload."""
        pass

    @abc.abstractmethod
    def parse_probe_response(
        self, model_id: str, legacy_id: str, status: int, body: Any, latency: float, key_index: str
    ) -> ProbeResult:
        """Parse provider-specific probe response into standard ProbeResult."""
        pass

    @abc.abstractmethod
    def get_litellm_model_name(self, model_id: str) -> str:
        """Convert provider model ID to LiteLLM model name (with provider prefix)."""
        pass

    def load_api_keys(self) -> list[str]:
        """Load API keys from environment. Override if provider has different pattern."""
        import os
        keys: list[str] = []
        primary = os.environ.get(f"{self.env_key_prefix}_API_KEY", "")
        if primary:
            keys.append(primary)
        index = 2
        while True:
            key = os.environ.get(f"{self.env_key_prefix}_API_KEY_{index:02d}", "")
            if not key:
                break
            keys.append(key)
            index += 1
        if not keys:
            raise SystemExit(
                f"{self.env_key_prefix}_API_KEY is required in the environment. "
                f"Set {self.env_key_prefix}_API_KEY (and optionally {self.env_key_prefix}_API_KEY_02, ...)"
            )
        return keys

    def build_api_key_ref(self, keys: list[str]) -> str:
        """Build LiteLLM api_key reference string for multi-key rotation."""
        return ",".join(
            f"os.environ/{self.env_key_prefix}_API_KEY" if i == 0
            else f"os.environ/{self.env_key_prefix}_API_KEY_{i + 1:02d}"
            for i in range(len(keys))
        )
```

- [ ] **Step 4: Implement `ProviderRegistry` in `scripts/providers/registry.py`**

```python
from __future__ import annotations
from pathlib import Path
from typing import Any
from scripts.providers.base import ProviderAdaptor

class ProviderRegistry:
    def __init__(self, providers_dir: Path | None = None):
        self._adaptors: dict[str, ProviderAdaptor] = {}
        self._providers_dir = providers_dir or Path(__file__).parent
        self._discover()

    def _discover(self) -> None:
        """Auto-discover provider adaptors in the providers directory."""
        for file in self._providers_dir.glob("*.py"):
            if file.name.startswith("__") or file.name == "base.py" or file.name == "registry.py":
                continue
            module_name = f"scripts.providers.{file.stem}"
            try:
                module = __import__(module_name, fromlist=["*"])
                for attr_name in dir(module):
                    attr = getattr(module, attr_name)
                    if (
                        isinstance(attr, type)
                        and issubclass(attr, ProviderAdaptor)
                        and attr is not ProviderAdaptor
                    ):
                        instance = attr()
                        self._adaptors[instance.provider_name] = instance
            except Exception:
                pass  # Skip modules that don't have adaptors

    def get(self, provider_name: str) -> ProviderAdaptor | None:
        return self._adaptors.get(provider_name)

    def list_providers(self) -> list[str]:
        return list(self._adaptors.keys())

    def get_all(self) -> dict[str, ProviderAdaptor]:
        return self._adaptors.copy()
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pytest tests/test_providers_base.py -v`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add scripts/providers/__init__.py scripts/providers/base.py scripts/providers/registry.py tests/test_providers_base.py
git commit -m "feat(providers): add base adaptor interface and registry"
```

---

### Task 2: Refactor NVIDIA NIM into NvidiaNimAdaptor

**Files:**
- Create: `nclaude-installer/scripts/providers/nvidia_nim.py`
- Modify: `nclaude-installer/scripts/nim_registry.py` (use new adaptor)

**Interfaces:**
- Consumes: `ProviderAdaptor` from Task 1
- Produces: `NvidiaNimAdaptor` class implementing all abstract methods

- [ ] **Step 1: Write failing tests for NvidiaNimAdaptor**

```python
# tests/test_nvidia_nim_adaptor.py
from scripts.providers.nvidia_nim import NvidiaNimAdaptor
from pathlib import Path

def test_nvidia_nim_adaptor_attributes():
    adaptor = NvidiaNimAdaptor()
    assert adaptor.provider_name == "nvidia_nim"
    assert adaptor.display_name == "NVIDIA NIM"
    assert adaptor.default_base_url == "https://integrate.api.nvidia.com/v1"
    assert adaptor.env_key_prefix == "NVIDIA_NIM"
    assert adaptor.litellm_provider_prefix == "nvidia_nim/"

def test_nvidia_nim_normalize_model_id():
    adaptor = NvidiaNimAdaptor()
    assert adaptor.normalize_model_id("nvidia/google/gemma-3-12b-it") == "google/gemma-3-12b-it"
    assert adaptor.normalize_model_id("nvidia/nvidia/nemotron-3-ultra-550b-a55b") == "nvidia/nemotron-3-ultra-550b-a55b"

def test_nvidia_nim_get_litellm_model_name():
    adaptor = NvidiaNimAdaptor()
    assert adaptor.get_litellm_model_name("google/gemma-3-12b-it") == "nvidia_nim/google/gemma-3-12b-it"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_nvidia_nim_adaptor.py -v`
Expected: FAIL with "No module named 'scripts.providers.nvidia_nim'"

- [ ] **Step 3: Implement `NvidiaNimAdaptor` in `scripts/providers/nvidia_nim.py`**

Extract and adapt the logic from `nim_registry.py`:
- `normalize_model_id` - existing logic
- `load_models` - read from registry JSON
- `get_probe_endpoint` - returns `{base_url}/chat/completions`
- `build_probe_payload` - OpenAI-compatible chat completion payload
- `parse_probe_response` - existing state parsing logic
- `get_litellm_model_name` - prefix with `nvidia_nim/`

- [ ] **Step 4: Update `nim_registry.py` to use `NvidiaNimAdaptor`**

Refactor `probe()`, `build()`, `benchmark()` functions to use the adaptor instance instead of inline logic.

- [ ] **Step 5: Run tests to verify they pass**

Run: `pytest tests/test_nvidia_nim_adaptor.py -v`
Expected: PASS

Also run existing tests: `pytest nclaude-installer/tests/test_registry.py -v`

- [ ] **Step 6: Commit**

```bash
git add scripts/providers/nvidia_nim.py scripts/nim_registry.py tests/test_nvidia_nim_adaptor.py
git commit -m "feat(providers): add NvidiaNimAdaptor and refactor nim_registry.py"
```

---

### Task 3: Add Gemini Provider Adaptor

**Files:**
- Create: `nclaude-installer/scripts/providers/gemini.py`
- Create: `nclaude-installer/config/gemini_models.json` (model registry)

**Interfaces:**
- Consumes: `ProviderAdaptor` from Task 1
- Produces: `GeminiAdaptor` class

- [ ] **Step 1: Write failing tests for GeminiAdaptor**

```python
# tests/test_gemini_adaptor.py
from scripts.providers.gemini import GeminiAdaptor

def test_gemini_adaptor_attributes():
    adaptor = GeminiAdaptor()
    assert adaptor.provider_name == "gemini"
    assert adaptor.display_name == "Google Gemini"
    assert "generativelanguage.googleapis.com" in adaptor.default_base_url
    assert adaptor.env_key_prefix == "GEMINI"
    assert adaptor.litellm_provider_prefix == "gemini/"

def test_gemini_normalize_model_id():
    adaptor = GeminiAdaptor()
    # Gemini model IDs are typically like "gemini-1.5-pro", "gemini-1.5-flash"
    assert adaptor.normalize_model_id("gemini/gemini-1.5-pro") == "gemini-1.5-pro"
    assert adaptor.normalize_model_id("gemini/gemini-1.5-flash") == "gemini-1.5-flash"

def test_gemini_get_litellm_model_name():
    adaptor = GeminiAdaptor()
    assert adaptor.get_litellm_model_name("gemini-1.5-pro") == "gemini/gemini-1.5-pro"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_gemini_adaptor.py -v`
Expected: FAIL

- [ ] **Step 3: Implement `GeminiAdaptor` in `scripts/providers/gemini.py`**

Key implementation details:
- Base URL: `https://generativelanguage.googleapis.com/v1beta/openai/` (OpenAI-compatible endpoint)
- Model ID format: `gemini-1.5-pro`, `gemini-1.5-flash`, `gemini-2.0-flash-exp`, etc.
- Probe endpoint: `{base_url}/chat/completions` (OpenAI-compatible)
- LiteLLM prefix: `gemini/`
- Env key: `GEMINI_API_KEY`

Create sample `gemini_models.json` with current Gemini models.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest tests/test_gemini_adaptor.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add scripts/providers/gemini.py config/gemini_models.json tests/test_gemini_adaptor.py
git commit -m "feat(providers): add Gemini provider adaptor"
```

---

### Task 4: Add OpenRouter Provider Adaptor

**Files:**
- Create: `nclaude-installer/scripts/providers/openrouter.py`
- Create: `nclaude-installer/config/openrouter_models.json`

**Interfaces:**
- Consumes: `ProviderAdaptor` from Task 1
- Produces: `OpenRouterAdaptor` class

- [ ] **Step 1: Write failing tests for OpenRouterAdaptor**

```python
# tests/test_openrouter_adaptor.py
from scripts.providers.openrouter import OpenRouterAdaptor

def test_openrouter_adaptor_attributes():
    adaptor = OpenRouterAdaptor()
    assert adaptor.provider_name == "openrouter"
    assert adaptor.display_name == "OpenRouter"
    assert "openrouter.ai" in adaptor.default_base_url
    assert adaptor.env_key_prefix == "OPENROUTER"
    assert adaptor.litellm_provider_prefix == "openrouter/"

def test_openrouter_normalize_model_id():
    adaptor = OpenRouterAdaptor()
    # OpenRouter uses format like "anthropic/claude-3.5-sonnet", "google/gemini-pro-1.5"
    assert adaptor.normalize_model_id("openrouter/anthropic/claude-3.5-sonnet") == "anthropic/claude-3.5-sonnet"
    assert adaptor.normalize_model_id("openrouter/google/gemini-pro-1.5") == "google/gemini-pro-1.5"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_openrouter_adaptor.py -v`
Expected: FAIL

- [ ] **Step 3: Implement `OpenRouterAdaptor`**

Key details:
- Base URL: `https://openrouter.ai/api/v1`
- Model IDs: publisher/model format (e.g., `anthropic/claude-3.5-sonnet`)
- Probe endpoint: `{base_url}/chat/completions` (OpenAI-compatible)
- LiteLLM prefix: `openrouter/`
- Env key: `OPENROUTER_API_KEY`
- Supports model list via `/models` endpoint

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest tests/test_openrouter_adaptor.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add scripts/providers/openrouter.py config/openrouter_models.json tests/test_openrouter_adaptor.py
git commit -m "feat(providers): add OpenRouter provider adaptor"
```

---

### Task 5: Add Anthropic (agy) Provider Adaptor

**Files:**
- Create: `nclaude-installer/scripts/providers/anthropic.py`
- Create: `nclaude-installer/config/anthropic_models.json`

**Interfaces:**
- Consumes: `ProviderAdaptor` from Task 1
- Produces: `AnthropicAdaptor` class

- [ ] **Step 1: Write failing tests for AnthropicAdaptor**

```python
# tests/test_anthropic_adaptor.py
from scripts.providers.anthropic import AnthropicAdaptor

def test_anthropic_adaptor_attributes():
    adaptor = AnthropicAdaptor()
    assert adaptor.provider_name == "anthropic"
    assert adaptor.display_name == "Anthropic"
    assert "api.anthropic.com" in adaptor.default_base_url
    assert adaptor.env_key_prefix == "ANTHROPIC"
    assert adaptor.litellm_provider_prefix == "anthropic/"

def test_anthropic_normalize_model_id():
    adaptor = AnthropicAdaptor()
    # Anthropic uses model names like "claude-3-5-sonnet-20241022"
    assert adaptor.normalize_model_id("anthropic/claude-3-5-sonnet-20241022") == "claude-3-5-sonnet-20241022"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_anthropic_adaptor.py -v`
Expected: FAIL

- [ ] **Step 3: Implement `AnthropicAdaptor`**

Key details:
- Base URL: `https://api.anthropic.com/v1` (Anthropic Messages API, not OpenAI-compatible)
- **Important:** Anthropic API is NOT OpenAI-compatible. Probe must use `/messages` endpoint with Anthropic format.
- Override `build_probe_payload` and `parse_probe_response` for Anthropic Messages API
- LiteLLM prefix: `anthropic/`
- Env key: `ANTHROPIC_API_KEY`
- Models: `claude-3-5-sonnet-20241022`, `claude-3-5-haiku-20241022`, `claude-3-opus-20240229`

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest tests/test_anthropic_adaptor.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add scripts/providers/anthropic.py config/anthropic_models.json tests/test_anthropic_adaptor.py
git commit -m "feat(providers): add Anthropic provider adaptor"
```

---

### Task 6: Add OpenCode Provider Adaptor

**Files:**
- Create: `nclaude-installer/scripts/providers/opencode.py`
- Create: `nclaude-installer/config/opencode_models.json`

**Interfaces:**
- Consumes: `ProviderAdaptor` from Task 1
- Produces: `OpenCodeAdaptor` class

- [ ] **Step 1: Write failing tests for OpenCodeAdaptor**

```python
# tests/test_opencode_adaptor.py
from scripts.providers.opencode import OpenCodeAdaptor

def test_opencode_adaptor_attributes():
    adaptor = OpenCodeAdaptor()
    assert adaptor.provider_name == "opencode"
    assert adaptor.display_name == "OpenCode"
    assert adaptor.env_key_prefix == "OPENCODE"
    assert adaptor.litellm_provider_prefix == "opencode/"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_opencode_adaptor.py -v`
Expected: FAIL

- [ ] **Step 3: Implement `OpenCodeAdaptor`**

Key details:
- OpenCode is a coding agent platform. Need to research their API.
- If OpenCode provides an OpenAI-compatible endpoint, use standard probe.
- Otherwise, implement custom probe logic.
- LiteLLM may not have native OpenCode support - may need custom handling.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest tests/test_opencode_adaptor.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add scripts/providers/opencode.py config/opencode_models.json tests/test_opencode_adaptor.py
git commit -m "feat(providers): add OpenCode provider adaptor"
```

---

### Task 7: Add Codex Provider Adaptor

**Files:**
- Create: `nclaude-installer/scripts/providers/codex.py`
- Create: `nclaude-installer/config/codex_models.json`

**Interfaces:**
- Consumes: `ProviderAdaptor` from Task 1
- Produces: `CodexAdaptor` class

- [ ] **Step 1: Write failing tests for CodexAdaptor**

```python
# tests/test_codex_adaptor.py
from scripts.providers.codex import CodexAdaptor

def test_codex_adaptor_attributes():
    adaptor = CodexAdaptor()
    assert adaptor.provider_name == "codex"
    assert adaptor.display_name == "OpenAI Codex"
    assert adaptor.env_key_prefix == "CODEX"
    assert adaptor.litellm_provider_prefix == "openai/"  # Codex uses OpenAI API
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_codex_adaptor.py -v`
Expected: FAIL

- [ ] **Step 3: Implement `CodexAdaptor`**

Key details:
- Codex is OpenAI's coding agent. Uses OpenAI API.
- Base URL: `https://api.openai.com/v1` (or Codex-specific endpoint)
- Model IDs: `codex-1`, `codex-mini`, etc. (OpenAI model names)
- Probe: OpenAI-compatible `/chat/completions`
- LiteLLM prefix: `openai/` (since it's OpenAI API)
- Env key: `OPENAI_API_KEY` or `CODEX_API_KEY`

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest tests/test_codex_adaptor.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add scripts/providers/codex.py config/codex_models.json tests/test_codex_adaptor.py
git commit -m "feat(providers): add Codex provider adaptor"
```

---

### Task 8: Add KiloCode Provider Adaptor

**Files:**
- Create: `nclaude-installer/scripts/providers/kilocode.py`
- Create: `nclaude-installer/config/kilocode_models.json`

**Interfaces:**
- Consumes: `ProviderAdaptor` from Task 1
- Produces: `KiloCodeAdaptor` class

- [ ] **Step 1: Write failing tests for KiloCodeAdaptor**

```python
# tests/test_kilocode_adaptor.py
from scripts.providers.kilocode import KiloCodeAdaptor

def test_kilocode_adaptor_attributes():
    adaptor = KiloCodeAdaptor()
    assert adaptor.provider_name == "kilocode"
    assert adaptor.display_name == "KiloCode"
    assert adaptor.env_key_prefix == "KILOCODE"
    assert adaptor.litellm_provider_prefix == "kilocode/"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest tests/test_kilocode_adaptor.py -v`
Expected: FAIL

- [ ] **Step 3: Implement `KiloCodeAdaptor`**

Key details:
- Research KiloCode API endpoints and auth
- Implement accordingly

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest tests/test_kilocode_adaptor.py -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add scripts/providers/kilocode.py config/kilocode_models.json tests/test_kilocode_adaptor.py
git commit -m "feat(providers): add KiloCode provider adaptor"
```

---

### Task 9: Add Multi-Provider CLI and Dashboard Integration

**Files:**
- Modify: `nclaude-installer/scripts/nim_registry.py` (add provider selection)
- Create: `nclaude-installer/scripts/probe_all.py` (new unified probe script)
- Modify: `nclaude-installer/dashboard/main.py` (support multiple provider registries)

**Interfaces:**
- Consumes: All provider adaptors from Tasks 2-8
- Produces: Unified probe command, updated dashboard API

- [ ] **Step 1: Write failing tests for unified probe**

```python
# tests/test_probe_all.py
from scripts.probe_all import main

def test_probe_all_lists_providers():
    # Test that probe_all --list-providers shows all registered providers
    pass
```

- [ ] **Step 2: Implement `probe_all.py`**

New script that:
- Accepts `--provider` argument (default: all)
- Uses `ProviderRegistry` to get adaptors
- Runs probe for each provider
- Outputs combined or per-provider results

- [ ] **Step 3: Update `nim_registry.py` CLI to use `NvidiaNimAdaptor`**

Keep backward compatibility - existing CLI still works.

- [ ] **Step 4: Update dashboard to load multiple provider registries**

Modify `load_probe_result()` to load all provider probe results.
Update `/api/models` to return models from all providers with provider prefix.

- [ ] **Step 5: Run tests and verify integration**

Run all tests, verify dashboard works with multiple providers.

- [ ] **Step 6: Commit**

```bash
git add scripts/probe_all.py scripts/nim_registry.py dashboard/main.py tests/test_probe_all.py
git commit -m "feat(providers): add multi-provider probe and dashboard integration"
```

---

### Task 10: Update Model Update Script for Multi-Provider

**Files:**
- Modify: `nclaude-installer/scripts/update_models.py` (support multiple providers)

**Interfaces:**
- Consumes: Provider registry from Task 1
- Produces: Updated script that can update models for any provider

- [ ] **Step 1: Modify `update_models.py` to accept `--provider` argument**

Add provider selection, use appropriate adaptor to fetch/update models.

- [ ] **Step 2: Test with each provider**

Run update for each provider to verify it works.

- [ ] **Step 3: Commit**

```bash
git add scripts/update_models.py
git commit -m "feat(providers): update update_models.py for multi-provider support"
```

---

### Task 11: Documentation and Verification

**Files:**
- Create: `docs/providers.md` (provider adaptor documentation)
- Modify: `README.md` (update with multi-provider info)

- [ ] **Step 1: Write provider documentation**

Document how to:
- Add a new provider adaptor
- Configure API keys for each provider
- Run probes for specific providers
- Understand LiteLLM config generation per provider

- [ ] **Step 2: Verify full integration**

Run full test suite, verify dashboard, probe, config generation all work.

- [ ] **Step 3: Commit**

```bash
git add docs/providers.md README.md
git commit -m "docs: add multi-provider adaptor documentation"
```

---

## Summary

This plan creates a complete provider adaptor system with:
1. **Base framework** (Tasks 1-2): Abstract interface + NVIDIA NIM refactored
2. **Six provider adaptors** (Tasks 3-8): Gemini, OpenRouter, Anthropic, OpenCode, Codex, KiloCode
3. **Integration** (Tasks 9-10): Unified CLI, dashboard, model update script
4. **Documentation** (Task 11): Usage docs

Each task is independently testable and builds on the previous ones through well-defined interfaces.