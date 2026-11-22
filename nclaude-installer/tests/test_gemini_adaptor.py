#!/usr/bin/env python3
"""Tests for GeminiAdaptor."""
import tempfile
import json
from pathlib import Path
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
    assert adaptor.normalize_model_id("gemini/gemini-2.0-flash-exp") == "gemini-2.0-flash-exp"


def test_gemini_get_litellm_model_name():
    adaptor = GeminiAdaptor()
    assert adaptor.get_litellm_model_name("gemini-1.5-pro") == "gemini/gemini-1.5-pro"
    assert adaptor.get_litellm_model_name("gemini-1.5-flash") == "gemini/gemini-1.5-flash"


def test_gemini_load_models():
    adaptor = GeminiAdaptor()
    with tempfile.TemporaryDirectory() as tmp:
        registry_path = Path(tmp) / "models.json"
        registry_path.write_text(json.dumps({
            "schema_version": 1,
            "provider": "Google Gemini",
            "normalization": "Remove exactly one leading legacy 'gemini/' prefix before passing the ID to Gemini API.",
            "models": [
                {"rank": 1, "legacy_id": "gemini/gemini-1.5-pro"},
                {"rank": 2, "legacy_id": "gemini/gemini-1.5-flash"},
            ]
        }))
        models = adaptor.load_models(registry_path)
        assert len(models) == 2
        assert models[0].rank == 1
        assert models[0].legacy_id == "gemini/gemini-1.5-pro"
        assert models[0].model_id == "gemini-1.5-pro"
        assert models[1].rank == 2
        assert models[1].legacy_id == "gemini/gemini-1.5-flash"
        assert models[1].model_id == "gemini-1.5-flash"


def test_gemini_get_probe_endpoint():
    adaptor = GeminiAdaptor()
    assert adaptor.get_probe_endpoint("https://generativelanguage.googleapis.com/v1beta/openai/") == "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"


def test_gemini_build_probe_payload():
    adaptor = GeminiAdaptor()
    payload = adaptor.build_probe_payload("gemini-1.5-pro", 512)
    assert payload["model"] == "gemini-1.5-pro"
    assert payload["max_tokens"] == 512
    assert payload["stream"] is False
    assert len(payload["messages"]) == 1
    assert payload["messages"][0]["role"] == "user"


def test_gemini_parse_probe_response():
    adaptor = GeminiAdaptor()
    # Test ACTIVE response (OpenAI-compatible)
    result = adaptor.parse_probe_response(
        model_id="gemini-1.5-pro",
        legacy_id="gemini/gemini-1.5-pro",
        status=200,
        body={"choices": [{"message": {"content": "OK"}}]},
        latency=0.5,
        key_index="0"
    )
    assert result.model_id == "gemini-1.5-pro"
    assert result.legacy_id == "gemini/gemini-1.5-pro"
    assert result.state == "ACTIVE"
    assert result.status_code == 200
    assert result.latency_seconds == 0.5
    assert result.key_index == "0"