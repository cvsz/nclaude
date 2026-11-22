#!/usr/bin/env python3
"""Tests for KiloCodeAdaptor."""
import tempfile
import json
from pathlib import Path
from scripts.providers.kilocode import KiloCodeAdaptor


def test_kilocode_adaptor_attributes():
    adaptor = KiloCodeAdaptor()
    assert adaptor.provider_name == "kilocode"
    assert adaptor.display_name == "KiloCode"
    assert adaptor.env_key_prefix == "KILOCODE"
    assert adaptor.litellm_provider_prefix == "kilocode/"


def test_kilocode_normalize_model_id():
    adaptor = KiloCodeAdaptor()
    # KiloCode model IDs - assuming format like "kilocode/model-name"
    assert adaptor.normalize_model_id("kilocode/kilocode-coder") == "kilocode-coder"
    assert adaptor.normalize_model_id("kilocode/general-purpose") == "general-purpose"


def test_kilocode_get_litellm_model_name():
    adaptor = KiloCodeAdaptor()
    assert adaptor.get_litellm_model_name("kilocode-coder") == "kilocode/kilocode-coder"
    assert adaptor.get_litellm_model_name("general-purpose") == "kilocode/general-purpose"


def test_kilocode_load_models():
    adaptor = KiloCodeAdaptor()
    with tempfile.TemporaryDirectory() as tmp:
        registry_path = Path(tmp) / "models.json"
        registry_path.write_text(json.dumps({
            "schema_version": 1,
            "provider": "KiloCode",
            "normalization": "Remove exactly one leading legacy 'kilocode/' prefix.",
            "models": [
                {"rank": 1, "legacy_id": "kilocode/kilocode-coder"},
                {"rank": 2, "legacy_id": "kilocode/general-purpose"},
            ]
        }))
        models = adaptor.load_models(registry_path)
        assert len(models) == 2
        assert models[0].rank == 1
        assert models[0].legacy_id == "kilocode/kilocode-coder"
        assert models[0].model_id == "kilocode-coder"
        assert models[1].rank == 2
        assert models[1].legacy_id == "kilocode/general-purpose"
        assert models[1].model_id == "general-purpose"


def test_kilocode_get_probe_endpoint():
    adaptor = KiloCodeAdaptor()
    # Placeholder - KiloCode API endpoint would go here
    assert adaptor.get_probe_endpoint("https://api.kilocode.ai/v1") == "https://api.kilocode.ai/v1/chat/completions"


def test_kilocode_build_probe_payload():
    adaptor = KiloCodeAdaptor()
    payload = adaptor.build_probe_payload("kilocode-coder", 512)
    assert payload["model"] == "kilocode-coder"
    assert payload["max_tokens"] == 512
    assert payload["stream"] is False
    assert len(payload["messages"]) == 1
    assert payload["messages"][0]["role"] == "user"


def test_kilocode_parse_probe_response():
    adaptor = KiloCodeAdaptor()
    # Test ACTIVE response (OpenAI-compatible assumed)
    result = adaptor.parse_probe_response(
        model_id="kilocode-coder",
        legacy_id="kilocode/kilocode-coder",
        status=200,
        body={"choices": [{"message": {"content": "KILOCODE_OK"}}]},
        latency=0.5,
        key_index="0"
    )
    assert result.model_id == "kilocode-coder"
    assert result.legacy_id == "kilocode/kilocode-coder"
    assert result.state == "ACTIVE"
    assert result.status_code == 200
    assert result.latency_seconds == 0.5
    assert result.key_index == "0"