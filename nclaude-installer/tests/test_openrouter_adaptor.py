#!/usr/bin/env python3
"""Tests for OpenRouterAdaptor."""
import tempfile
import json
from pathlib import Path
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
    assert adaptor.normalize_model_id("openrouter/meta-llama/llama-3.1-405b") == "meta-llama/llama-3.1-405b"


def test_openrouter_get_litellm_model_name():
    adaptor = OpenRouterAdaptor()
    assert adaptor.get_litellm_model_name("anthropic/claude-3.5-sonnet") == "openrouter/anthropic/claude-3.5-sonnet"
    assert adaptor.get_litellm_model_name("google/gemini-pro-1.5") == "openrouter/google/gemini-pro-1.5"


def test_openrouter_load_models():
    adaptor = OpenRouterAdaptor()
    with tempfile.TemporaryDirectory() as tmp:
        registry_path = Path(tmp) / "models.json"
        registry_path.write_text(json.dumps({
            "schema_version": 1,
            "provider": "OpenRouter",
            "normalization": "Remove exactly one leading legacy 'openrouter/' prefix before passing the ID to OpenRouter API.",
            "models": [
                {"rank": 1, "legacy_id": "openrouter/anthropic/claude-3.5-sonnet"},
                {"rank": 2, "legacy_id": "openrouter/google/gemini-pro-1.5"},
            ]
        }))
        models = adaptor.load_models(registry_path)
        assert len(models) == 2
        assert models[0].rank == 1
        assert models[0].legacy_id == "openrouter/anthropic/claude-3.5-sonnet"
        assert models[0].model_id == "anthropic/claude-3.5-sonnet"
        assert models[1].rank == 2
        assert models[1].legacy_id == "openrouter/google/gemini-pro-1.5"
        assert models[1].model_id == "google/gemini-pro-1.5"


def test_openrouter_get_probe_endpoint():
    adaptor = OpenRouterAdaptor()
    assert adaptor.get_probe_endpoint("https://openrouter.ai/api/v1") == "https://openrouter.ai/api/v1/chat/completions"


def test_openrouter_build_probe_payload():
    adaptor = OpenRouterAdaptor()
    payload = adaptor.build_probe_payload("anthropic/claude-3.5-sonnet", 512)
    assert payload["model"] == "anthropic/claude-3.5-sonnet"
    assert payload["max_tokens"] == 512
    assert payload["stream"] is False
    assert len(payload["messages"]) == 1
    assert payload["messages"][0]["role"] == "user"


def test_openrouter_parse_probe_response():
    adaptor = OpenRouterAdaptor()
    # Test ACTIVE response (OpenAI-compatible)
    result = adaptor.parse_probe_response(
        model_id="anthropic/claude-3.5-sonnet",
        legacy_id="openrouter/anthropic/claude-3.5-sonnet",
        status=200,
        body={"choices": [{"message": {"content": "OK"}}]},
        latency=0.5,
        key_index="0"
    )
    assert result.model_id == "anthropic/claude-3.5-sonnet"
    assert result.legacy_id == "openrouter/anthropic/claude-3.5-sonnet"
    assert result.state == "ACTIVE"
    assert result.status_code == 200
    assert result.latency_seconds == 0.5
    assert result.key_index == "0"