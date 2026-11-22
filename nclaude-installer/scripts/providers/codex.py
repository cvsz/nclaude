#!/usr/bin/env python3
"""OpenAI Codex provider adaptor for nclaude.

Note: Codex is OpenAI's coding agent and uses the OpenAI API.
This adaptor uses the OpenAI-compatible interface.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any
from scripts.providers.base import ProviderAdaptor, ModelInfo, ProbeResult


class CodexAdaptor(ProviderAdaptor):
    """OpenAI Codex provider adaptor."""

    provider_name = "codex"
    display_name = "OpenAI Codex"
    default_base_url = "https://api.openai.com/v1"
    env_key_prefix = "CODEX"
    litellm_provider_prefix = "openai/"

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
        """Remove one legacy provider-like prefix; preserve the model name."""
        value = legacy_id.strip()
        value = value.removeprefix("codex/")
        if not value or any(c.isspace() for c in value):
            raise ValueError(f"Invalid Codex model ID: {legacy_id!r}")
        # OpenAI/Codex model IDs can contain hyphens, dots, numbers
        if not all(ch.isalnum() or ch in ".-" for ch in value):
            raise ValueError(f"Invalid Codex model ID: {legacy_id!r}")
        return value

    def get_probe_endpoint(self, base_url: str) -> str:
        """Return the probe endpoint URL for this provider (OpenAI-compatible)."""
        return base_url.rstrip("/") + "/chat/completions"

    def build_probe_payload(self, model_id: str, max_tokens: int) -> dict[str, Any]:
        """Build provider-specific probe request payload (OpenAI-compatible)."""
        return {
            "model": model_id,
            "messages": [{
                "role": "user",
                "content": "Reply with exactly CODEX_OK. Do not include analysis or explanation."
            }],
            "max_tokens": max_tokens,
            "stream": False,
        }

    def parse_probe_response(
        self, model_id: str, legacy_id: str, status: int, body: Any, latency: float, key_index: str
    ) -> ProbeResult:
        """Parse provider-specific probe response into standard ProbeResult."""
        state = "UNAVAILABLE"
        reason = ""

        if status == 200 and isinstance(body, dict):
            choices = body.get("choices")
            choice = choices[0] if isinstance(choices, list) and choices else {}
            message = choice.get("message", {}) if isinstance(choice, dict) else {}
            content = message.get("content") if isinstance(message, dict) else None
            if isinstance(content, str) and content.strip():
                state = "ACTIVE"
                reason = "Chat completion returned non-empty assistant content."
            else:
                state = "INCONCLUSIVE"
                reason = "HTTP 200 but no assistant text was returned."
        elif status == 401:
            state, reason = "AUTH_ERROR", self._error_detail(body)
        elif status == 403:
            state, reason = "FORBIDDEN", self._error_detail(body)
        elif status == 429:
            state, reason = "RATE_LIMITED", self._error_detail(body)
        elif status == 404:
            state, reason = "NOT_FOUND", self._error_detail(body)
        elif status == 0:
            state, reason = "NETWORK_ERROR", self._error_detail(body)
        else:
            state, reason = "UNAVAILABLE", self._error_detail(body)

        return ProbeResult(
            model_id=model_id,
            legacy_id=legacy_id,
            state=state,
            status_code=status,
            latency_seconds=round(latency, 4),
            reason=reason,
            key_index=key_index,
            rank=0,
        )

    def _error_detail(self, body: Any) -> str:
        """Extract error detail from response body."""
        if isinstance(body, dict):
            detail = body.get("detail") or body.get("message") or body.get("error") or body
            if isinstance(detail, dict):
                detail = detail.get("message") or detail.get("detail") or detail
            return str(detail).replace("\n", " ")[:300]
        return str(body).replace("\n", " ")[:300]

    def get_litellm_model_name(self, model_id: str) -> str:
        """Convert provider model ID to LiteLLM model name (with provider prefix).

        Since Codex uses OpenAI API, the LiteLLM prefix is 'openai/'.
        """
        return f"{self.litellm_provider_prefix}{model_id}"