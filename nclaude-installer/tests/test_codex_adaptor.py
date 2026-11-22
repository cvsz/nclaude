#!/usr/bin/env python3
"""Tests for CodexAdaptor."""
import tempfile
import json
from pathlib import Path
from scripts.providers.codex import CodexAdaptor


def test_codex_adaptor_attributes():
    adaptor = CodexAdaptor()
    assert adaptor.provider_name == "codex"
    assert adaptor.display_name == "OpenAI Codex"
    assert "api.openai.com" in adaptor.default_base_url
    assert adaptor.env_key_prefix == "CODEX"
    assert adaptor.litellm_provider_prefix == "openai/"


def test_codex_normalize_model_id():
    adaptor = CodexAdaptor()
    # Codex uses OpenAI model names
    assert adaptor.normalize_model_id("codex/codex-1") == "codex-1"
    assert adaptor.normalize_model_id("codex/codex-mini") == "codex-mini"
    assert adaptor.normalize_model_id("codex/gpt-4o") == "gpt-4o"


def test_codex_get_litellm_model_name():
    adaptor = CodexAdaptor()
    # Codex uses OpenAI API, so LiteLLM prefix is openai/
    assert adaptor.get_litellm_model_name("codex-1") == "openai/codex-1"
    assert adaptor.get_litellm_model_name("codex-mini") == "openai/codex-mini"


def test_codex_load_models():
    adaptor = CodexAdaptor()
    with tempfile.TemporaryDirectory() as tmp:
        registry_path = Path(tmp) / "models.json"
        registry_path.write_text(json.dumps({
            "schema_version": 1,
            "provider": "OpenAI Codex",
            "normalization": "Remove exactly one leading legacy 'codex/' prefix.",
            "models": [
                {"rank": 1, "legacy_id": "codex/codex-1"},
                {"rank": 2, "legacy_id": "codex/codex-mini"},
            ]
        }))
        models = adaptor.load_models(registry_path)
        assert len(models) == 2
        assert models[0].rank == 1
        assert models[0].legacy_id == "codex/codex-1"
        assert models[0].model_id == "codex-1"
        assert models[1].rank == 2
        assert models[1].legacy_id == "codex/codex-mini"
        assert models[1].model_id == "codex-mini"


def test_codex_get_probe_endpoint():
    adaptor = CodexAdaptor()
    assert adaptor.get_probe_endpoint("https://api.openai.com/v1") == "https://api.openai.com/v1/chat/completions"


def test_codex_build_probe_payload():
    adaptor = CodexAdaptor()
    payload = adaptor.build_probe_payload("codex-1", 512)
    assert payload["model"] == "codex-1"
    assert payload["max_tokens"] == 512
    assert payload["stream"] is False
    assert len(payload["messages"]) == 1
    assert payload["messages"][0]["role"] == "user"


def test_codex_parse_probe_response():
    adaptor = CodexAdaptor()
    # Test ACTIVE response (OpenAI-compatible)
    result = adaptor.parse_probe_response(
        model_id="codex-1",
        legacy_id="codex/codex-1",
        status=200,
        body={"choices": [{"message": {"content": "CODEX_OK"}}]},
        latency=0.5,
        key_index="0"
    )
    assert result.model_id == "codex-1"
    assert result.legacy_id == "codex/codex-1"
    assert result.state == "ACTIVE"
    assert result.status_code == 200
    assert result.latency_seconds == 0.5
    assert result.key_index == "0"