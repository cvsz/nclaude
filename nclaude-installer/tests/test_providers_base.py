# tests/test_providers_base.py
import pytest
from scripts.providers.base import ProviderAdaptor, ModelInfo, ProbeResult
from scripts.providers.registry import ProviderRegistry


def test_provider_adaptor_is_abstract():
    with pytest.raises(TypeError):
        ProviderAdaptor()  # Cannot instantiate abstract class


def test_model_info_dataclass():
    info = ModelInfo(rank=1, legacy_id="test/model", model_id="model", metadata={"key": "value"})
    assert info.rank == 1
    assert info.legacy_id == "test/model"
    assert info.model_id == "model"
    assert info.metadata == {"key": "value"}


def test_probe_result_dataclass():
    result = ProbeResult(
        model_id="model",
        legacy_id="test/model",
        state="ACTIVE",
        status_code=200,
        latency_seconds=1.5,
        reason="OK",
        key_index="0",
        rank=1,
    )
    assert result.model_id == "model"
    assert result.state == "ACTIVE"
    assert result.latency_seconds == 1.5


def test_provider_registry_discovers_adaptors():
    registry = ProviderRegistry()
    # Should at least have nvidia_nim after refactoring
    # For now, registry will be empty until we add adaptors
    providers = registry.list_providers()
    assert isinstance(providers, list)


def test_provider_registry_get():
    registry = ProviderRegistry()
    # Test getting non-existent provider
    assert registry.get("nonexistent") is None
    # Test get_all returns dict
    assert isinstance(registry.get_all(), dict)