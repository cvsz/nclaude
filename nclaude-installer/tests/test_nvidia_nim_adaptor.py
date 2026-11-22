#!/usr/bin/env python3
"""Tests for NvidiaNimAdaptor."""
import tempfile
import json
from pathlib import Path
from scripts.providers.nvidia_nim import NvidiaNimAdaptor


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
    assert adaptor.normalize_model_id("nvidia/meta/llama-3.2-11b-vision-instruct") == "meta/llama-3.2-11b-vision-instruct"


def test_nvidia_nim_get_litellm_model_name():
    adaptor = NvidiaNimAdaptor()
    assert adaptor.get_litellm_model_name("google/gemma-3-12b-it") == "nvidia_nim/google/gemma-3-12b-it"
    assert adaptor.get_litellm_model_name("nvidia/nemotron-3-ultra-550b-a55b") == "nvidia_nim/nvidia/nemotron-3-ultra-550b-a55b"


def test_nvidia_nim_load_models():
    adaptor = NvidiaNimAdaptor()
    with tempfile.TemporaryDirectory() as tmp:
        registry_path = Path(tmp) / "models.json"
        registry_path.write_text(json.dumps({
            "schema_version": 1,
            "provider": "NVIDIA NIM",
            "normalization": "Remove exactly one leading legacy 'nvidia/' prefix before passing the ID to NVIDIA's API.",
            "models": [
                {"rank": 1, "legacy_id": "nvidia/google/gemma-3-12b-it"},
                {"rank": 2, "legacy_id": "nvidia/nvidia/nemotron-3-ultra-550b-a55b"},
            ]
        }))
        models = adaptor.load_models(registry_path)
        assert len(models) == 2
        assert models[0].rank == 1
        assert models[0].legacy_id == "nvidia/google/gemma-3-12b-it"
        assert models[0].model_id == "google/gemma-3-12b-it"
        assert models[1].rank == 2
        assert models[1].legacy_id == "nvidia/nvidia/nemotron-3-ultra-550b-a55b"
        assert models[1].model_id == "nvidia/nemotron-3-ultra-550b-a55b"


def test_nvidia_nim_get_probe_endpoint():
    adaptor = NvidiaNimAdaptor()
    assert adaptor.get_probe_endpoint("https://integrate.api.nvidia.com/v1") == "https://integrate.api.nvidia.com/v1/chat/completions"
    assert adaptor.get_probe_endpoint("https://custom.api.com/v1") == "https://custom.api.com/v1/chat/completions"


def test_nvidia_nim_build_probe_payload():
    adaptor = NvidiaNimAdaptor()
    payload = adaptor.build_probe_payload("google/gemma-3-12b-it", 512)
    assert payload["model"] == "google/gemma-3-12b-it"
    assert payload["max_tokens"] == 512
    assert payload["stream"] is False
    assert len(payload["messages"]) == 1
    assert payload["messages"][0]["role"] == "user"
    assert "Reply with exactly NIM_OK" in payload["messages"][0]["content"]


def test_nvidia_nim_parse_probe_response():
    adaptor = NvidiaNimAdaptor()
    # Test ACTIVE response
    result = adaptor.parse_probe_response(
        model_id="google/gemma-3-12b-it",
        legacy_id="nvidia/google/gemma-3-12b-it",
        status=200,
        body={"choices": [{"message": {"content": "NIM_OK"}}]},
        latency=0.5,
        key_index="0"
    )
    assert result.model_id == "google/gemma-3-12b-it"
    assert result.legacy_id == "nvidia/google/gemma-3-12b-it"
    assert result.state == "ACTIVE"
    assert result.status_code == 200
    assert result.latency_seconds == 0.5
    assert result.key_index == "0"
    assert result.rank == 0

    # Test 401 AUTH_ERROR
    result = adaptor.parse_probe_response(
        model_id="test/model",
        legacy_id="nvidia/test/model",
        status=401,
        body={"error": {"message": "Invalid API key"}},
        latency=0.1,
        key_index="0"
    )
    assert result.state == "AUTH_ERROR"

    # Test 429 RATE_LIMITED
    result = adaptor.parse_probe_response(
        model_id="test/model",
        legacy_id="nvidia/test/model",
        status=429,
        body={"error": {"message": "Rate limited"}},
        latency=0.1,
        key_index="0"
    )
    assert result.state == "RATE_LIMITED"

    # Test NETWORK_ERROR (status 0)
    result = adaptor.parse_probe_response(
        model_id="test/model",
        legacy_id="nvidia/test/model",
        status=0,
        body="Connection refused",
        latency=0.1,
        key_index="0"
    )
    assert result.state == "NETWORK_ERROR"