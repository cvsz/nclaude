#!/usr/bin/env python3
"""Base provider adaptor interface for nclaude multi-provider support."""
from __future__ import annotations

import abc
from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass
class ModelInfo:
    """Information about a model in the provider's registry."""
    rank: int
    legacy_id: str
    model_id: str  # Normalized ID for API calls
    metadata: dict[str, Any] | None = None


@dataclass
class ProbeResult:
    """Result of probing a model for availability."""
    model_id: str
    legacy_id: str
    state: str  # ACTIVE, UNAVAILABLE, AUTH_ERROR, etc.
    status_code: int | None
    latency_seconds: float | None
    reason: str | None
    key_index: str | None = None
    rank: int = 0


class ProviderAdaptor(abc.ABC):
    """Abstract base class for provider adaptors.

    Each provider (NVIDIA NIM, Gemini, OpenRouter, etc.) implements this interface
    to handle provider-specific logic for model registry, probing, and config generation.
    """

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

    def _get_normalization_doc(self) -> str:
        """Get normalization documentation for the provider."""
        return f"Remove exactly one leading legacy '{self.provider_name}/' prefix before passing the ID to {self.display_name} API."