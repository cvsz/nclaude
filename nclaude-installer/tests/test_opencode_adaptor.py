#!/usr/bin/env python3
"""Tests for OpenCodeAdaptor."""
import tempfile
import json
from pathlib import Path
from scripts.providers.opencode import OpenCodeAdaptor


def test_opencode_adaptor_attributes():
    adaptor = OpenCodeAdaptor()
    assert adaptor.provider_name == "opencode"
    assert adaptor.display_name == "OpenCode"
    assert adaptor.env_key_prefix == "OPENCODE"
    assert adaptor.litellm_provider_prefix == "opencode/"


def test_opencode_normalize_model_id():
    adaptor = OpenCodeAdaptor()
    # OpenCode model IDs - assuming format like "opencode/model-name"
    assert adaptor.normalize_model_id("opencode/opencode-coder") == "opencode-coder"
    assert adaptor.normalize_model_id("opencode/general-purpose") == "general-purpose"


def test_opencode_get_litellm_model_name():
    adaptor = OpenCodeAdaptor()
    assert adaptor.get_litellm_model_name("opencode-coder") == "opencode/opencode-coder"
    assert adaptor.get_litellm_model_name("general-purpose") == "opencode/general-purpose"


def test_opencode_load_models():
    adaptor = OpenCodeAdaptor()
    with tempfile.TemporaryDirectory() as tmp:
        registry_path = Path(tmp) / "models.json"
        registry_path.write_text(json.dumps({
            "schema_version": 1,
            "provider": "OpenCode",
            "normalization": "Remove exactly one leading legacy 'opencode/' prefix.",
            "models": [
                {"rank": 1, "legacy_id": "opencode/opencode-coder"},
                {"rank": 2, "legacy_id": "opencode/general-purpose"},
            ]
        }))
        models = adaptor.load_models(registry_path)
        assert len(models) == 2
        assert models[0].rank == 1
        assert models[0].legacy_id == "opencode/opencode-coder"
        assert models[0].model_id == "opencode-coder"
        assert models[1].rank == 2
        assert models[1].legacy_id == "opencode/general-purpose"
        assert models[1].model_id == "general-purpose"


def test_opencode_get_probe_endpoint():
    adaptor = OpenCodeAdaptor()
    # Placeholder - OpenCode API endpoint would go here
    assert adaptor.get_probe_endpoint("https://api.opencode.ai/v1") == "https://api.opencode.ai/v1/chat/completions"


def test_opencode_build_probe_payload():
    adaptor = OpenCodeAdaptor()
    payload = adaptor.build_probe_payload("opencode-coder", 512)
    assert payload["model"] == "opencode-coder"
    assert payload["max_tokens"] == 512
    assert payload["stream"] is False
    assert len(payload["messages"]) == 1
    assert payload["messages"][0]["role"] == "user"


def test_opencode_parse_probe_response():
    adaptor = OpenCodeAdaptor()
    # Test ACTIVE response (OpenAI-compatible assumed)
    result = adaptor.parse_probe_response(
        model_id="opencode-coder",
        legacy_id="opencode/opencode-coder",
        status=200,
        body={"choices": [{"message": {"content": "OPENCODE_OK"}}]},
        latency=0.5,
        key_index="0"
    )
    assert result.model_id == "opencode-coder"
    assert result.legacy_id == "opencode/opencode-coder"
    assert result.state == "ACTIVE"
    assert result.status_code == 200
    assert result.latency_seconds == 0.5
    assert result.key_index == "0"