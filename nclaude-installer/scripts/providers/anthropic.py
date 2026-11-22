#!/usr/bin/env python3
"""Anthropic provider adaptor for nclaude."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any
from scripts.providers.base import ProviderAdaptor, ModelInfo, ProbeResult


class AnthropicAdaptor(ProviderAdaptor):
    """Anthropic provider adaptor.

    Note: Anthropic API is NOT OpenAI-compatible. It uses the Messages API
    with a different request/response format.
    """

    provider_name = "anthropic"
    display_name = "Anthropic"
    default_base_url = "https://api.anthropic.com/v1"
    env_key_prefix = "ANTHROPIC"
    litellm_provider_prefix = "anthropic/"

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
        value = value.removeprefix("anthropic/")
        if not value or any(c.isspace() for c in value):
            raise ValueError(f"Invalid Anthropic model ID: {legacy_id!r}")
        # Anthropic model IDs contain hyphens, numbers
        if not all(ch.isalnum() or ch in "-." for ch in value):
            raise ValueError(f"Invalid Anthropic model ID: {legacy_id!r}")
        return value

    def get_probe_endpoint(self, base_url: str) -> str:
        """Return the probe endpoint URL for this provider (Anthropic Messages API)."""
        return base_url.rstrip("/") + "/messages"

    def build_probe_payload(self, model_id: str, max_tokens: int) -> dict[str, Any]:
        """Build provider-specific probe request payload (Anthropic Messages API format)."""
        return {
            "model": model_id,
            "max_tokens": max_tokens,
            "messages": [{
                "role": "user",
                "content": "Reply with exactly ANTHROPIC_OK. Do not include analysis or explanation."
            }],
        }

    def parse_probe_response(
        self, model_id: str, legacy_id: str, status: int, body: Any, latency: float, key_index: str
    ) -> ProbeResult:
        """Parse provider-specific probe response into standard ProbeResult."""
        state = "UNAVAILABLE"
        reason = ""

        if status == 200 and isinstance(body, dict):
            # Anthropic Messages API returns {"content": [{"type": "text", "text": "..."}]}
            content_list = body.get("content")
            if isinstance(content_list, list) and content_list:
                first_content = content_list[0]
                if isinstance(first_content, dict) and first_content.get("type") == "text":
                    text = first_content.get("text", "")
                    if isinstance(text, str) and text.strip():
                        state = "ACTIVE"
                        reason = "Messages API returned non-empty assistant content."
                    else:
                        state = "INCONCLUSIVE"
                        reason = "HTTP 200 but no assistant text was returned."
                else:
                    state = "INCONCLUSIVE"
                    reason = "Unexpected content format in response."
            else:
                state = "INCONCLUSIVE"
                reason = "HTTP 200 but no content array in response."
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
            # Anthropic error format: {"type": "error", "error": {"type": "...", "message": "..."}}
            error = body.get("error")
            if isinstance(error, dict):
                return str(error.get("message", error)).replace("\n", " ")[:300]
            detail = body.get("detail") or body.get("message") or body.get("error") or body
            if isinstance(detail, dict):
                detail = detail.get("message") or detail.get("detail") or detail
            return str(detail).replace("\n", " ")[:300]
        return str(body).replace("\n", " ")[:300]

    def get_litellm_model_name(self, model_id: str) -> str:
        """Convert provider model ID to LiteLLM model name (with provider prefix)."""
        return f"{self.litellm_provider_prefix}{model_id}"