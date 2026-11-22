#!/usr/bin/env python3
"""Tests for AnthropicAdaptor."""
import tempfile
import json
from pathlib import Path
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
    assert adaptor.normalize_model_id("anthropic/claude-3-5-haiku-20241022") == "claude-3-5-haiku-20241022"
    assert adaptor.normalize_model_id("anthropic/claude-3-opus-20240229") == "claude-3-opus-20240229"


def test_anthropic_get_litellm_model_name():
    adaptor = AnthropicAdaptor()
    assert adaptor.get_litellm_model_name("claude-3-5-sonnet-20241022") == "anthropic/claude-3-5-sonnet-20241022"
    assert adaptor.get_litellm_model_name("claude-3-5-haiku-20241022") == "anthropic/claude-3-5-haiku-20241022"


def test_anthropic_load_models():
    adaptor = AnthropicAdaptor()
    with tempfile.TemporaryDirectory() as tmp:
        registry_path = Path(tmp) / "models.json"
        registry_path.write_text(json.dumps({
            "schema_version": 1,
            "provider": "Anthropic",
            "normalization": "Remove exactly one leading legacy 'anthropic/' prefix before passing the ID to Anthropic API.",
            "models": [
                {"rank": 1, "legacy_id": "anthropic/claude-3-5-sonnet-20241022"},
                {"rank": 2, "legacy_id": "anthropic/claude-3-5-haiku-20241022"},
            ]
        }))
        models = adaptor.load_models(registry_path)
        assert len(models) == 2
        assert models[0].rank == 1
        assert models[0].legacy_id == "anthropic/claude-3-5-sonnet-20241022"
        assert models[0].model_id == "claude-3-5-sonnet-20241022"
        assert models[1].rank == 2
        assert models[1].legacy_id == "anthropic/claude-3-5-haiku-20241022"
        assert models[1].model_id == "claude-3-5-haiku-20241022"


def test_anthropic_get_probe_endpoint():
    adaptor = AnthropicAdaptor()
    # Anthropic uses /messages endpoint, not /chat/completions
    assert adaptor.get_probe_endpoint("https://api.anthropic.com/v1") == "https://api.anthropic.com/v1/messages"


def test_anthropic_build_probe_payload():
    adaptor = AnthropicAdaptor()
    payload = adaptor.build_probe_payload("claude-3-5-sonnet-20241022", 512)
    # Anthropic Messages API format
    assert payload["model"] == "claude-3-5-sonnet-20241022"
    assert payload["max_tokens"] == 512
    assert len(payload["messages"]) == 1
    assert payload["messages"][0]["role"] == "user"
    assert "Reply with exactly ANTHROPIC_OK" in payload["messages"][0]["content"]


def test_anthropic_parse_probe_response():
    adaptor = AnthropicAdaptor()
    # Test ACTIVE response (Anthropic Messages API format)
    result = adaptor.parse_probe_response(
        model_id="claude-3-5-sonnet-20241022",
        legacy_id="anthropic/claude-3-5-sonnet-20241022",
        status=200,
        body={"content": [{"type": "text", "text": "ANTHROPIC_OK"}]},
        latency=0.5,
        key_index="0"
    )
    assert result.model_id == "claude-3-5-sonnet-20241022"
    assert result.legacy_id == "anthropic/claude-3-5-sonnet-20241022"
    assert result.state == "ACTIVE"
    assert result.status_code == 200
    assert result.latency_seconds == 0.5
    assert result.key_index == "0"